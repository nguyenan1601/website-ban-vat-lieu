import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { XLSX_MIME } from '../src/export.js';
import { openDatabase } from '../src/node/sqlite.js';
import { createStore } from '../src/store.js';

const schema = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
const PASSWORD = 'mat-khau-thu-nghiem';
const decoder = new TextDecoder();

// Giải mã file ZIP (phương thức STORE) để kiểm tra cấu trúc và nội dung từng tệp XML trong .xlsx.
function unzipStore(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50, 'Thiếu chữ ký EOCD của ZIP');
  const count = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const files = new Map();
  let pos = cdOffset;
  for (let i = 0; i < count; i += 1) {
    assert.equal(view.getUint32(pos, true), 0x02014b50, 'Thiếu chữ ký Central Directory');
    const method = view.getUint16(pos + 10, true);
    assert.equal(method, 0);
    const size = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    assert.equal(view.getUint32(localOffset, true), 0x04034b50, 'Thiếu chữ ký Local File Header');
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    files.set(name, decoder.decode(bytes.subarray(dataStart, dataStart + size)));
  }
  return files;
}

let store;
let app;

beforeEach(() => {
  store = createStore(openDatabase(':memory:', schema));
  app = createApp(() => ({ store, admin: { username: 'admin', password: PASSWORD }, ip: '10.0.0.1', secure: true }));
});

const send = (path, { method = 'GET', body, headers = {} } = {}) =>
  app.request(`https://shop.test${path}`, {
    method,
    headers: { host: 'shop.test', ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body && JSON.stringify(body),
  });

async function login() {
  const response = await send('/api/admin/login', { method: 'POST', body: { username: 'admin', password: PASSWORD } });
  return response.headers.get('set-cookie').split(';')[0];
}

test('mẫu APEC chỉ dành cho quản trị, đúng 9 đơn giá, công thức và tổng đã gồm VAT', async () => {
  const rows = [5360, 5361, 5700, 7500, 7500, 8100, 14950, 14950, 16000]
    .map((price, i) => ({ name: 'Phụ kiện ' + i, unit: 'Cái', price, quantity: i === 1 ? 2 : i === 7 ? 3 : 0 }));
  const body = { customer: 'An & Co', reference: 'BG-01', date: '2026-12-28', rows };
  const url = '/api/admin/export/apec';
  assert.equal((await send(url, { method: 'POST', body })).status, 401);
  const headers = { cookie: await login() };
  const blank = await send(url, { headers });
  assert.match(unzipStore(new Uint8Array(await blank.arrayBuffer())).get('xl/sharedStrings.xml'), /ĐƠN ĐẶT HÀNG/);
  const products = (await (await send('/api/admin/content', { headers })).json()).products;
  const response = await send(url, { method: 'POST', headers, body });
  assert.equal(response.status, 200);
  const files = unzipStore(new Uint8Array(await response.arrayBuffer()));
  assert.ok(files.has('xl/media/image1.png'));
  assert.match(files.get('xl/sharedStrings.xml'), /ĐƠN ĐẶT HÀNG/);
  assert.match(files.get('xl/sharedStrings.xml'), /Khách hàng :/);
  assert.match(files.get('xl/sharedStrings.xml'), /Lý do :/);
  assert.match(files.get('xl/sharedStrings.xml'), /Đơn giá đã bao gồm thuế VAT/);
  assert.doesNotMatch(files.get('xl/styles.xml'), /style="hair"/);
  assert.match(files.get('xl/styles.xml'), /style="double"/);
  const sheet = files.get('xl/worksheets/sheet2.xml');
  assert.match(sheet, /An &amp; Co/);
  assert.ok(sheet.includes('28/12/2026'));
  assert.ok(sheet.includes('BG-01'));
  rows.forEach(({ price, quantity }, i) => {
    const n = i + 12;
    const id = `ap0${i % 3 + 1}-${[20, 25, 32][Math.floor(i / 3)]}`;
    assert.equal(products.find(p => p.id === id).price, price);
    assert.match(sheet, new RegExp(`r="F${n}"[^>]*><v>${price}</v>`));
    assert.ok(sheet.includes(`E${n}*F${n}</f><v>${quantity * price}</v>`));
  });
  assert.ok(sheet.includes('SUM(G12:G20)</f><v>55572</v>'));
  rows[2].quantity = -1;
  assert.equal((await send(url, { method: 'POST', headers, body })).status, 400);
});

test('mẫu APEC co giãn theo số sản phẩm, giữ công thức và yêu cầu giá khi có số lượng', async () => {
  const headers = { cookie: await login() };
  const post = rows => send('/api/admin/export/apec', {
    method: 'POST', headers, body: { customer: 'An', reference: '', date: '2026-12-28', rows },
  });
  const product = { name: 'Ống & phụ kiện', unit: 'bộ', quantity: 2, price: 12000 };
  for (const count of [1, 12, 100]) {
    const result = await post(Array(count).fill(product));
    assert.equal(result.status, 200);
    const files = unzipStore(new Uint8Array(await result.arrayBuffer()));
    const xml = files.get('xl/worksheets/sheet2.xml');
    assert.ok(files.get('xl/workbook.xml').includes(`BG!$A$1:$I$${count + 22}</definedName>`));
    assert.match(xml, /fitToPage="true"/);
    assert.match(xml, /paperSize="9" fitToWidth="1" fitToHeight="1"/);
    const last = count + 11;
    assert.equal(xml.match(/Ống &amp; phụ kiện/g).length, count);
    assert.ok(xml.includes(`E${last}*F${last}</f><v>24000</v>`));
    assert.ok(xml.includes(`SUM(G12:G${last})</f><v>${count * 24000}</v>`));
    assert.ok(xml.includes(`ref="A${last + 4}:I${last + 4}"`));
    assert.equal(xml.match(/<mergeCell /g).length, 17 + 2 * count);
  }
  assert.equal((await post([{ ...product, price: 0 }])).status, 400);
  assert.equal((await post([{ ...product, price: 0, quantity: 0 }])).status, 200);
});

const testLine = {
  id: 'pvc-u',
  name: 'Ống PVC-U',
  code: 'PVC-U',
  visible: true,
  summary: 'Ống thoát nước',
  use: 'Thoát nước dân dụng',
  temp: '0–45 °C',
  joint: 'Dán keo',
  standard: 'TCVN 8491',
  unitName: 'cây',
  unitLength: 4,
  fitting: 'socket',
  pipeColor: '#a9b4bb',
  stripeColor: '',
  background: '#e4eaec',
  sizes: [
    { d: 21, wall: 1.6, pn: 15, price: 8900 },
    { d: 60, wall: 2.8, pn: 9, price: 0 },
  ],
};

test('xuất Excel danh sách yêu cầu báo giá (đủ 2 sheet và hỗ trợ lọc trạng thái)', async () => {
  const cookie = await login();
  const content = await store.getContent();
  content.products.find((p) => p.id === 'vai-bo').price = 0;
  await store.setContent(content);
  await send('/api/quotes', {
    method: 'POST',
    body: {
      name: 'Nguyễn Văn A & B <C>',
      phone: '0911 222 333',
      address: 'Hải Phòng',
      note: 'Giao gấp\nGọi trước',
      items: [
        { type: 'product', id: 'ap01-20', qty: 10 },
        { type: 'product', id: 'vai-bo', qty: 10 },
      ],
    },
  });
  await send('/api/quotes', {
    method: 'POST',
    body: {
      name: 'Trần Thị B',
      phone: '0988 777 666',
      items: [{ type: 'product', id: 'ap01-25', qty: 20 }],
    },
  });

  const quotes = await store.listQuotes();
  const second = quotes.find((q) => q.name === 'Trần Thị B');
  await send(`/api/admin/quotes/${second.id}`, { method: 'PATCH', body: { status: 'done' }, headers: { cookie } });

  const response = await send('/api/admin/export/quotes', { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), XLSX_MIME);
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="yeu-cau-bao-gia-\d{4}-\d{2}-\d{2}\.xlsx"$/);

  const files = unzipStore(new Uint8Array(await response.arrayBuffer()));
  for (const required of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
    assert.ok(files.has(required), `Thiếu ${required}`);
  }
  const workbook = files.get('xl/workbook.xml');
  assert.match(workbook, /name="Tổng hợp báo giá"/);
  assert.match(workbook, /name="Chi tiết mặt hàng"/);

  const sheet1 = files.get('xl/worksheets/sheet1.xml');
  assert.match(sheet1, /Nguyễn Văn A &amp; B &lt;C&gt;/);
  assert.match(sheet1, /0911 222 333/);
  assert.match(sheet1, /Trần Thị B/);
  assert.match(sheet1, />Mới</);
  assert.match(sheet1, />Xong</);
  assert.match(sheet1, /<v>150000<\/v>/); // 20 * 7500
  assert.match(sheet1, />Liên hệ</);

  const sheet2 = files.get('xl/worksheets/sheet2.xml');
  assert.match(sheet2, /Cút 90° D20/);
  assert.match(sheet2, /Cút 90° D25/);
  assert.match(sheet2, /Vai bò chữ U vượt dầm/);

  // Lọc theo trạng thái done chỉ xuất 1 phiếu.
  const filteredRes = await send('/api/admin/export/quotes?status=done', { headers: { cookie } });
  assert.equal(filteredRes.status, 200);
  assert.match(filteredRes.headers.get('content-disposition'), /yeu-cau-bao-gia-done-\d{4}-\d{2}-\d{2}\.xlsx/);
  const filteredSheet1 = unzipStore(new Uint8Array(await filteredRes.arrayBuffer())).get('xl/worksheets/sheet1.xml');
  assert.match(filteredSheet1, /Trần Thị B/);
  assert.doesNotMatch(filteredSheet1, /Nguyễn Văn A/);

  // Trạng thái lọc không hợp lệ trả về 400.
  assert.equal((await send('/api/admin/export/quotes?status=khong-co', { headers: { cookie } })).status, 400);
});

test('xuất Excel từng phiếu báo giá riêng lẻ và trả 404 khi phiếu không tồn tại', async () => {
  const cookie = await login();
  assert.equal((await send('/api/admin/export/quotes/khong-ton-tai', { headers: { cookie } })).status, 404);

  await send('/api/quotes', {
    method: 'POST',
    body: {
      name: 'Phạm Minh Tuấn',
      phone: '0909 123 456',
      address: 'Số 10 Lạch Tray',
      note: 'Báo giá trước thứ 6',
      items: [{ type: 'product', id: 'ap01-25', qty: 20 }],
    },
  });
  const [{ id }] = await store.listQuotes();

  const response = await send(`/api/admin/export/quotes/${id}`, { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), XLSX_MIME);
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="bao-gia-pham-minh-tuan-\d{4}-\d{2}-\d{2}\.xlsx"$/);

  const files = unzipStore(new Uint8Array(await response.arrayBuffer()));
  assert.match(files.get('xl/workbook.xml'), /name="Phiếu báo giá"/);
  const sheet = files.get('xl/worksheets/sheet1.xml');
  assert.match(sheet, /PHIẾU YÊU CẦU BÁO GIÁ/);
  assert.match(sheet, /Phạm Minh Tuấn/);
  assert.match(sheet, /0909 123 456/);
  assert.match(sheet, /Số 10 Lạch Tray/);
  assert.match(sheet, /Báo giá trước thứ 6/);
  assert.match(sheet, /<v>150000<\/v>/);
});

test('xuất Excel danh sách phụ kiện gồm cả sản phẩm đang hiện, đang ẩn và giá liên hệ', async () => {
  const cookie = await login();
  const content = await store.getContent();
  content.products.find((p) => p.id === 'ap01-32').visible = false;
  content.products.find((p) => p.id === 'vai-bo').price = 0;
  await store.setContent(content);

  const response = await send('/api/admin/export/products', { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), XLSX_MIME);
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="danh-sach-phu-kien-\d{4}-\d{2}-\d{2}\.xlsx"$/);

  const files = unzipStore(new Uint8Array(await response.arrayBuffer()));
  assert.match(files.get('xl/workbook.xml'), /name="Danh sách phụ kiện"/);
  const sheet = files.get('xl/worksheets/sheet1.xml');
  assert.match(sheet, /Cút 90° D20/);
  assert.match(sheet, /<v>5360<\/v>/);
  assert.match(sheet, />Liên hệ</);
  assert.match(sheet, />Đang hiện</);
  assert.match(sheet, />Đang ẩn</);
});

test('xuất Excel danh sách dòng ống và bảng cỡ ống có đủ 2 sheet', async () => {
  const cookie = await login();
  const content = await store.getContent();
  content.lines = [testLine];
  await store.setContent(content);

  const response = await send('/api/admin/export/lines', { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), XLSX_MIME);
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="danh-sach-dong-ong-\d{4}-\d{2}-\d{2}\.xlsx"$/);

  const files = unzipStore(new Uint8Array(await response.arrayBuffer()));
  const workbook = files.get('xl/workbook.xml');
  assert.match(workbook, /name="Tổng quan dòng ống"/);
  assert.match(workbook, /name="Bảng cỡ ống và giá"/);

  const sheet1 = files.get('xl/worksheets/sheet1.xml');
  assert.match(sheet1, /Ống PVC-U/);
  assert.match(sheet1, /TCVN 8491/);
  assert.match(sheet1, /Dán keo/);

  const sheet2 = files.get('xl/worksheets/sheet2.xml');
  assert.match(sheet2, /<v>21<\/v>/);
  assert.match(sheet2, /<v>1\.6<\/v>/);
  assert.match(sheet2, /<v>8900<\/v>/);
  assert.match(sheet2, /<v>35600<\/v>/); // 8900 * 4m
  assert.match(sheet2, />Liên hệ</);
});
