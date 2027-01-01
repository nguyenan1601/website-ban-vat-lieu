import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { notifyQuote, quoteEmail } from '../src/email.js';
import { openDatabase } from '../src/node/sqlite.js';
import { createStore } from '../src/store.js';

const schema = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
const email = { apiKey: 're_test', from: 'APEC <don@shop.test>', to: 'a@shop.test, b@shop.test' };
const saved = { name: 'An <b>', phone: '0900000001', address: '', note: 'Gọi\nlại', items: [{ label: 'Cút', quantity: '20 cái', total: 107200 }], total: 107200 };
const body = { name: 'An', phone: '0900 000 001', items: [{ type: 'product', id: 'ap01-20', qty: 20 }] };
const original = { fetch: globalThis.fetch, log: console.log, error: console.error };

let calls;
let replies;
beforeEach(() => {
  calls = [];
  replies = [];
  console.log = console.error = () => {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), key: new Headers(init.headers).get('idempotency-key'), body: JSON.parse(init.body) });
    const status = replies.shift() ?? 200;
    return Response.json(status === 200 ? { id: 'mail-1' } : { name: 'loi', message: 'loi', statusCode: status }, { status });
  };
});
afterEach(() => {
  globalThis.fetch = original.fetch;
  console.log = original.log;
  console.error = original.error;
});

function order(options, input = body) {
  const store = createStore(openDatabase(':memory:', schema));
  const pending = [];
  const app = createApp(() => ({ store, admin: {}, ip: '1', secure: true, waitUntil: (p) => pending.push(p), ...options }));
  const response = app.request('https://shop.test/api/quotes', {
    method: 'POST', headers: { host: 'shop.test', 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  return { store, pending, response };
}

test('đơn mới gửi một email tới mọi người nhận, dùng mã đơn chống trùng', async () => {
  const { store, pending, response } = order({ email });
  assert.equal((await response).status, 201);
  await Promise.all(pending);
  const [quote] = await store.listQuotes();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].key, `quote/${quote.id}`);
  assert.deepEqual(calls[0].body.to, ['a@shop.test', 'b@shop.test']);
  assert.match(calls[0].body.text, /https:\/\/shop\.test\/admin\//);
});

test('email lỗi thì đơn vẫn được lưu và khách vẫn thấy thành công', async () => {
  replies = [403];
  const { store, pending, response } = order({ email });
  assert.equal((await response).status, 201);
  await Promise.all(pending);
  assert.equal(calls.length, 1);
  assert.equal((await store.listQuotes()).length, 1);
});

test('không gửi email khi chưa cấu hình hoặc khi bot điền ô ẩn', async () => {
  assert.equal((await order({}).response).status, 201);
  assert.equal((await order({ email: { ...email, apiKey: undefined } }).response).status, 201);
  assert.equal((await order({ email }, { ...body, website: 'spam' }).response).status, 201);
  assert.equal(calls.length, 0);
});

test('lỗi tạm thời được gửi lại với cùng khóa', async () => {
  replies = [500, 429];
  await notifyQuote(email, 'x', saved, 'https://shop.test/admin/', [0, 0]);
  assert.deepEqual(calls.map((c) => c.key), ['quote/x', 'quote/x', 'quote/x']);
});

test('nội dung khách nhập được escape trong HTML', () => {
  const mail = quoteEmail(saved, 'https://shop.test/admin/');
  assert.match(mail.html, /An &lt;b&gt;/);
  assert.doesNotMatch(mail.html, /An <b>/);
  assert.match(mail.text, /107\.200 đ/);
});
