// Chỉ dùng WebCrypto để chạy được cả trên Cloudflare Workers lẫn Node.
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { ValidationError } from './schema.js';

const COOKIE = 'sid';
const SESSION_MS = 12 * 60 * 60 * 1000;
const ITERATIONS = 100_000; // Mức cao nhất Cloudflare Workers cho phép.
export const MIN_PASSWORD = 10;

const encoder = new TextEncoder();
const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
export const randomToken = (bytes = 32) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (data) =>
  toHex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? encoder.encode(data) : data));

// So sánh hai chuỗi hex cùng độ dài mà thời gian chạy không phụ thuộc vị trí khác nhau.
function sameHex(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) {
    throw new ValidationError(`Mật khẩu mới cần ít nhất ${MIN_PASSWORD} ký tự.`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${ITERATIONS}:${toHex(salt)}:${await derive(password, salt, ITERATIONS)}`;
}

// Khi chưa đổi mật khẩu lần nào thì dùng tài khoản đặt trong biến môi trường / secret.
export async function checkLogin(store, initial, username, password) {
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200) return false;
  const saved = await store.getAdmin();
  if (!saved) {
    if (!initial?.password) {
      throw new ValidationError('Chưa đặt mật khẩu quản trị. Xem mục "Đặt mật khẩu quản trị" trong README.');
    }
    const same = sameHex(await sha256(password), await sha256(initial.password));
    return same && username === (initial.username || 'admin');
  }
  const [iterations, salt, hash] = saved.passwordHash.split(':');
  const same = sameHex(await derive(password, fromHex(salt), Number(iterations)), hash);
  return same && username === saved.username;
}

const cookieOptions = (secure) => ({ httpOnly: true, sameSite: 'Strict', secure, path: '/' });

// Dữ liệu chỉ lưu mã băm của phiên, nên lộ bảng sessions cũng không đăng nhập được.
export async function startSession(c, store, secure) {
  const token = randomToken();
  await store.addSession(await sha256(token), Date.now() + SESSION_MS);
  setCookie(c, COOKIE, token, { ...cookieOptions(secure), maxAge: SESSION_MS / 1000 });
}

export async function hasSession(c, store) {
  const token = getCookie(c, COOKIE);
  return Boolean(token) && store.hasSession(await sha256(token), Date.now());
}

export async function endSession(c, store, secure) {
  const token = getCookie(c, COOKIE);
  if (token) await store.deleteSession(await sha256(token));
  deleteCookie(c, COOKIE, cookieOptions(secure));
}
