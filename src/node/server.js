// Điểm vào khi chạy trên VPS hoặc máy cá nhân.
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { createApp } from '../app.js';
import { hashPassword, randomToken } from '../auth.js';
import { SECURITY_HEADERS } from '../headers.js';
import { createStore } from '../store.js';
import { openDatabase } from './sqlite.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const { PORT = '3000', DATA_DIR = 'data', ADMIN_USER = 'admin', ADMIN_PASSWORD, BEHIND_HTTPS_PROXY } = process.env;
const behindProxy = BEHIND_HTTPS_PROXY === '1';

const dataDir = path.resolve(root, DATA_DIR);
mkdirSync(dataDir, { recursive: true });
const schema = readFileSync(path.join(root, 'migrations', '0001_init.sql'), 'utf8');
const store = createStore(openDatabase(path.join(dataDir, 'site.db'), schema));

if (!ADMIN_PASSWORD && !(await store.getAdmin())) {
  const password = randomToken(8);
  await store.setAdmin({ username: ADMIN_USER, passwordHash: await hashPassword(password) });
  console.log(`\nTài khoản quản trị: ${ADMIN_USER}\nMật khẩu (chỉ hiện một lần này): ${password}`);
}

const site = createApp((c) => ({
  store,
  admin: { username: ADMIN_USER, password: ADMIN_PASSWORD },
  // Nginx/Caddy nối IP thật của khách vào cuối X-Forwarded-For.
  ip: (behindProxy && c.req.header('x-forwarded-for')?.split(',').at(-1).trim()) || getConnInfo(c).remote.address,
  secure: behindProxy,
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
app.route('/', site);

serve({ fetch: app.fetch, port: Number(PORT) }, ({ port }) => {
  console.log(`\nTrang web:  http://localhost:${port}\nQuản trị:   http://localhost:${port}/admin/\n`);
});
