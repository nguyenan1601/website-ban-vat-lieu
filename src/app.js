import seed from '../seed/content.json' with { type: 'json' };
import { errors } from './render/errors.js';
import { apecPreview, apecWorkbook, buildApecQuote } from './apec-quote.js';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { checkLogin, endSession, hashPassword, hasSession, sha256, startSession } from './auth.js';
import {
  buildLinesWorkbook,
  buildProductsWorkbook,
  buildQuotesWorkbook,
  buildQuoteWorkbook,
  exportFilename,
  XLSX_MIME,
} from './export.js';
import { SECURITY_HEADERS } from './headers.js';
import { renderPage, renderSitemap } from './render/page.js';
import { robots } from './render/seo.js';
import { notifyQuote } from './email.js';
import { normalizeContent, normalizeQuote, restoreQuote, ValidationError } from './schema.js';
import { MAX_VIDEO, playVideo, saveVideo } from './video.js';

const QUOTE_STATUSES = new Set(['new', 'contacted', 'done']);
const MINUTE = 60_000;
const MAX_IMAGE = 1_900_000; // D1 giới hạn 2 MB mỗi dòng.
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif' };

// Nhận diện ảnh theo nội dung file, không tin tên file hay kiểu do trình duyệt khai báo.
function imageExtension(bytes) {
  const ascii = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length < 16) return null;
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 12) === 'ftypavif') return 'avif';
  return null;
}

const readJson = async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new ValidationError('Dữ liệu gửi lên không hợp lệ.');
  return body;
};

const limitBody = (maxSize, message) =>
  bodyLimit({ maxSize, onError: (c) => c.json({ error: message }, 413) });

/**
 * getContext(c) trả về { store, admin: { username, password }, ip, secure, siteUrl } cho mỗi yêu cầu.
 * siteUrl là tên miền chính (không bắt buộc), dùng cho địa chỉ chuẩn khi web mở được bằng nhiều tên miền.
 * email: { apiKey, from, to } và waitUntil(promise) không bắt buộc; thiếu email thì không gửi thông báo đơn mới.
 * Cloudflare và Node cung cấp các giá trị này theo cách riêng.
 */
export function createApp(getContext) {
  const app = new Hono();

  app.use(async (c, next) => {
    c.set('ctx', getContext(c));
    await next();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value);
  });

  const rateLimit = (name, max, minutes, message) => async (c, next) => {
    const { store, ip } = c.get('ctx');
    if ((await store.countHit(`${name}:${ip}`, Date.now(), minutes * MINUTE)) > max) {
      return c.json({ error: message }, 429);
    }
    await next();
  };

  const originOf = (c) => {
    const { siteUrl, secure } = c.get('ctx');
    if (siteUrl && URL.canParse(siteUrl)) return new URL(siteUrl).origin;
    return `${secure ? 'https' : 'http'}://${c.req.header('host') ?? new URL(c.req.url).host}`;
  };

  function errorResponse(c, code, content, preview = false) {
    c.header('Cache-Control', 'no-store');
    return c.html(renderPage(content, preview ? `/loi/${code}` : `/${code}`), code);
  }

  app.get('/loi', async (c) => c.html(renderPage(await c.get('ctx').store.getContent(), '/loi')));
  app.get('/loi/:code', async (c) => {
    const code = c.req.param('code');
    if (!Object.hasOwn(errors, code)) return c.notFound();
    return errorResponse(c, Number(code), await c.get('ctx').store.getContent(), true);
  });

  app.get('/robots.txt', (c) => c.text(robots(originOf(c))));
  app.get('/sitemap.xml', async (c) =>
    c.body(renderSitemap(await c.get('ctx').store.getContent(), originOf(c)), 200, { 'Content-Type': 'application/xml; charset=UTF-8' }),
  );

  for (const route of ['/', '/phu-kien', '/phu-kien/:id', '/chinh-sach/:id', '/thi-cong', '/hoi-dap', '/bao-gia']) {
    app.get(route, async (c) => {
      c.header('Cache-Control', 'no-cache');
      const page = renderPage(await c.get('ctx').store.getContent(), route, c.req.param('id'), originOf(c));
      return page ? c.html(page) : c.notFound();
    });
  }

  app.get('/uploads/:name', async (c) => {
    const { store } = c.get('ctx');
    const name = c.req.param('name');
    const file = await store.getUpload(name);
    if (file?.type === 'video/mp4') return playVideo(c, store, name, file);
    if (file?.type === 'application/octet-stream') return c.notFound();
    if (!file) return c.text('Không tìm thấy ảnh.', 404);
    return c.body(file.bytes, 200, {
      'Content-Type': file.type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  });

  // Chặn website khác gửi yêu cầu thay đổi dữ liệu (CSRF).
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    const origin = c.req.header('origin');
    if (c.req.method !== 'GET' && origin) {
      const host = URL.canParse(origin) ? new URL(origin).host : null;
      if (host !== c.req.header('host')) {
        return c.json({ error: 'Yêu cầu đến từ một website khác nên bị từ chối.' }, 403);
      }
    }
    await next();
  });

  app.post(
    '/api/quotes',
    limitBody(64_000, 'Danh sách quá dài. Rút gọn ghi chú rồi gửi lại.'),
    rateLimit('quote', 8, 10, 'Bạn đã gửi nhiều lần. Đợi 10 phút rồi gửi lại, hoặc gọi điện cho cửa hàng.'),
    async (c) => {
      const { store, email, waitUntil } = c.get('ctx');
      const body = await readJson(c);
      // Ô "website" bị ẩn với người dùng; chỉ bot mới điền.
      if (!body.website) {
        const quote = normalizeQuote(body, await store.getContent());
        const id = await store.addQuote(quote);
        // Gửi sau khi trả lời để khách không phải chờ email.
        if (email?.apiKey && email.from && email.to) {
          const sending = notifyQuote(email, id, quote, `${originOf(c)}/admin/`);
          waitUntil?.(sending);
        }
      }
      return c.json({ ok: true }, 201);
    },
  );

  app.post(
    '/api/admin/login',
    limitBody(4_000, 'Dữ liệu gửi lên không hợp lệ.'),
    rateLimit('login', 10, 15, 'Đăng nhập quá nhiều lần. Đợi 15 phút rồi thử lại.'),
    async (c) => {
      const { store, admin, secure } = c.get('ctx');
      const { username, password } = await readJson(c);
      if (!(await checkLogin(store, admin, username, password))) {
        return c.json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' }, 401);
      }
      await store.deleteExpired(Date.now());
      await startSession(c, store, secure);
      return c.json({ ok: true });
    },
  );

  const admin = new Hono();
  admin.use(async (c, next) => {
    if (!(await hasSession(c, c.get('ctx').store))) {
      return c.json({ error: 'Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.' }, 401);
    }
    await next();
  });

  admin.post('/logout', async (c) => {
    const { store, secure } = c.get('ctx');
    await endSession(c, store, secure);
    return c.json({ ok: true });
  });

  admin.get('/content', async (c) => c.json(await c.get('ctx').store.getContent()));
  admin.put('/content', limitBody(1_000_000, 'Nội dung quá dài.'), async (c) =>
    c.json(await c.get('ctx').store.setContent(await readJson(c))),
  );

  // Dựng thử trang từ nội dung chưa lưu.
  admin.post('/preview', limitBody(1_000_000, 'Nội dung quá dài.'), async c => {
    const content = normalizeContent(await readJson(c));
    const route = c.req.query('route') || '/';
    const id = route === '/chinh-sach/:id' ? content.policies[Number(c.req.query('policy'))]?.id : undefined;
    const page = renderPage(content, route, id);
    if (!page) throw new ValidationError('Trang này đang ẩn hoặc chưa có nội dung.');
    return c.html(page);
  });
  admin.post('/validate', limitBody(1_000_000, 'Nội dung quá dài.'), async c =>
    c.json(normalizeContent(await readJson(c))));
  admin.post('/video', limitBody(MAX_VIDEO, 'Video tối đa 40 MB.'), async c =>
    c.json({ url: await saveVideo(c.get('ctx').store, new Uint8Array(await c.req.arrayBuffer())) }, 201));
  admin.get('/backup/quotes', async c => c.json(await c.get('ctx').store.backupQuotes(c.req.query('after') || '')));
  admin.post('/backup/quotes', limitBody(1_000_000, 'Lô báo giá quá lớn.'), async c => {
    const { quotes } = await readJson(c);
    if (!Array.isArray(quotes) || quotes.length > 30) throw new ValidationError('Lô báo giá không hợp lệ.');
    let added = 0;
    for (const q of quotes.map(restoreQuote)) added += await c.get('ctx').store.restoreQuote(q);
    return c.json({ added });
  });

  const GONE = 'Yêu cầu báo giá này đã bị xóa.';
  admin.get('/quotes', async (c) => c.json(await c.get('ctx').store.listQuotes()));
  admin.patch('/quotes/:id', async (c) => {
    const { status } = await readJson(c);
    if (!QUOTE_STATUSES.has(status)) throw new ValidationError('Trạng thái không hợp lệ.');
    const found = await c.get('ctx').store.setQuoteStatus(c.req.param('id'), status);
    return found ? c.json({ ok: true }) : c.json({ error: GONE }, 404);
  });
  admin.delete('/quotes/:id', async (c) => {
    const found = await c.get('ctx').store.deleteQuote(c.req.param('id'));
    return found ? c.json({ ok: true }) : c.json({ error: GONE }, 404);
  });

  const xlsxResponse = (c, bytes, filename) =>
    c.body(bytes, 200, {
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="${filename}"`,
    });

  admin.get('/export/apec', c => xlsxResponse(c, apecWorkbook(), 'bang-bao-phu-kien-ong-pvc.xlsx'));
  admin.get('/export/apec/preview', c => c.body(apecPreview(), 200, { 'Content-Type': 'image/png' }));
  admin.post('/export/apec', limitBody(640_000, 'Phiếu báo giá quá dài.'), async (c) => {
    const form = await readJson(c);
    return xlsxResponse(c, buildApecQuote(form), exportFilename('bao-gia-apec', form.customer));
  });

  admin.get('/export/quotes', async (c) => {
    const { store } = c.get('ctx');
    const status = c.req.query('status') || '';
    if (status && !QUOTE_STATUSES.has(status)) throw new ValidationError('Trạng thái lọc không hợp lệ.');
    const [quotes, content] = await Promise.all([store.listQuotes(), store.getContent()]);
    const filtered = status ? quotes.filter((q) => q.status === status) : quotes;
    const bytes = buildQuotesWorkbook(filtered, content.site, { statusFilter: status });
    return xlsxResponse(c, bytes, exportFilename('yeu-cau-bao-gia', status));
  });

  admin.get('/export/quotes/:id', async (c) => {
    const { store } = c.get('ctx');
    const [quote, content] = await Promise.all([store.getQuote(c.req.param('id')), store.getContent()]);
    if (!quote) return c.json({ error: GONE }, 404);
    const bytes = buildQuoteWorkbook(quote, content.site);
    return xlsxResponse(c, bytes, exportFilename('bao-gia', quote.name));
  });

  admin.get('/export/products', async (c) => {
    const content = await c.get('ctx').store.getContent();
    return xlsxResponse(c, buildProductsWorkbook(content.products, content.site), exportFilename('danh-sach-phu-kien'));
  });

  admin.get('/export/lines', async (c) => {
    const content = await c.get('ctx').store.getContent();
    return xlsxResponse(c, buildLinesWorkbook(content.lines, content.site), exportFilename('danh-sach-dong-ong'));
  });

  admin.post('/upload', limitBody(MAX_IMAGE, 'Ảnh quá lớn. Chọn ảnh dưới 1,9 MB.'), async (c) => {
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const extension = imageExtension(bytes);
    if (!extension) throw new ValidationError('Chỉ nhận ảnh PNG, JPG, WebP hoặc AVIF.');
    const name = `${(await sha256(bytes)).slice(0, 24)}.${extension}`;
    await c.get('ctx').store.addUpload(name, IMAGE_TYPES[extension], bytes);
    return c.json({ url: `/uploads/${name}` }, 201);
  });

  admin.post('/password', limitBody(4_000, 'Mật khẩu quá dài.'), async (c) => {
    const { store, admin: initial, secure } = c.get('ctx');
    const { current, next } = await readJson(c);
    const username = (await store.getAdmin())?.username ?? (initial?.username || 'admin');
    if (!(await checkLogin(store, initial, username, current))) {
      throw new ValidationError('Mật khẩu hiện tại không đúng.');
    }
    await store.setAdmin({ username, passwordHash: await hashPassword(next) });
    await store.deleteAllSessions();
    await startSession(c, store, secure);
    return c.json({ ok: true });
  });

  app.route('/api/admin', admin);

  app.notFound(async (c) => {
    const { path } = c.req;
    if (path.startsWith('/api/')) return c.json({ error: 'Không có địa chỉ này.' }, 404);
    if (path.length > 1 && path.endsWith('/')) {
      // Một trang chỉ có một địa chỉ. Bỏ gạch thừa ở đầu để không chuyển hướng sang website khác.
      return c.redirect(`/${path.replace(/^\/+|\/+$/g, '')}${new URL(c.req.url).search}`, 301);
    }
    if (!c.req.header('accept')?.includes('text/html')) return c.text('Không tìm thấy trang.', 404);
    return errorResponse(c, 404, await c.get('ctx').store.getContent());
  });

  app.onError((error, c) => {
    if (c.req.method === 'GET' && !c.req.path.startsWith('/api/') && c.req.header('accept')?.includes('text/html')) {
      // Không truy vấn lại kho nội dung khi chính truy vấn đó có thể đã lỗi.
      console.error(error);
      const status = error instanceof ValidationError ? 400 : error.status;
      return errorResponse(c, Object.hasOwn(errors, status) ? Number(status) : 500, normalizeContent(seed));
    }
    if (error instanceof ValidationError) return c.json({ error: error.message }, 400);
    console.error(error);
    return c.json({ error: 'Máy chủ gặp lỗi. Thử lại sau ít phút.' }, 500);
  });

  return app;
}
