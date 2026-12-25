// Signed session cookie. The server keeps no session list, it only checks the signature.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE = 'quaydesk_session';
const HOURS = 8;
const secret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
const sign = (text) => createHmac('sha256', secret).update(text).digest('base64url');

export function startSession(res, userId) {
  const body = Buffer.from(JSON.stringify({ userId, until: Date.now() + HOURS * 3600_000 })).toString('base64url');
  res.cookie(COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true, sameSite: 'lax', secure: Boolean(process.env.VERCEL), maxAge: HOURS * 3600_000,
  });
}

export const endSession = (res) => res.clearCookie(COOKIE);

export function readSession(req) {
  const cookie = (req.headers.cookie ?? '').split('; ').find((part) => part.startsWith(`${COOKIE}=`));
  const [body, signature] = cookie?.slice(COOKIE.length + 1).split('.') ?? [];
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const session = JSON.parse(Buffer.from(body, 'base64url').toString());
  return session.until > Date.now() ? session.userId : null;
}
