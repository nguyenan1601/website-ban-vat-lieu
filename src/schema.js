import { fullName, MIN_ORDER_QTY, productGroupKey } from './product.js';
import { defaultPhotos, defaultSamples, defaultVideos } from './gallery.js';

// Kiểm tra và làm sạch nội dung trước khi lưu. Mọi thứ trang quản trị gửi lên đều đi qua đây.

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

// Kiểu phụ kiện vẽ trong hình 3D: dán keo, hàn nhiệt, siết ren.
const FITTINGS = new Set(['socket', 'weld', 'compression']);
const HEX = /^#[0-9a-f]{6}$/i;

const text = (value, max = 300) => String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);

function required(value, label, max) {
  const out = text(value, max);
  if (!out) throw new ValidationError(`Chưa nhập ${label}.`);
  return out;
}

function number(value, label, { min = 0, max = 1e10, fallback } = {}) {
  if ((value === '' || value == null) && fallback !== undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new ValidationError(`${label} phải là số từ ${min} đến ${max}.`);
  }
  return n;
}

function color(value, label, { optional = false } = {}) {
  const out = text(value, 9);
  if (!out && optional) return '';
  if (!HEX.test(out)) throw new ValidationError(`${label} phải là mã màu dạng #1a2b3c.`);
  return out.toLowerCase();
}

export function slugify(value) {
  return text(value, 120)
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function uniqueId(raw, name, used) {
  const base = slugify(raw) || slugify(name) || 'muc';
  let id = base;
  for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
  used.add(id);
  return id;
}

// Chỉ nhận ảnh nằm trên chính website này.
function imagePath(value) {
  const out = text(value, 200);
  if (!out) return '';
  if (!/^\/(img|uploads|gallery)\/[a-z0-9/_-]+\.(webp|png|jpg|jpeg|avif)$/i.test(out)) {
    throw new ValidationError('Ảnh phải được tải lên từ trang quản trị.');
  }
  return out;
}

const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

function checkedList(value, max, label) {
  if (!Array.isArray(value) || value.length > max) throw new ValidationError(`${label} cần là danh sách tối đa ${max} mục.`);
  return value;
}

function video(input) {
  const src = text(input.src, 200);
  if (!/^\/(gallery\/video-\d+|uploads\/[a-f0-9]{24})\.mp4$/.test(src)) throw new ValidationError('Hãy tải video MP4 lên.');
  return { src, image: imagePath(input.image), title: required(input.title, 'tên video', 120),
    duration: text(input.duration, 10), guide: input.guide === true, visible: input.visible !== false };
}

export function normalizeContent(input) {
  if (!input || typeof input !== 'object') throw new ValidationError('Nội dung gửi lên không hợp lệ.');
  const { site = {}, hero = {}, shop = {}, steps = {}, faq = {}, contact = {} } = input;
  const lineIds = new Set();
  const productIds = new Set();
  const policyIds = new Set();
  const tiktok = text(site.tiktok ?? 'https://www.tiktok.com/@Phukienongdienpvc', 150);
  if (tiktok && !/^https:\/\/(www\.)?tiktok\.com\/@[a-z0-9_.]+\/?$/i.test(tiktok)) throw new ValidationError('Nhập liên kết hồ sơ TikTok dạng https://www.tiktok.com/@ten.');
  const photos = steps.videos === undefined ? [...list(steps.items, 6), ...defaultPhotos] : steps.items;
  const samples = checkedList(hero.samples ?? defaultSamples, 12, 'Mẫu trang chủ');
  if (!samples.some(s => s.visible !== false)) throw new ValidationError('Cần ít nhất một mẫu trang chủ đang hiện.');

  return {
    policies: checkedList(input.policies ?? [], 30, 'Chính sách').map(p => ({
      id: uniqueId(p.id, p.title, policyIds), title: required(p.title, 'tên chính sách', 120),
      body: required(p.body, 'nội dung chính sách', 30000), visible: p.visible !== false,
    })),
    translations: checkedList(input.translations ?? [], 2000, 'Bản dịch').map(t => ({
      vi: required(t.vi, 'nội dung tiếng Việt', 30000), en: required(t.en, 'nội dung tiếng Anh', 30000),
    })),
    site: {
      logo: imagePath(site.logo), favicon: imagePath(site.favicon), tiktok,
      name: required(site.name, 'tên cửa hàng', 60),
      tagline: text(site.tagline, 100),
      seoTitle: text(site.seoTitle, 120) || text(site.name, 60),
      seoDescription: text(site.seoDescription, 320),
      phone: required(site.phone, 'số điện thoại', 30),
      zalo: text(site.zalo, 30).replace(/\D/g, ''),
      email: text(site.email, 120),
      address: text(site.address, 200),
      hours: text(site.hours, 120),
      notice: text(site.notice, 240),
    },
    hero: {
      samples: samples.map(s => ({
        title: required(s.title, 'tên mẫu', 60), image: imagePath(required(s.image, 'ảnh mẫu', 200)),
        thumb: imagePath(s.thumb), visible: s.visible !== false,
        color: color(s.color ?? '#e4ddcf', 'Màu mẫu 3D'),
        length: number(s.length, 'Chiều dài nhánh (%)', { min: 40, max: 180, fallback: 100 }),
        model: ['0','1','2','-1'].includes(String(s.model)) ? Number(s.model) : -1,
      })),
      title: required(hero.title, 'tiêu đề đầu trang', 120),
      text: text(hero.text, 400),
      cta: text(hero.cta, 40) || 'Chọn ống',
    },
    lines: list(input.lines, 8).map((line, i) => {
      const name = required(line?.name, `tên dòng ống thứ ${i + 1}`, 60);
      const sizes = list(line.sizes, 40)
        .map((s) => ({
          d: number(s?.d, `${name}: đường kính`, { min: 1, max: 2000 }),
          wall: number(s?.wall, `${name}: độ dày`, { min: 0.1, max: 200 }),
          pn: number(s?.pn, `${name}: áp suất PN`, { min: 0, max: 100, fallback: 0 }),
          price: number(s?.price, `${name}: giá`, { fallback: 0 }),
        }))
        .sort((a, b) => a.d - b.d || a.wall - b.wall);
      if (!sizes.length) throw new ValidationError(`${name} cần ít nhất một cỡ ống.`);
      const seen = new Set();
      for (const s of sizes) {
        if (s.wall * 2 >= s.d) throw new ValidationError(`${name}: Ø${s.d} có độ dày lớn hơn bán kính ống.`);
        if (seen.has(s.d)) throw new ValidationError(`${name}: cỡ Ø${s.d} bị nhập hai lần.`);
        seen.add(s.d);
      }
      return {
        id: uniqueId(line.id, name, lineIds),
        name,
        code: text(line.code, 30) || name,
        visible: line.visible !== false,
        summary: text(line.summary, 500),
        use: text(line.use, 160),
        temp: text(line.temp, 80),
        joint: text(line.joint, 80),
        standard: text(line.standard, 80),
        unitName: text(line.unitName, 20) || 'cây',
        unitLength: number(line.unitLength, `${name}: chiều dài một đơn vị`, { min: 0.1, max: 1000 }),
        fitting: FITTINGS.has(line.fitting) ? line.fitting : 'socket',
        pipeColor: color(line.pipeColor, `${name}: màu ống`),
        stripeColor: color(line.stripeColor, `${name}: màu sọc`, { optional: true }),
        background: color(line.background, `${name}: màu nền`),
        sizes,
      };
    }),
    shop: {
      visible: shop.visible !== false,
      title: text(shop.title, 120) || 'Phụ kiện',
      text: text(shop.text, 300),
    },
    products: checkedList(input.products ?? [], 500, 'Phụ kiện').map((p, i) => {
      const name = required(p?.name, `tên sản phẩm thứ ${i + 1}`, 100);
      return {
        id: uniqueId(p.id, name, productIds),
        name,
        category: text(p.category, 50) || 'Khác',
        description: text(p.description, 300),
        unit: text(p.unit, 20) || 'cái',
        price: number(p.price, `${name}: giá`, { fallback: 0 }),
        image: imagePath(p.image),
        visible: p.visible !== false,
      };
    }),
    steps: {
      visible: steps.visible !== false,
      title: text(steps.title, 120),
      items: checkedList(photos, 300, 'Ảnh thi công').map(s => ({
        title: required(s.title, 'tiêu đề ảnh thi công', 120), text: text(s.text, 240),
        image: imagePath(s.image), thumb: imagePath(s.thumb), visible: s.visible !== false, home: s.home !== false,
      })),
      videos: checkedList(steps.videos ?? defaultVideos, 100, 'Video').map(video),
    },
    faq: {
      visible: faq.visible !== false,
      title: text(faq.title, 120),
      items: list(faq.items, 30)
        .map((f) => ({ q: text(f?.q, 200), a: text(f?.a, 1000) }))
        .filter((f) => f.q && f.a),
    },
    contact: {
      benefits: checkedList(contact.benefits ?? ['Tư vấn chọn phụ kiện', 'Báo giá chi tiết', 'Xác nhận qua điện thoại'], 3, 'Tiện ích').map(v => text(v, 100)),
      title: text(contact.title, 120) || 'Nhận báo giá',
      text: text(contact.text, 300),
    },
  };
}

// Khách chỉ gửi mã hàng và số lượng. Tên và giá luôn lấy từ dữ liệu trên server.
function quoteContact(input) {
  const name = required(input?.name, 'tên người nhận báo giá', 80);
  const phone = text(input.phone, 30);
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 12) {
    throw new ValidationError('Số điện thoại cần 9 đến 12 chữ số.');
  }

  return { name, phone, address: text(input.address, 200), note: text(input.note, 1000) };
}

export function normalizeQuote(input, content) {
  const contact = quoteContact(input);
  const items = [];
  const quantities = new Map();
  for (const raw of list(input.items, 100)) {
    if (raw?.type === 'line') {
      const line = content.lines.find((l) => l.id === raw.id && l.visible);
      const size = line?.sizes.find((s) => s.d === Number(raw.d));
      if (!size) continue;
      const meters = number(raw.qty, 'Số mét', { min: 1, max: 1e6 });
      const units = Math.ceil(meters / line.unitLength);
      const key = `line:${line.id}`;
      quantities.set(key, (quantities.get(key) ?? 0) + units);
      const total = Math.round(units * line.unitLength * size.price);
      items.push({
        label: `${line.name} Ø${size.d} × ${String(size.wall).replace('.', ',')} mm`,
        quantity: `${meters} m (${units} ${line.unitName})`,
        total,
      });
    } else if (raw?.type === 'product') {
      const product = content.products.find((p) => p.id === raw.id && p.visible);
      if (!product) continue;
      const qty = number(raw.qty, 'Số lượng', { min: 1, max: 1e6 });
      if (!Number.isInteger(qty)) throw new ValidationError('Số lượng phải là số nguyên.');
      const key = productGroupKey(product);
      quantities.set(key, (quantities.get(key) ?? 0) + qty);
      items.push({ productId: product.id, label: fullName(product), quantity: `${qty} ${product.unit}`, total: qty * product.price });
    }
  }

  if (!items.length) throw new ValidationError('Vui lòng chọn sản phẩm để đặt hàng.');
  if ([...quantities.values()].some(qty => qty < MIN_ORDER_QTY)) {
    throw new ValidationError(`Đặt tối thiểu ${MIN_ORDER_QTY} cái cho mỗi dòng sản phẩm.`);
  }
  return {
    ...contact,
    items,
    total: items.reduce((sum, i) => sum + i.total, 0),
  };
}

// Phiếu cũ giữ tên và giá tại thời điểm khách gửi, kể cả khi sản phẩm đã bị xóa.
export function restoreQuote(q) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(q?.id) ||
      !Number.isFinite(Date.parse(q.createdAt)) || !['new','contacted','done'].includes(q.status)) {
    throw new ValidationError('Phiếu báo giá trong bản sao không hợp lệ.');
  }
  const info = quoteContact(q);
  const items = checkedList(q.items, 100, 'Chi tiết báo giá').map(i => ({
    ...(i.productId && { productId: text(i.productId, 100) }),
    label: required(i.label, 'tên hàng', 200), quantity: required(i.quantity, 'số lượng', 150),
    total: number(i.total, 'Thành tiền', { max: Number.MAX_VALUE }),
  }));
  return { ...info, id: q.id, createdAt: new Date(q.createdAt).toISOString(), status: q.status,
    items, total: items.reduce((sum, i) => sum + i.total, 0) };
}
