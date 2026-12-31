import { sha256 } from './auth.js';
import { ValidationError } from './schema.js';

// Một dòng uploads của D1 phải nhỏ hơn 2 MB. Chỉ ghi kích thước sau khi đủ các phần.
const PART = 1_800_000;
export const MAX_VIDEO = 40_000_000;

export async function saveVideo(store, bytes) {
  if (
    bytes.length < 24 ||
    String.fromCharCode(...bytes.slice(4, 8)) !== 'ftyp' ||
    !/^(iso[m2-9]|mp4[12]|avc1|M4V |MSNV|dash)/.test(String.fromCharCode(...bytes.slice(8, 12)))
  ) {
    throw new ValidationError('Chọn video MP4 hợp lệ.');
  }
  const name = (await sha256(bytes)).slice(0, 24) + '.mp4';
  for (let i = 0; i * PART < bytes.length; i++) {
    await store.addUpload(name + '.' + i, 'application/octet-stream', bytes.slice(i * PART, (i + 1) * PART));
  }
  await store.addUpload(name, 'video/mp4', new TextEncoder().encode(String(bytes.length)));
  return '/uploads/' + name;
}

export function playVideo(c, store, name, file) {
  const size = Number(new TextDecoder().decode(file.bytes));
  const range = c.req.header('range');
  let start = 0,
    end = size - 1;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2])) return c.body(null, 416, { 'Content-Range': 'bytes */' + size });
    start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    if (m[1] && m[2]) end = Math.min(end, Number(m[2]));
    if (start > end) return c.body(null, 416, { 'Content-Range': 'bytes */' + size });
    c.header('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  let index = Math.floor(start / PART);
  const body = new ReadableStream({
    async pull(controller) {
      const offset = index * PART;
      const part = await store.getUpload(name + '.' + index++);
      controller.enqueue(part.bytes.slice(Math.max(0, start - offset), end + 1 - offset));
      if (index * PART > end) controller.close();
    },
  });
  return c.body(body, range ? 206 : 200, {
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
}
