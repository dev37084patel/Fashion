import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { emailOtps, profiles, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { signOtpSessionToken } from '../lib/otp-session.ts';
import { INITIAL_ADMIN_EMAIL } from '../middleware/auth.ts';

export const authOtpRouter = Router();

type OtpProvider = 'gmail' | 'smtp' | 'resend' | 'none';

function detectOtpProvider(): OtpProvider {
  if (process.env['GMAIL_USER']?.trim() && process.env['GMAIL_APP_PASSWORD']?.trim()) {
    return 'gmail';
  }
  if (
    process.env['SMTP_HOST']?.trim() &&
    process.env['SMTP_USER']?.trim() &&
    process.env['SMTP_PASS']?.trim()
  ) {
    return 'smtp';
  }
  if (process.env['RESEND_API_KEY']?.trim()) {
    return 'resend';
  }
  return 'none';
}

authOtpRouter.get('/status', (_req, res) => {
  const otpProvider = detectOtpProvider();
  res.json({
    googleEnabled: true,
    passwordEnabled: true,
    otpEmailDeliveryConfigured: otpProvider !== 'none',
    otpProvider,
  });
});

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds between sends per email
const MAX_ATTEMPTS = 5;

const DEFAULT_RESEND_FROM = 'KALA Atelier <onboarding@resend.dev>';
const UNVERIFIABLE_SENDER_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
]);

function hashOtp(email: string, code: string, salt?: string): string {
  const s = salt ?? crypto.randomBytes(16).toString('hex');
  const digest = crypto
    .createHash('sha256')
    .update(`${email.toLowerCase()}:${code}:${s}`)
    .digest('hex');
  return `${s}:${digest}`;
}

function verifyOtpHash(email: string, code: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualHex = crypto
    .createHash('sha256')
    .update(`${email.toLowerCase()}:${code}:${salt}`)
    .digest('hex');
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractSenderDomain(fromAddress: string): string {
  const angleMatch = fromAddress.match(/<([^>]+)>/);
  const addr = (angleMatch ? angleMatch[1] : fromAddress).trim().toLowerCase();
  const atIdx = addr.lastIndexOf('@');
  return atIdx >= 0 ? addr.slice(atIdx + 1) : '';
}

function buildOtpEmailHtml(code: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #0a0a0a;">
      <p style="font-size: 22px; letter-spacing: 0.22em; margin: 0 0 24px;">KALA</p>
      <h1 style="font-size: 20px; font-weight: 500; margin: 0 0 12px;">Your one-time sign-in code</h1>
      <p style="font-size: 14px; color: #525252; margin: 0 0 20px;">Enter the 6-digit code below to sign in to your KALA account. It expires in 10 minutes.</p>
      <div style="font-size: 32px; font-weight: 600; letter-spacing: 0.24em; padding: 18px 24px; background: #f5f5f5; border: 1px solid #e5e5e5; text-align: center; font-family: monospace;">${code}</div>
      <p style="font-size: 12px; color: #737373; margin-top: 24px;">If you did not request this code, you can safely ignore this email.</p>
    </div>
  `;
}

function parseResendErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { message?: string };
    return parsed.message ?? raw;
  } catch {
    return raw;
  }
}

async function sendViaGmailSmtp(email: string, code: string): Promise<{ delivered: boolean; error?: string }> {
  const user = process.env['GMAIL_USER']?.trim() || '';
  const appPass = (process.env['GMAIL_APP_PASSWORD']?.trim() || '').replace(/\s+/g, '');

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass: appPass },
    });
    await transporter.sendMail({
      from: `KALA Atelier <${user}>`,
      to: email,
      subject: `Your KALA sign-in code: ${code}`,
      text: `Your KALA one-time sign-in code is ${code}. It expires in 10 minutes.`,
      html: buildOtpEmailHtml(code),
    });
    return { delivered: true };
  } catch (err) {
    console.error('Gmail SMTP error:', err);
    return {
      delivered: false,
      error:
        'Gmail SMTP rejected the login. Make sure 2-Step Verification is ON for your Gmail and GMAIL_APP_PASSWORD is a valid 16-character Google App Password (not your normal Gmail password).',
    };
  }
}

async function sendViaGenericSmtp(email: string, code: string): Promise<{ delivered: boolean; error?: string }> {
  const host = process.env['SMTP_HOST']?.trim() || '';
  const port = Number(process.env['SMTP_PORT']?.trim() || '587');
  const user = process.env['SMTP_USER']?.trim() || '';
  const pass = process.env['SMTP_PASS']?.trim() || '';
  const from = process.env['SMTP_FROM']?.trim() || `KALA Atelier <${user}>`;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from,
      to: email,
      subject: `Your KALA sign-in code: ${code}`,
      text: `Your KALA one-time sign-in code is ${code}. It expires in 10 minutes.`,
      html: buildOtpEmailHtml(code),
    });
    return { delivered: true };
  } catch (err) {
    console.error('SMTP send error:', err);
    return {
      delivered: false,
      error: 'Unable to send OTP via SMTP. Check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.',
    };
  }
}

async function postResendEmail(resendKey: string, from: string, to: string, code: string) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `Your KALA sign-in code: ${code}`,
      html: buildOtpEmailHtml(code),
    }),
  });
}

async function sendViaResend(email: string, code: string): Promise<{ delivered: boolean; error?: string }> {
  const resendKey = process.env['RESEND_API_KEY']?.trim() || '';
  const configuredFrom = process.env['EMAIL_FROM']?.trim() || '';
  const configuredDomain = configuredFrom ? extractSenderDomain(configuredFrom) : '';
  const useFallbackFrom = !configuredFrom || UNVERIFIABLE_SENDER_DOMAINS.has(configuredDomain);
  let fromAddress = useFallbackFrom ? DEFAULT_RESEND_FROM : configuredFrom;

  if (configuredFrom && UNVERIFIABLE_SENDER_DOMAINS.has(configuredDomain)) {
    console.warn(
      `EMAIL_FROM uses public domain "${configuredDomain}", which cannot be verified on Resend. Falling back to ${DEFAULT_RESEND_FROM}.`,
    );
  }

  try {
    let res = await postResendEmail(resendKey, fromAddress, email, code);

    if (!res.ok && fromAddress !== DEFAULT_RESEND_FROM && res.status === 403) {
      const firstBody = await res.text();
      const firstMsg = parseResendErrorMessage(firstBody);
      if (/domain is not verified/i.test(firstMsg)) {
        console.warn(`Resend sender "${fromAddress}" is not verified. Retrying with ${DEFAULT_RESEND_FROM}.`);
        fromAddress = DEFAULT_RESEND_FROM;
        res = await postResendEmail(resendKey, fromAddress, email, code);
      } else {
        console.error('Resend API error:', firstMsg);
        return {
          delivered: false,
          error: 'Email provider rejected the OTP message. Please check RESEND_API_KEY and EMAIL_FROM.',
        };
      }
    }

    if (!res.ok) {
      const raw = await res.text();
      const msg = parseResendErrorMessage(raw);
      console.error('Resend API error:', msg);
      if (/only send testing emails to your own email/i.test(msg)) {
        return {
          delivered: false,
          error:
            'Resend free testing mode can only email your own Resend account address. To send real OTPs to ANY email address for free (no domain needed), add GMAIL_USER and GMAIL_APP_PASSWORD in Settings > Secrets.',
        };
      }
      if (/domain is not verified/i.test(msg)) {
        return {
          delivered: false,
          error:
            'Your sender domain is not verified in Resend yet. Add GMAIL_USER and GMAIL_APP_PASSWORD for free delivery to any inbox, or verify a domain at resend.com/domains.',
        };
      }
      return {
        delivered: false,
        error: 'Email provider rejected the OTP message. Check RESEND_API_KEY and EMAIL_FROM.',
      };
    }

    return { delivered: true };
  } catch (err) {
    console.error('OTP email send failed:', err);
    return { delivered: false, error: 'Unable to reach email provider right now.' };
  }
}

async function sendOtpEmail(
  email: string,
  code: string,
): Promise<{ delivered: boolean; configured: boolean; provider: OtpProvider; error?: string }> {
  const provider = detectOtpProvider();
  if (provider === 'gmail') {
    const result = await sendViaGmailSmtp(email, code);
    return { ...result, configured: true, provider };
  }
  if (provider === 'smtp') {
    const result = await sendViaGenericSmtp(email, code);
    return { ...result, configured: true, provider };
  }
  if (provider === 'resend') {
    const result = await sendViaResend(email, code);
    return { ...result, configured: true, provider };
  }

  return {
    delivered: false,
    configured: false,
    provider: 'none',
    error:
      'Add GMAIL_USER and GMAIL_APP_PASSWORD in Settings > Secrets to send real 6-digit OTP emails to any inbox for free (no custom domain needed).',
  };
}

const requestSchema = z.object({
  email: z.string().trim().email().max(180),
});

authOtpRouter.post('/otp/request', async (req, res) => {
  try {
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();

    // Enforce cooldown per email
    const [recent] = await db
      .select()
      .from(emailOtps)
      .where(and(eq(emailOtps.email, email), isNull(emailOtps.consumedAt)))
      .orderBy(desc(emailOtps.createdAt))
      .limit(1);

    if (recent && Date.now() - new Date(recent.createdAt).getTime() < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - new Date(recent.createdAt).getTime())) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec} seconds before requesting another OTP.` });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(email, code);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await db.insert(emailOtps).values({
      email,
      codeHash,
      expiresAt,
      attempts: 0,
    });

    const delivery = await sendOtpEmail(email, code);
    if (!delivery.configured) {
      res.status(200).json({
        sent: false,
        deliveryConfigured: false,
        provider: delivery.provider,
        email,
        expiresInMinutes: 10,
        message: delivery.error,
      });
      return;
    }
    if (!delivery.delivered) {
      res.status(502).json({
        sent: false,
        deliveryConfigured: true,
        provider: delivery.provider,
        error: delivery.error ?? 'Failed to deliver OTP email.',
      });
      return;
    }

    res.status(200).json({
      sent: true,
      deliveryConfigured: true,
      provider: delivery.provider,
      email,
      expiresInMinutes: 10,
      message: `A 6-digit login code has been sent to ${email}.`,
    });
  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ error: 'Unable to generate login OTP.' });
  }
});

const verifySchema = z.object({
  email: z.string().trim().email().max(180),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit numeric code.'),
});

authOtpRouter.post('/otp/verify', async (req, res) => {
  try {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address and 6-digit numeric OTP.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const { code } = parsed.data;

    const [record] = await db
      .select()
      .from(emailOtps)
      .where(and(eq(emailOtps.email, email), isNull(emailOtps.consumedAt)))
      .orderBy(desc(emailOtps.createdAt))
      .limit(1);

    if (!record) {
      res.status(400).json({ error: 'No active OTP found for this email. Request a new code.' });
      return;
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await db.update(emailOtps).set({ consumedAt: new Date() }).where(eq(emailOtps.id, record.id));
      res.status(400).json({ error: 'This OTP has expired. Please request a new code.' });
      return;
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      await db.update(emailOtps).set({ consumedAt: new Date() }).where(eq(emailOtps.id, record.id));
      res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
      return;
    }

    const match = verifyOtpHash(email, code, record.codeHash);
    if (!match) {
      await db
        .update(emailOtps)
        .set({ attempts: record.attempts + 1 })
        .where(eq(emailOtps.id, record.id));
      const remaining = Math.max(0, MAX_ATTEMPTS - (record.attempts + 1));
      res.status(401).json({
        error: `Invalid code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
      return;
    }

    await db.update(emailOtps).set({ consumedAt: new Date() }).where(eq(emailOtps.id, record.id));

    // Attempt Firebase Admin custom token first; if IAM signing isn't available on this host,
    // seamlessly issue a server-verified HMAC-SHA256 Bearer session token instead.
    let fbUid: string | null = null;
    let fbDisplayName: string | undefined;
    let customToken: string | null = null;

    try {
      let fbUser;
      try {
        fbUser = await adminAuth.getUserByEmail(email);
        if (!fbUser.emailVerified) {
          fbUser = await adminAuth.updateUser(fbUser.uid, { emailVerified: true });
        }
      } catch (lookupErr) {
        const lookupCode = (lookupErr as { code?: string })?.code ?? '';
        if (lookupCode === 'auth/user-not-found') {
          fbUser = await adminAuth.createUser({
            email,
            emailVerified: true,
            displayName: email.split('@')[0],
          });
        } else {
          throw lookupErr;
        }
      }
      fbUid = fbUser.uid;
      fbDisplayName = fbUser.displayName;
      customToken = await adminAuth.createCustomToken(fbUser.uid);
    } catch (adminErr) {
      console.warn(
        'Firebase Admin custom token unavailable; falling back to server-verified OTP session token.',
        (adminErr as { code?: string; message?: string })?.code ?? (adminErr as Error)?.message ?? '',
      );
    }

    // Sync PostgreSQL user + profile record
    const desiredRole = email === INITIAL_ADMIN_EMAIL ? 'admin' : 'customer';
    const fallbackUid = `otp-${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;
    let [dbUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!dbUser) {
      const [created] = await db
        .insert(users)
        .values({
          uid: fbUid ?? fallbackUid,
          email,
          role: desiredRole,
          emailVerified: true,
        })
        .returning();
      dbUser = created;
      if (created) {
        await db
          .insert(profiles)
          .values({
            userId: created.id,
            fullName: fbDisplayName ?? email.split('@')[0],
          })
          .onConflictDoNothing();
      }
    } else {
      const nextUid = fbUid ?? dbUser.uid;
      const nextRole = email === INITIAL_ADMIN_EMAIL ? 'admin' : dbUser.role;
      if (!dbUser.emailVerified || dbUser.uid !== nextUid || dbUser.role !== nextRole) {
        const [updated] = await db
          .update(users)
          .set({
            uid: nextUid,
            role: nextRole,
            emailVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(users.id, dbUser.id))
          .returning();
        if (updated) dbUser = updated;
      }
    }

    if (customToken) {
      res.json({ verified: true, mode: 'firebase', customToken, email });
      return;
    }

    if (!dbUser) {
      res.status(500).json({ error: 'Unable to initialize user account after OTP verification.' });
      return;
    }

    const sessionToken = signOtpSessionToken(dbUser);
    res.json({
      verified: true,
      mode: 'session',
      sessionToken,
      email: dbUser.email,
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        role: dbUser.role,
        emailVerified: true,
      },
    });
  } catch (error) {
    console.error('OTP verify error:', error);
    res.status(500).json({ error: 'Unable to verify OTP right now.' });
  }
});
