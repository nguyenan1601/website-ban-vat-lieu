// Điểm vào khi chạy trên VPS hoặc máy cá nhân.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { createApp } from '../app.js';
import { hashPassword, randomToken } from '../auth.js';
import { SECURITY_HEADERS } from '../headers.js';
import { createStore } from '../store.js';
import { adminPassword, adminUser, behindProxy, databaseFile, email, port, root, siteUrl } from './config.js';
import { openDatabase } from './sqlite.js';

const schema = readFileSync(path.join(root, 'migrations', '0001_init.sql'), 'utf8');
const database = openDatabase(databaseFile, schema);
const store = createStore(database);

if (!adminPassword && !(await store.getAdmin())) {
  const password = randomToken(8);
  await store.setAdmin({ username: adminUser, passwordHash: await hashPassword(password) });
  console.log(`\nTài khoản quản trị: ${adminUser}\nMật khẩu (chỉ hiện một lần này): ${password}`);
}

const site = createApp((c) => ({
  store,
  siteUrl,
  email,
  admin: { username: adminUser, password: adminPassword },
  // Caddy/Nginx nối IP thật của khách vào cuối X-Forwarded-For.
  ip: (behindProxy && c.req.header('x-forwarded-for')?.split(',').at(-1).trim()) || getConnInfo(c).remote.address,
  // Cookie chỉ bỏ cờ Secure khi proxy nói rõ là đang chạy HTTP, tức là VPS chưa gắn tên miền.
  secure: behindProxy && c.req.header('x-forwarded-proto') !== 'http',
}));

const app = new Hono();
app.use(compress());
app.use(
  serveStatic({
    root: path.join(root, 'public'),
    onFound: (file, c) => {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value);
      c.header('Cache-Control', file.includes('fonts') ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }),
);
// Gọi thẳng thay vì gắn route để trang 404 của website được dùng.
app.all('*', (c) => site.fetch(c.req.raw, c.env));

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`\nTrang web:  http://localhost:${port}\nQuản trị:   http://localhost:${port}/admin/\n`);
});

// Docker và systemd gửi SIGTERM khi dừng: trả lời nốt yêu cầu đang dở rồi đóng dữ liệu.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}
