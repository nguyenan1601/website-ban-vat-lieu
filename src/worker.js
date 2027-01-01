// Điểm vào khi chạy trên Cloudflare Workers.
import { createApp } from './app.js';
import { createStore } from './store.js';

export default createApp((c) => ({
  store: createStore(c.env.DB),
  admin: { username: c.env.ADMIN_USER || 'admin', password: c.env.ADMIN_PASSWORD },
  ip: c.req.header('cf-connecting-ip') ?? 'local',
  siteUrl: c.env.SITE_URL,
  email: { apiKey: c.env.RESEND_API_KEY, from: c.env.QUOTE_EMAIL_FROM, to: c.env.QUOTE_EMAIL_TO },
  waitUntil: (promise) => c.executionCtx.waitUntil(promise),
  secure: new URL(c.req.url).protocol === 'https:',
}));
