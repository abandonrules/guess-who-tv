import crypto from 'node:crypto';

export const adminConfigured = () => Boolean(process.env.ADMIN_PASSWORD);

export function isAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const provided = String(req.headers['x-admin-password'] ?? '');
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
