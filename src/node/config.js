import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const { env } = process;
export const port = Number(env.PORT || 3000);
export const adminUser = env.ADMIN_USER || 'admin';
export const adminPassword = env.ADMIN_PASSWORD;
export const siteUrl = env.SITE_URL;
export const email = { apiKey: env.RESEND_API_KEY, from: env.QUOTE_EMAIL_FROM, to: env.QUOTE_EMAIL_TO };
export const behindProxy = env.BEHIND_PROXY === '1';

const dataDir = path.resolve(root, env.DATA_DIR || 'data');
mkdirSync(dataDir, { recursive: true });
export const databaseFile = path.join(dataDir, 'site.db');
