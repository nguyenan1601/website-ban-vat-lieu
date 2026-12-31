import { unzipSync } from '../vendor/unzip.js';

function xml(bytes) {
  const source = new TextDecoder().decode(bytes);
  if (/<!DOCTYPE/i.test(source)) throw new Error('XML không hợp lệ.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Không đọc được trang tính.');
  return doc;
}

export async function readProducts(file, current) {
  if (file.size > 5_000_000) throw new Error('File Excel tối đa 5 MB.');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => ['xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml'].includes(f.name) && f.originalSize <= 8_000_000,
  });
  const sheet = files['xl/worksheets/sheet1.xml'];
  if (!sheet) throw new Error('Chọn file .xlsx theo mẫu Xuất Excel.');
  const shared = files['xl/sharedStrings.xml'];
  const strings = shared ? [...xml(shared).querySelectorAll('si')].map((s) => s.textContent) : [];
  const rows = [...xml(sheet).querySelectorAll('row')].map((row) => {
    const cells = {};
    for (const c of row.querySelectorAll('c')) {
      const key = c.getAttribute('r').replace(/\d/g, '');
      if (c.querySelector('f')) throw new Error('Hãy chuyển công thức thành giá trị trước khi nhập.');
      const v = c.textContent.trim();
      cells[key] = c.getAttribute('t') === 's' ? strings[Number(v)]?.trim() : v;
    }
    return cells;
  });
  const header = rows.findIndex((r) => r.B === 'Mã sản phẩm' && r.C === 'Tên sản phẩm' && r.F === 'Đơn giá (đ)');
  if (header < 0) throw new Error('Sai cột. Hãy dùng bảng Xuất Excel từ mục Phụ kiện.');
  const products = structuredClone(current);
  const existing = new Map(products.filter((p) => p.id).map((p) => [p.id, p]));
  const seen = new Set();
  let added = 0;
  for (const [i, r] of rows.entries()) {
    if (i <= header || !Object.values(r).some(Boolean)) continue;
    const id = (r.B || '').toLowerCase();
    const price = r.F === 'Liên hệ' ? 0 : Number(r.F);
    if (
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) ||
      id.length > 60 ||
      seen.has(id) ||
      !r.C ||
      r.C.length > 100 ||
      !r.F ||
      !Number.isSafeInteger(price) ||
      price < 0 ||
      price > 1e10 ||
      r.D?.length > 50 ||
      r.E?.length > 20 ||
      r.G?.length > 300 ||
      (r.H && !['Đang hiện', 'Đang ẩn'].includes(r.H))
    ) {
      throw new Error(`Dòng ${i + 1} không hợp lệ. Kiểm tra mã duy nhất, tên, đơn giá và trạng thái.`);
    }
    seen.add(id);
    const product = existing.get(id) || { id, image: '', visible: true };
    Object.assign(product, {
      name: r.C,
      category: r.D || 'Khác',
      unit: r.E || 'cái',
      price,
      description: r.G || '',
      visible: r.H ? r.H === 'Đang hiện' : product.visible,
    });
    if (!existing.has(id)) {
      products.push(product);
      added++;
    }
  }
  if (!seen.size || products.length > 500) throw new Error('Bảng trống hoặc vượt 500 phụ kiện.');
  return { products, added, updated: seen.size - added };
}
