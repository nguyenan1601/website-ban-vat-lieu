import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import worker from '../src/worker.js';
import { openDatabase } from '../src/node/sqlite.js';
import { createStore } from '../src/store.js';

const schema = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
const PASSWORD = 'mat-khau-thu-nghiem';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);

let store;
let app;
let ip;

beforeEach(() => {
  ip = '10.0.0.1';
  store = createStore(openDatabase(':memory:', schema));
  app = createApp(() => ({ store, admin: { username: 'admin', password: PASSWORD }, ip, secure: true }));
});

const send = (path, { method = 'POST', body, headers = {} } = {}) =>
  app.request(`https://shop.test${path}`, {
    method,
    headers: { host: 'shop.test', 'content-type': 'application/json', ...headers },
    body: body instanceof Uint8Array ? body : body && JSON.stringify(body),
  });

async function login(password = PASSWORD) {
  const response = await send('/api/admin/login', { body: { username: 'admin', password } });
  return { response, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

const testLine = {
  id: 'pvc-u', name: 'Ống PVC-U', unitLength: 4, pipeColor: '#a9b4bb', background: '#e4eaec',
  sizes: [{ d: 21, wall: 1.6, pn: 15, price: 8900 }, { d: 60, wall: 2.8, pn: 9, price: 43800 }],
};

const quote = { name: 'An', phone: '0900 000 001', items: [{ type: 'product', id: 'ap01-20', qty: 20 }] };
const pipeQuote = { ...quote, items: [{ type: 'line', id: 'pvc-u', d: 60, qty: 78, price: 1 }] };

test('điều hướng từ trang chủ và chọn đúng mã phụ kiện', async () => {
  const home = await (await app.request('/')).text();
  assert.match(home, /data-quote-form/);
  assert.doesNotMatch(home, /data-quote-strip/);
  for (const path of ['/phu-kien', '/thi-cong', '/hoi-dap', '/bao-gia', '/phu-kien/ap01-20']) {
    assert.ok(home.includes(`href="${path}"`), path);
    const response = await app.request(path);
    assert.equal(response.status, 200);
    const page = await response.text();
    assert.equal(page.match(/<h1>/g)?.length, 1);
    // Biểu mẫu đầy đủ chỉ nằm ở trang chủ và trang Báo giá, trang khác dùng dải gọn.
    assert.equal(page.includes('data-quote-form'), path === '/bao-gia', path);
    assert.equal(page.includes('data-quote-strip'), path !== '/bao-gia', path);
    assert.equal(page.match(/<footer/g)?.length, 1);
    assert.doesNotMatch(page, /class="zone hero"/);
  }
  const detail = await (await app.request('/phu-kien/ap01-25')).text();
  assert.match(detail, /<h1>Cút 90° D25<\/h1>/);
  assert.match(detail, /7\.500 đ/);
  assert.match(detail, /data-add="ap01-25"/);
  assert.match(detail, /href="\/phu-kien\/ap01-32"/);
});

test('mỗi thẻ phụ kiện chọn được cỡ và số lượng, đầu trang chọn nhanh theo cỡ', async () => {
  const home = await (await app.request('/')).text();
  for (const size of ['D20', 'D25', 'D32']) assert.ok(home.includes(`href="#phu-kien" data-size="${size}"`), size);
  assert.ok(!home.includes('data-size="Vượt dầm"'));
  assert.equal(home.match(/class="bypass"/g).length, 1);
  const cards = home.match(/<li class="item">[\s\S]*?<\/form>/g);
  assert.equal(cards.length, 4);
  for (const card of cards) {
    assert.equal(card.match(/ checked/g).length, 1);
    assert.equal(card.match(/name="qty"/g).length, 1);
    assert.equal(card.match(/data-add=/g).length, 1);
  }
  // Không có JavaScript vẫn đọc được mọi cỡ và giá.
  for (const text of ['5.360 đ', '7.500 đ', '14.950 đ']) assert.ok(cards[0].includes(text), text);
  for (const text of ['21.444 đ', '30.000 đ', '59.800 đ']) assert.ok(cards[3].includes(text), text);
  assert.doesNotMatch(home, />0 đ/);
});

test('phụ kiện liên quan ưu tiên cùng cỡ và bỏ mã đã ẩn', async () => {
  const related = async () => (await (await app.request('/phu-kien/ap01-25')).text()).match(/<section class="related">[\s\S]*?<\/section>/)?.[0];
  const all = await related();
  for (const id of ['ap02-25', 'ap03-25', 'vai-bo-25']) assert.ok(all.includes(`href="/phu-kien/${id}"`), id);
  assert.ok(!all.includes('/phu-kien/ap01-'));
  const content = await store.getContent();
  for (const p of content.products) if (p.id === 'ap02-25' || p.id.startsWith('vai-bo')) p.visible = false;
  await store.setContent(content);
  const some = await related();
  assert.ok(some.includes('href="/phu-kien/ap02-20"'));
  assert.ok(!some.includes('ap02-25') && !some.includes('vai-bo'));
  for (const p of content.products) p.visible = p.id.startsWith('ap01');
  await store.setContent(content);
  assert.equal(await related(), undefined);
});

test('bật dòng ống thì trang chủ vẫn đủ phần 3D và phụ kiện', async () => {
  await store.setContent({ ...await store.getContent(), lines: [testLine] });
  const home = await (await app.request('/')).text();
  for (const part of ['id="pipes"', 'data-stage="tap"', 'data-picker="pvc-u"', 'data-buy', 'data-size="D25"', 'class="pool"']) assert.ok(home.includes(part), part);
  // Ống 3D đã chạy dọc trang nên không vẽ thêm bó ống ở đầu trang.
  assert.ok(!home.includes('class="bypass"'));
});

const page = async (path = '/') => (await app.request(path)).text();
const edit = async (change) => {
  const content = await store.getContent();
  change(content);
  await store.setContent(content);
};
const extra = (n) => Array.from({ length: n }, (_, i) => ({
  id: `hop-${i}`, name: `Hộp nối ${i}`, category: 'Hộp nối', description: '', unit: 'cái', price: 1000, image: '', visible: true,
}));

test('thêm cỡ mới chỉ cần tên và nhóm thì vào đúng thẻ, xếp theo cỡ', async () => {
  const added = { description: '', unit: 'cái', price: 4000, image: '', visible: true };
  await edit((c) => c.products.unshift(
    { ...added, id: 'cut-40', name: 'Cút 90° D40', category: 'D40' },
    { ...added, id: 'cut-16', name: 'cút 90° ', category: 'd 16' },
  ));
  const home = await page();
  const cards = home.match(/<li class="item">[\s\S]*?<\/form>/g);
  assert.equal(cards.length, 4);
  const card = cards.find((x) => x.includes('value="cut-40"'));
  assert.deepEqual([...card.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]), ['D16', 'D20', 'D25', 'D32', 'D40']);
  assert.match(card, /src="\/img\/apec\/cut\.webp"/);
  assert.match(card, /Đổi hướng ống tại góc vuông/);
  assert.deepEqual([...home.matchAll(/data-size="([^"]+)"/g)].map((m) => m[1]), ['D16', 'D20', 'D25', 'D32', 'D40']);
  const detail = await page('/phu-kien/cut-16');
  assert.match(detail, /<h1>Cút 90° D16<\/h1>/);
  assert.match(detail, /src="\/img\/apec\/cut\.webp"/);
  await send('/api/quotes', { body: { ...quote, items: [{ type: 'product', id: 'cut-16', qty: 20 }] } });
  assert.match((await store.listQuotes())[0].items[0].label, /D16$/);
});

test('nhiều sản phẩm thì trang chủ chỉ hiện sáu thẻ và dẫn sang danh mục', async () => {
  await edit((c) => c.products.push(...extra(9)));
  const home = await page();
  assert.equal(home.match(/<li class="item">/g).length, 6);
  assert.match(home, /href="\/phu-kien"[^>]*>Xem tất cả 13 phụ kiện</);
  assert.match(home, /href="\/phu-kien\?loai=D20" data-size="D20"/);
  assert.match(home, /href="\/phu-kien\?loai=H%E1%BB%99p%20n%E1%BB%91i"/);
  const all = await page('/phu-kien');
  assert.equal(all.match(/<li class="item">/g).length, 13);
  assert.equal(all.match(/no-photo/g).length, 9);
});

test('nhiều câu hỏi thì trang chủ hiện sáu câu đầu, trang Hỏi đáp hiện đủ', async () => {
  await edit((c) => { c.faq.items = Array.from({ length: 30 }, (_, i) => ({ q: `Câu ${i}?`, a: 'Trả lời' })); });
  const home = await page();
  assert.equal(home.match(/<details><summary>/g).length, 6);
  assert.match(home, /href="\/hoi-dap"[^>]*>Xem tất cả câu hỏi</);
  assert.equal((await page('/hoi-dap')).match(/<details><summary>/g).length, 30);
});

test('nhiều dòng ống thì thanh điều hướng gộp thành một mục', async () => {
  const nav = async (n) => {
    await edit((c) => { c.lines = Array.from({ length: n }, (_, i) => ({ ...testLine, id: `ong-${i}`, name: `Dòng số ${i}` })); });
    return (await page()).match(/<nav class="bar-nav"[\s\S]*?<\/nav>/)[0];
  };
  assert.match(await nav(2), /Dòng số 1/);
  const many = await nav(8);
  assert.match(many, /href="\/#ong-0">Dòng ống</);
  assert.doesNotMatch(many, /Dòng số/);
});

test('tiêu đề dài tự thu nhỏ, tiêu đề để trống không tạo khung rỗng', async () => {
  assert.doesNotMatch(await page(), /--fit/);
  await edit((c) => {
    c.hero.title = 'Phụ kiện ống điện PVC lắp ghép '.repeat(4).slice(0, 120);
    c.steps.title = '';
    c.faq.title = '';
  });
  const home = await page();
  assert.match(home, /<h1 style="--fit:0?\.\d+">/);
  assert.doesNotMatch(home, /<h2[^>]*><\/h2>/);
  assert.match(await page('/thi-cong'), /<h1>Thi công<\/h1>/);
  assert.match(await page('/hoi-dap'), /<h1>Hỏi đáp<\/h1>/);
});

const get = (path, headers = {}) => app.request(`https://shop.test${path}`, { headers: { host: 'shop.test', accept: 'text/html', ...headers } });
const seo = async (path) => {
  const text = await (await get(path)).text();
  const meta = (key) => text.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1];
  const graph = JSON.parse(text.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1])['@graph'];
  return { text, meta, title: text.match(/<title>(.*?)<\/title>/)[1], canonical: text.match(/<link rel="canonical" href="([^"]*)"/)?.[1], of: (type) => graph.find((x) => x['@type'] === type) };
};
const PAGES = ['/', '/phu-kien', '/phu-kien/ap01-20', '/phu-kien/ap01-25', '/phu-kien/vai-bo', '/thi-cong', '/hoi-dap', '/bao-gia'];

test('SEO: mỗi trang có tiêu đề, mô tả, địa chỉ chuẩn và ảnh chia sẻ riêng', async () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const path of PAGES) {
    const { meta, title, canonical } = await seo(`${path}?sl=5&loai=D20`);
    assert.equal(canonical, `https://shop.test${path}`);
    assert.equal(meta('og:url'), canonical);
    assert.match(meta('og:image'), /^https:\/\/shop\.test\/img\//);
    assert.equal(meta('twitter:card'), 'summary_large_image');
    assert.ok(meta('description').length >= 40 && meta('description').length <= 170, `${path}: ${meta('description')}`);
    titles.add(title);
    descriptions.add(meta('description'));
  }
  assert.equal(titles.size, PAGES.length);
  assert.equal(descriptions.size, PAGES.length);
  assert.match((await seo('/phu-kien/ap01-25')).title, /^Cút 90° D25 AP01\/25 \| APEC Technology$/);
});

test('SEO: dữ liệu có cấu trúc đúng với nội dung trên trang', async () => {
  const home = await seo('/');
  assert.equal(home.of('LocalBusiness').telephone, '0911 198 665');
  assert.equal(home.of('LocalBusiness').url, 'https://shop.test/');
  assert.equal(home.of('WebSite').name, 'APEC Technology');
  const product = (await seo('/phu-kien/ap01-25')).of('Product');
  assert.equal(product.name, 'Cút 90° D25');
  assert.equal(product.sku, 'AP01/25');
  assert.deepEqual([product.offers.price, product.offers.priceCurrency, product.offers.url], [7500, 'VND', 'https://shop.test/phu-kien/ap01-25']);
  assert.equal((await seo('/phu-kien/vai-bo')).of('Product').offers.price, 21444);
  const crumbs = (await seo('/phu-kien/ap01-25')).of('BreadcrumbList').itemListElement;
  assert.deepEqual(crumbs.map((x) => x.name), ['Trang chủ', 'Phụ kiện', 'Cút 90° D25']);
  assert.equal((await seo('/hoi-dap')).of('FAQPage').mainEntity.length, 3);
  assert.equal((await seo('/phu-kien')).of('ItemList').itemListElement.length, 4);
  await edit((c) => { c.faq.items[0].q = '</script><b>x'; });
  assert.ok(!(await seo('/hoi-dap')).text.includes('</script><b>x'));
});

test('SEO: robots.txt và sitemap.xml chỉ nêu trang đang hiện', async () => {
  const robots = await (await get('/robots.txt')).text();
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Sitemap: https:\/\/shop\.test\/sitemap\.xml/);
  const read = async () => [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.match((await get('/sitemap.xml')).headers.get('content-type'), /application\/xml/);
  const all = await read();
  for (const path of PAGES) assert.ok(all.includes(`https://shop.test${path}`), path);
  assert.equal(all.length, 17);
  await edit((c) => { c.faq.visible = false; c.products.find((p) => p.id === 'ap01-25').visible = false; });
  const some = await read();
  assert.ok(!some.some((x) => x.endsWith('/hoi-dap') || x.endsWith('/ap01-25')));
});

test('SEO: tên miền chính được dùng cho mọi địa chỉ chuẩn', async () => {
  app = createApp(() => ({ store, admin: {}, ip, secure: true, siteUrl: 'https://tenmien.vn/' }));
  assert.equal((await seo('/phu-kien')).canonical, 'https://tenmien.vn/phu-kien');
  assert.match(await (await get('/sitemap.xml')).text(), /<loc>https:\/\/tenmien\.vn\/<\/loc>/);
});

test('SEO: trang không có thật trả về 404 kèm đường đi tiếp, dấu gạch cuối được chuyển hướng', async () => {
  const missing = await get('/phu-kien/khong-co');
  assert.equal(missing.status, 404);
  const text = await missing.text();
  assert.match(text, /<meta name="robots" content="noindex"/);
  assert.doesNotMatch(text, /rel="canonical"/);
  assert.match(text, /href="\/phu-kien"/);
  const moved = await get('/phu-kien/?loai=D20');
  assert.equal(moved.status, 301);
  assert.equal(moved.headers.get('location'), '/phu-kien?loai=D20');
  assert.equal((await get('//evil.test/')).headers.get('location'), '/evil.test');
  assert.match((await get('/img/khong-co.png', { accept: 'image/*' })).headers.get('content-type'), /text\/plain/);
});

test('trang xem trước mã lỗi trả đúng HTTP và không xuất hiện trong sitemap', async () => {
  const index = await (await get('/loi')).text();
  for (const code of [400, 401, 403, 404, 408, 429, 500, 502, 503, 504]) {
    assert.ok(index.includes(`href="/loi/${code}"`));
    const response = await get(`/loi/${code}`);
    assert.equal(response.status, code);
    const page = await response.text();
    assert.match(page, /name="robots" content="noindex"/);
    assert.ok(page.includes(`<title>${code} ·`));
    assert.match(page, /href="\/"/);
  }
  assert.equal((await get('/loi/999')).status, 404);
  assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /\/loi/);
  const api = await get('/api/khong-co');
  assert.equal(api.status, 404);
  assert.match(api.headers.get('content-type'), /application\/json/);
});

test('lỗi kho dữ liệu vẫn hiển thị trang 500 và không lộ chi tiết lỗi', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(store, 'getContent', async () => { throw new Error('private details'); });
  const response = await get('/');
  assert.equal(response.status, 500);
  const page = await response.text();
  assert.match(page, /<title>500 ·/);
  assert.doesNotMatch(page, /private details/);
  assert.equal(store.getContent.mock.callCount(), 1);
});

test('trang đã ẩn và mã không tồn tại trả về 404', async () => {
  const content = await store.getContent();
  content.products.find(p => p.id === 'ap01-25').visible = false;
  content.steps.visible = content.faq.visible = false;
  await store.setContent(content);
  for (const path of ['/phu-kien/ap01-25', '/phu-kien/unknown', '/thi-cong', '/hoi-dap']) {
    assert.equal((await app.request(path)).status, 404);
  }
  assert.doesNotMatch(await (await app.request('/phu-kien/ap01-20')).text(), /ap01-25/);
  content.shop.visible = false;
  await store.setContent(content);
  assert.equal((await app.request('/phu-kien')).status, 404);
  assert.equal((await app.request('/phu-kien/ap01-20')).status, 404);
});

test('trang chủ hiện phụ kiện APEC kèm header bảo mật', async () => {
  const response = await send('/', { method: 'GET' });
  const page = await response.text();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(page, /APEC Technology/);
  assert.match(page, /5\.360 đ/);
});

test('nút Liên hệ ghim ở góc có trên mọi trang, không còn trong thanh đầu trang', async () => {
  for (const path of ['/', '/phu-kien', '/phu-kien/ap01-20', '/thi-cong', '/hoi-dap', '/bao-gia']) {
    const html = await page(path);
    assert.equal(html.match(/data-contact-menu/g)?.length, 1, path);
    assert.doesNotMatch(html.match(/<header class="bar">[\s\S]*?<\/header>/)[0], /data-contact-menu/);
  }
});

test('nút Liên hệ xổ ra đủ thông tin và bỏ mục để trống', async () => {
  const panel = async () => (await (await send('/', { method: 'GET' })).text()).match(/<ul class="contact-panel">[\s\S]*?<\/ul>/)[0];
  const full = await panel();
  for (const href of ['tel:0911198665', 'https://zalo.me/0911198665', 'mailto:anphucuong@gmail.com', 'https://www.google.com/maps/search/?api=1&amp;query=']) {
    assert.ok(full.includes(`href="${href}`), href);
  }
  assert.match(full, /Nhắn Zalo<\/b>0911 198 665/);
  assert.match(full, /13:30 – 17:30/);

  const content = await store.getContent();
  Object.assign(content.site, { zalo: '', email: '', address: '', hours: '' });
  await store.setContent(content);
  assert.equal((await panel()).match(/<li>/g).length, 1);
});

test('mọi API quản trị đều đòi đăng nhập', async () => {
  for (const [method, path] of [
    ['GET', '/content'], ['PUT', '/content'], ['GET', '/quotes'], ['PATCH', '/quotes/x'], ['DELETE', '/quotes/x'],
    ['GET', '/export/quotes'], ['GET', '/export/quotes/x'], ['GET', '/export/products'], ['GET', '/export/lines'],
    ['POST', '/upload'], ['POST', '/password'], ['POST', '/preview'], ['POST', '/logout'],
  ]) {
    const response = await send(`/api/admin${path}`, { method, body: method === 'GET' ? undefined : {} });
    assert.equal(response.status, 401, `${method} ${path}`);
  }
});

test('Worker không có mật khẩu dự phòng và chỉ dùng Secret đến khi quản trị đổi mật khẩu', async () => {
  const env = { DB: openDatabase(':memory:', schema) };
  const request = (path, body, cookie = '') => worker.request('https://shop.test/api/admin/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body),
  }, env);
  const signIn = password => request('login', { username: 'admin', password });
  const unset = await signIn(PASSWORD);
  assert.equal(unset.status, 400);
  assert.equal(unset.headers.get('set-cookie'), null);
  env.ADMIN_PASSWORD = PASSWORD;
  const initial = await signIn(PASSWORD);
  assert.equal(initial.status, 200);
  const next = crypto.randomUUID();
  const changed = await request('password', { current: PASSWORD, next }, initial.headers.get('set-cookie').split(';')[0]);
  assert.equal(changed.status, 200);
  assert.equal((await signIn(PASSWORD)).status, 401);
  delete env.ADMIN_PASSWORD;
  assert.equal((await signIn(next)).status, 200);
});

test('đăng nhập đúng nhận cookie an toàn, sai bị từ chối', async () => {
  assert.equal((await login('sai')).response.status, 401);
  const { response } = await login();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
});

test('đăng nhập sai nhiều lần thì bị chặn tạm thời theo IP', async () => {
  for (let i = 0; i < 10; i += 1) await login('sai');
  assert.equal((await login()).response.status, 429);
  ip = '10.0.0.2';
  assert.equal((await login()).response.status, 200);
});

test('lưu nội dung thì trang chủ đổi theo và chữ được escape', async () => {
  const { cookie } = await login();
  const content = await store.getContent();
  content.hero.title = '<script>alert(1)</script>';
  content.products[0].name = '</script><b>x';
  const response = await send('/api/admin/content', { method: 'PUT', body: content, headers: { cookie } });
  assert.equal(response.status, 200);
  const page = await (await send('/', { method: 'GET' })).text();
  assert.ok(!page.includes('<script>alert(1)'));
  assert.ok(!page.includes('</script><b>x'));
  assert.match(page, /&lt;script&gt;alert\(1\)/);
});

test('nội dung sai bị từ chối và không ghi đè bản cũ', async () => {
  const { cookie } = await login();
  const cases = [
    [(c) => { c.site.name = ' '; }, /tên cửa hàng/],
    [(c) => { c.lines[0].sizes[0].wall = 50; }, /độ dày/],
    [(c) => { c.lines[0].sizes[1].d = c.lines[0].sizes[0].d; }, /hai lần/],
    [(c) => { c.lines[0].background = 'red;}body{display:none'; }, /mã màu/],
    [(c) => { c.products[0].image = 'https://evil.test/a.png'; }, /Ảnh/],
    [(c) => { c.products[0].price = -1; }, /giá/],
  ];
  for (const [change, expected] of cases) {
    const content = await store.getContent();
    content.lines = [structuredClone(testLine)];
    change(content);
    const response = await send('/api/admin/content', { method: 'PUT', body: content, headers: { cookie } });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, expected);
  }
  assert.equal((await store.getContent()).site.name, 'APEC Technology');
});

test('xem trước không lưu gì', async () => {
  const { cookie } = await login();
  const content = await store.getContent();
  content.hero.title = 'Bản nháp';
  const response = await send('/api/admin/preview', { body: content, headers: { cookie } });
  assert.match(await response.text(), /Bản nháp/);
  assert.notEqual((await store.getContent()).hero.title, 'Bản nháp');
});

test('không nhận đơn trống, mã không tồn tại hoặc số lượng lẻ', async () => {
  const order = items => send('/api/quotes', { body: { ...quote, note: 'Gọi lại', items } });
  const item = (id, qty) => ({ type: 'product', id, qty });
  assert.equal((await order([])).status, 400);
  assert.equal((await order([item('missing', 10)])).status, 400);
  assert.equal((await order([item('ap01-20', 19.9)])).status, 400);
  assert.equal((await store.listQuotes()).length, 0);
});

test('cộng các cỡ cùng dòng, mỗi dòng phải đủ 10 sản phẩm', async () => {
  const order = items => send('/api/quotes', { body: { ...quote, items } });
  const item = (id, qty) => ({ type: 'product', id, qty });
  assert.equal((await order([item('ap01-20', 9)])).status, 400);
  assert.equal((await order([item('ap01-20', 11), item('ap02-25', 9)])).status, 400);
  assert.equal((await order([item('ap01-20', 6), item('ap01-25', 3)])).status, 400);
  assert.equal((await order([item('ap01-20', 6), item('ap01-25', 4)])).status, 201);
  assert.equal((await order([item('ap01-20', 10)])).status, 201);
  assert.equal((await order([item('ap01-20', 10), item('vai-bo', 10)])).status, 201);
  assert.equal((await store.listQuotes()).length, 3);
});

test('báo giá lấy giá trên server và làm tròn lên theo cây', async () => {
  await store.setContent({ ...await store.getContent(), lines: [testLine] });
  assert.equal((await send('/api/quotes', { body: pipeQuote })).status, 201);
  const [saved] = await store.listQuotes();
  assert.equal(saved.items[0].label, 'Ống PVC-U Ø60 × 2,8 mm');
  assert.equal(saved.items[0].quantity, '78 m (20 cây)');
  assert.equal(saved.total, 80 * 43800);
  assert.equal(saved.status, 'new');
});

test('báo giá sai số điện thoại bị từ chối, bot bị bỏ qua, gửi dồn dập bị chặn', async () => {
  assert.equal((await send('/api/quotes', { body: { ...quote, phone: '12' } })).status, 400);
  assert.equal((await send('/api/quotes', { body: { ...quote, website: 'spam' } })).status, 201);
  assert.equal((await store.listQuotes()).length, 0);
  for (let i = 0; i < 6; i += 1) await send('/api/quotes', { body: quote });
  assert.equal((await send('/api/quotes', { body: quote })).status, 429);
});

test('đổi trạng thái và xóa yêu cầu báo giá', async () => {
  const { cookie } = await login();
  await send('/api/quotes', { body: quote });
  const [{ id }] = await store.listQuotes();
  const patch = (status) => send(`/api/admin/quotes/${id}`, { method: 'PATCH', body: { status }, headers: { cookie } });
  assert.equal((await patch('linh-tinh')).status, 400);
  assert.equal((await patch('done')).status, 200);
  assert.equal((await store.listQuotes())[0].status, 'done');
  const remove = () => send(`/api/admin/quotes/${id}`, { method: 'DELETE', headers: { cookie } });
  assert.equal((await remove()).status, 200);
  assert.equal((await remove()).status, 404);
});

test('chỉ nhận file ảnh thật và trả lại đúng nội dung', async () => {
  const { cookie } = await login();
  const upload = (body) => send('/api/admin/upload', { body, headers: { cookie, 'content-type': 'image/png' } });
  assert.equal((await upload(new TextEncoder().encode('<svg onload=alert(1)></svg>'))).status, 400);
  const { url } = await (await upload(PNG)).json();
  assert.match(url, /^\/uploads\/[0-9a-f]{24}\.png$/);
  const file = await send(url, { method: 'GET' });
  assert.equal(file.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), PNG);
});

test('website khác không gửi được yêu cầu', async () => {
  const response = await send('/api/quotes', { body: quote, headers: { origin: 'https://evil.test' } });
  assert.equal(response.status, 403);
  assert.equal((await send('/api/quotes', { body: quote, headers: { origin: 'https://shop.test' } })).status, 201);
});

test('đổi mật khẩu thì mật khẩu cũ và phiên cũ hết hiệu lực', async () => {
  const { cookie } = await login();
  const change = (current, next) => send('/api/admin/password', { body: { current, next }, headers: { cookie } });
  assert.equal((await change('sai', 'mat-khau-moi-123')).status, 400);
  assert.equal((await change(PASSWORD, 'ngan')).status, 400);
  assert.equal((await change(PASSWORD, 'mat-khau-moi-123')).status, 200);
  assert.equal((await send('/api/admin/content', { method: 'GET', headers: { cookie } })).status, 401);
  assert.equal((await login()).response.status, 401);
  assert.equal((await login('mat-khau-moi-123')).response.status, 200);
});

test('đăng xuất thì cookie không dùng lại được', async () => {
  const { cookie } = await login();
  await send('/api/admin/logout', { headers: { cookie } });
  assert.equal((await send('/api/admin/quotes', { method: 'GET', headers: { cookie } })).status, 401);
});

test('header cho file tĩnh trên Cloudflare khớp với server', async () => {
  const { SECURITY_HEADERS } = await import('../src/headers.js');
  const file = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) assert.ok(file.includes(`${name}: ${value}`), name);
});

test('thư viện cũ chuyển sang nội dung quản trị một lần và tôn trọng lựa chọn ẩn, xóa', async () => {
  const input = await store.getContent();
  assert.equal(input.steps.items.length, 16);
  assert.equal(input.steps.videos.length, 15);
  const gallery = await (await app.request('/thi-cong')).text();
  assert.match(gallery, /data-gallery="huong-dan"/);
  assert.match(gallery, /data-gallery-type="huong-dan">\s*<button type="button" data-video="\/gallery\/video-15\.mp4"/);
  input.steps.items[0].visible = false;
  input.steps.items.splice(3, 1);
  input.steps.videos = [];
  input.hero.samples[0].visible = false;
  input.hero.samples[1].model = 2;
  input.hero.samples[1].color = '#1a2b3c';
  input.site.tiktok = '';
  input.site.favicon = input.site.logo = '/img/apec/cut.webp';
  input.contact.benefits = ['Thông tin riêng'];
  input.translations = [{ vi: 'Thông tin riêng', en: 'Custom text' }];
  await store.setContent(input);
  assert.equal((await store.getContent()).steps.items.length, 15);
  const page = await (await app.request('/thi-cong')).text();
  assert.equal((page.match(/data-full=/g) ?? []).length, 14);
  assert.doesNotMatch(page, /data-video=|data-gallery="video"|data-gallery="huong-dan"|photo-4\.webp/);
  const home = await (await app.request('/')).text();
  assert.match(home, /data-model="2" data-color="#1a2b3c"/);
  assert.match(home, /rel="icon" href="\/img\/apec\/cut.webp"/);
  assert.match(home, /custom-logo/);
  assert.match(home, /Custom text/);
  assert.doesNotMatch(home, /tiktok\.com|data-model="0"/);
});

test('chính sách có xem trước, liên kết, sitemap và nội dung dạng văn bản', async () => {
  const { cookie } = await login();
  const body = await store.getContent();
  body.policies = [{ title: 'Đổi trả', body: 'Thử <script>\n\nĐoạn hai' }, { title: 'Bản nháp', body: 'Ẩn', visible: false }];
  const preview = await send('/api/admin/preview?route=/chinh-sach/:id&policy=0', { headers: {cookie}, body });
  assert.match(await preview.text(), /Thử &lt;script&gt;<\/p><p>Đoạn hai/);
  assert.equal((await app.request('/chinh-sach/doi-tra')).status, 404);
  await store.setContent(body);
  assert.equal((await app.request('/chinh-sach/doi-tra')).status, 200);
  assert.equal((await app.request('/chinh-sach/ban-nhap')).status, 404);
  for (const url of ['/', '/sitemap.xml']) {
    const page = await (await app.request(url)).text();
    assert.match(page, /chinh-sach\/doi-tra/);
    assert.doesNotMatch(page, /chinh-sach\/ban-nhap/);
  }
});

test('tải MP4 chỉ dành cho admin, đọc đúng đoạn qua ranh giới dòng D1', async () => {
  const { cookie } = await login();
  for (const path of ['/video','/validate','/backup/quotes']) {
    assert.equal((await send('/api/admin' + path, { body: {} })).status, 401);
  }
  assert.equal((await app.request('/api/admin/backup/quotes')).status, 401);
  const upload = body => send('/api/admin/video', {headers: {cookie}, body});
  assert.equal((await upload(PNG)).status, 400);
  const bytes = new Uint8Array(1800010);
  bytes.set(new TextEncoder().encode('ftypisom'), 4);
  bytes.set([1,2,3,4],1799998);
  const result = await upload(bytes);
  assert.equal(result.status, 201);
  const {url} = await result.json();
  const part = await app.request(url, { headers: {range:'bytes=1799998-1800001'} });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 1799998-1800001/1800010');
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())],[1,2,3,4]);
  assert.equal((await app.request(url, {headers:{range:'bytes=1800010-'}})).status,416);
  assert.deepEqual(new Uint8Array(await (await app.request(url)).arrayBuffer()),bytes);
});

test('khôi phục phiếu đã xóa không ghi đè trạng thái mới hoặc tạo bản trùng', async () => {
  const {cookie} = await login();
  await send('/api/quotes',{body:quote});
  await send('/api/quotes',{body:quote});
  const path = '/api/admin/backup/quotes';
  const quotes = await (await send(path,{method:'GET',headers:{cookie}})).json();
  await store.deleteQuote(quotes[0].id);
  await store.setQuoteStatus(quotes[1].id,'done');
  const restore = async () => (await send(path,{headers:{cookie},body:{quotes}})).json();
  assert.deepEqual(await restore(),{added:1});
  assert.deepEqual(await restore(),{added:0});
  assert.deepEqual(await store.getQuote(quotes[0].id),quotes[0]);
  assert.equal((await store.getQuote(quotes[1].id)).status,'done');
});
