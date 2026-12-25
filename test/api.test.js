import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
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

const quote = { name: 'An', phone: '0900 000 001', items: [{ type: 'product', id: 'ap01-20', qty: 2 }] };
const pipeQuote = { ...quote, items: [{ type: 'line', id: 'pvc-u', d: 60, qty: 10, price: 1 }] };

test('trang chủ hiện phụ kiện APEC kèm header bảo mật', async () => {
  const response = await send('/', { method: 'GET' });
  const page = await response.text();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(page, /APEC Technology/);
  assert.match(page, /5\.360 đ/);
});

test('nút Liên hệ xổ ra đủ thông tin và bỏ mục để trống', async () => {
  const panel = async () => (await (await send('/', { method: 'GET' })).text()).match(/<ul class="contact-panel">[\s\S]*?<\/ul>/)[0];
  const full = await panel();
  for (const href of ['tel:0911198665', 'https://zalo.me/0911198666', 'mailto:anphucuong@gmail.com', 'https://www.google.com/maps/search/?api=1&amp;query=']) {
    assert.ok(full.includes(`href="${href}`), href);
  }
  assert.match(full, /Nhắn Zalo<\/b>0911 198 666/);
  assert.match(full, /13:30 – 17:30/);

  const content = await store.getContent();
  Object.assign(content.site, { zalo: '', email: '', address: '', hours: '' });
  await store.setContent(content);
  assert.equal((await panel()).match(/<li>/g).length, 1);
});

test('mọi API quản trị đều đòi đăng nhập', async () => {
  for (const [method, path] of [
    ['GET', '/content'], ['PUT', '/content'], ['GET', '/quotes'], ['PATCH', '/quotes/x'], ['DELETE', '/quotes/x'],
    ['POST', '/upload'], ['POST', '/password'], ['POST', '/preview'], ['POST', '/logout'],
  ]) {
    const response = await send(`/api/admin${path}`, { method, body: method === 'GET' ? undefined : {} });
    assert.equal(response.status, 401, `${method} ${path}`);
  }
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

test('báo giá lấy giá trên server và làm tròn lên theo cây', async () => {
  await store.setContent({ ...await store.getContent(), lines: [testLine] });
  assert.equal((await send('/api/quotes', { body: pipeQuote })).status, 201);
  const [saved] = await store.listQuotes();
  assert.equal(saved.items[0].label, 'Ống PVC-U Ø60 × 2,8 mm');
  assert.equal(saved.items[0].quantity, '10 m (3 cây)');
  assert.equal(saved.total, 12 * 43800);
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
