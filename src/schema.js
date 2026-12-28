import { fullName } from './product.js';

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
  if (!/^\/(img|uploads)\/[a-z0-9/_-]+\.(webp|png|jpg|jpeg|avif)$/i.test(out)) {
    throw new ValidationError('Ảnh phải được tải lên từ trang quản trị.');
  }
  return out;
}

const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

export function normalizeContent(input) {
  if (!input || typeof input !== 'object') throw new ValidationError('Nội dung gửi lên không hợp lệ.');
  const { site = {}, hero = {}, shop = {}, steps = {}, faq = {}, contact = {} } = input;
  const lineIds = new Set();
  const productIds = new Set();

  return {
    site: {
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
    products: list(input.products, 500).map((p, i) => {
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
      items: list(steps.items, 6)
        .map((s) => ({ title: text(s?.title, 60), text: text(s?.text, 240), image: imagePath(s?.image) }))
        .filter((s) => s.title),
    },
    faq: {
      visible: faq.visible !== false,
      title: text(faq.title, 120),
      items: list(faq.items, 30)
        .map((f) => ({ q: text(f?.q, 200), a: text(f?.a, 1000) }))
        .filter((f) => f.q && f.a),
    },
    contact: {
      title: text(contact.title, 120) || 'Nhận báo giá',
      text: text(contact.text, 300),
    },
  };
}

// Khách chỉ gửi mã hàng và số lượng. Tên và giá luôn lấy từ dữ liệu trên server.
export function normalizeQuote(input, content) {
  const name = required(input?.name, 'tên người nhận báo giá', 80);
  const phone = text(input.phone, 30);
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 12) {
    throw new ValidationError('Số điện thoại cần 9 đến 12 chữ số.');
  }

  const items = [];
  for (const raw of list(input.items, 100)) {
    if (raw?.type === 'line') {
      const line = content.lines.find((l) => l.id === raw.id && l.visible);
      const size = line?.sizes.find((s) => s.d === Number(raw.d));
      if (!size) continue;
      const meters = number(raw.qty, 'Số mét', { min: 1, max: 1e6 });
      const units = Math.ceil(meters / line.unitLength);
      const total = Math.round(units * line.unitLength * size.price);
      items.push({
        label: `${line.name} Ø${size.d} × ${String(size.wall).replace('.', ',')} mm`,
        quantity: `${meters} m (${units} ${line.unitName})`,
        total,
      });
    } else if (raw?.type === 'product') {
      const product = content.products.find((p) => p.id === raw.id && p.visible);
      if (!product) continue;
      const qty = Math.round(number(raw.qty, 'Số lượng', { min: 1, max: 1e6 }));
      items.push({ productId: product.id, label: fullName(product), quantity: `${qty} ${product.unit}`, total: qty * product.price });
    }
  }

  return {
    name,
    phone,
    address: text(input.address, 200),
    note: text(input.note, 1000),
    items,
    total: items.reduce((sum, i) => sum + i.total, 0),
  };
}
