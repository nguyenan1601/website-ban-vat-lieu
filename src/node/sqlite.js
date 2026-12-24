// Bọc SQLite có sẵn trong Node theo đúng cách gọi của Cloudflare D1, để src/store.js dùng chung.
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(file, schemaSql) {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  sqlite.exec(schemaSql);

  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  });

  return { prepare: (sql) => statement(sql), close: () => sqlite.close() };
}
