// Mọi câu lệnh dữ liệu nằm ở đây. `db` là Cloudflare D1, hoặc lớp bọc SQLite trong src/node/sqlite.js.
import seed from '../seed/content.json' with { type: 'json' };
import { normalizeContent } from './schema.js';

export function createStore(db) {
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const first = (sql, ...args) => db.prepare(sql).bind(...args).first();

  async function getSetting(key) {
    const row = await first('SELECT value FROM settings WHERE key = ?', key);
    return row ? JSON.parse(row.value) : null;
  }
  const setSetting = (key, value) =>
    run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      JSON.stringify(value),
    );

  return {
    // Chưa sửa gì trong trang quản trị thì hiện nội dung mẫu.
    getContent: async () => normalizeContent((await getSetting('content')) ?? seed),
    async setContent(input) {
      const clean = normalizeContent(input);
      await setSetting('content', clean);
      return clean;
    },

    getAdmin: () => getSetting('admin'),
    setAdmin: (admin) => setSetting('admin', admin),

    async listQuotes() {
      const { results } = await db
        .prepare('SELECT id, created_at, status, data FROM quotes ORDER BY created_at DESC LIMIT 1000')
        .all();
      return results.map((r) => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at, status: r.status }));
    },
    async backupQuotes(after) {
      const { results } = await db.prepare('SELECT id, created_at, status, data FROM quotes WHERE id > ? ORDER BY id LIMIT 30').bind(after).all();
      return results.map(r => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at, status: r.status }));
    },
    async restoreQuote({ id, createdAt, status, ...data }) {
      const result = await run('INSERT INTO quotes (id, created_at, status, data) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
        id, createdAt, status, JSON.stringify(data));
      return result.meta.changes;
    },
    async getQuote(id) {
      const r = await first('SELECT id, created_at, status, data FROM quotes WHERE id = ?', id);
      return r && { ...JSON.parse(r.data), id: r.id, createdAt: r.created_at, status: r.status };
    },
    async addQuote(quote) {
      const id = crypto.randomUUID();
      await run(
        'INSERT INTO quotes (id, created_at, data) VALUES (?, ?, ?)',
        id,
        new Date().toISOString(),
        JSON.stringify(quote),
      );
      return id;
    },
    async setQuoteStatus(id, status) {
      return (await run('UPDATE quotes SET status = ? WHERE id = ?', status, id)).meta.changes > 0;
    },
    async deleteQuote(id) {
      return (await run('DELETE FROM quotes WHERE id = ?', id)).meta.changes > 0;
    },

    addUpload: (name, type, bytes) =>
      run('INSERT INTO uploads (name, type, bytes) VALUES (?, ?, ?) ON CONFLICT (name) DO NOTHING', name, type, bytes),
    async getUpload(name) {
      const row = await first('SELECT type, bytes FROM uploads WHERE name = ?', name);
      return row && { type: row.type, bytes: new Uint8Array(row.bytes) };
    },

    addSession: (tokenHash, expires) => run('INSERT INTO sessions (token_hash, expires) VALUES (?, ?)', tokenHash, expires),
    async hasSession(tokenHash, now) {
      return Boolean(await first('SELECT 1 AS ok FROM sessions WHERE token_hash = ? AND expires > ?', tokenHash, now));
    },
    deleteSession: (tokenHash) => run('DELETE FROM sessions WHERE token_hash = ?', tokenHash),
    deleteAllSessions: () => run('DELETE FROM sessions'),

    // Đếm một lượt gọi và trả về tổng số lượt trong khung thời gian hiện tại.
    async countHit(key, now, windowMs) {
      const row = await first(
        `INSERT INTO hits (key, count, reset) VALUES (?1, 1, ?2)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN reset < ?3 THEN 1 ELSE count + 1 END,
           reset = CASE WHEN reset < ?3 THEN ?2 ELSE reset END
         RETURNING count`,
        key,
        now + windowMs,
        now,
      );
      return row.count;
    },
    async deleteExpired(now) {
      await run('DELETE FROM sessions WHERE expires < ?', now);
      await run('DELETE FROM hits WHERE reset < ?', now);
    },
  };
}
