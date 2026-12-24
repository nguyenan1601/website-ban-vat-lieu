// Nạp dữ liệu đã xuất từ Cloudflare D1. Cách dùng: node src/node/import.js < site.sql
import { existsSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { text } from 'node:stream/consumers';
import { databaseFile } from './config.js';

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (existsSync(databaseFile)) stop(`Đã có dữ liệu ở ${databaseFile}. Không ghi đè. Chỉ nạp được trước khi chạy website lần đầu.`);
const sql = await text(process.stdin);
if (!sql.includes('settings')) stop('File đưa vào không phải dữ liệu xuất từ website này.');

const db = new DatabaseSync(databaseFile);
try {
  db.exec(sql);
  const { quotes } = db.prepare('SELECT count(*) AS quotes FROM quotes').get();
  db.close();
  console.log(`Đã nạp dữ liệu, gồm ${quotes} yêu cầu báo giá.`);
} catch (error) {
  db.close();
  rmSync(databaseFile);
  stop(`Không nạp được: ${error.message}`);
}
