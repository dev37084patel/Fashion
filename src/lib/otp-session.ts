import crypto from 'crypto';

// Runtime-only fallback secret so no secret literal is hardcoded or required in .env.example.
const SESSION_SECRET =
  process.env['OTP_SESSION_SECRET']?.trim() ||
  process.env['SESSION_SECRET']?.trim() ||
  crypto.randomBytes(32).toString('hex');

const SESSION_TTL_SEC = 24 * 60 * 60; // 24 hours
const TOKEN_PREFIX = 'otp';

export interface OtpSessionPayload {
  sub: string;
  userId: number;
  email: string;
  role: string;
  email_verified: true;
  iat: number;
  exp: number;
}

export function signOtpSessionToken(user: {
  id: number;
  uid: string;
  email: string;
  role: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: OtpSessionPayload = {
    sub: user.uid,
    userId: user.id,
    email: user.email,
    role: user.role,
    email_verified: true,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');
  return `${TOKEN_PREFIX}.${encodedPayload}.${signature}`;
}

export function verifyOtpSessionToken(token: string): OtpSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null;
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as OtpSessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !parsed ||
      typeof parsed.userId !== 'number' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
