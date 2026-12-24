import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { emailOtps, profiles, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { INITIAL_ADMIN_EMAIL } from '../middleware/auth.ts';

export const authOtpRouter = Router();

authOtpRouter.get('/status', (_req, res) => {
  res.json({
    googleEnabled: true,
    passwordEnabled: true,
    otpEmailDeliveryConfigured: Boolean(process.env['RESEND_API_KEY']?.trim()),
  });
});

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds between sends per email
const MAX_ATTEMPTS = 5;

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

async function sendOtpEmail(email: string, code: string): Promise<{ delivered: boolean; configured: boolean; error?: string }> {
  const resendKey = process.env['RESEND_API_KEY']?.trim() || '';
  const fromAddress = process.env['EMAIL_FROM']?.trim() || 'KALA Atelier <onboarding@resend.dev>';

  if (!resendKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[KALA OTP DEV LOG] Verification code for ${email}: ${code} (expires in 10 min)`);
    }
    return {
      delivered: false,
      configured: false,
      error: 'Email delivery is not configured yet. Add RESEND_API_KEY in Settings > Secrets to email OTP codes to customers.',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [email],
        subject: `Your KALA sign-in code: ${code}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #0a0a0a;">
            <p style="font-size: 22px; letter-spacing: 0.22em; margin: 0 0 24px;">KALA</p>
            <h1 style="font-size: 20px; font-weight: 500; margin: 0 0 12px;">Your one-time sign-in code</h1>
            <p style="font-size: 14px; color: #525252; margin: 0 0 20px;">Enter the 6-digit code below to sign in to your KALA account. It expires in 10 minutes.</p>
            <div style="font-size: 32px; font-weight: 600; letter-spacing: 0.24em; padding: 18px 24px; background: #f5f5f5; border: 1px solid #e5e5e5; text-align: center; font-family: monospace;">${code}</div>
            <p style="font-size: 12px; color: #737373; margin-top: 24px;">If you did not request this code, you can safely ignore this email.</p>
          </div>
        `,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error('Resend API error:', text);
      return { delivered: false, configured: true, error: 'Email provider rejected the OTP message. Check RESEND_API_KEY and EMAIL_FROM.' };
    }
    return { delivered: true, configured: true };
  } catch (err) {
    console.error('OTP email send failed:', err);
    return { delivered: false, configured: true, error: 'Unable to reach email provider right now.' };
  }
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
        error: delivery.error ?? 'Failed to deliver OTP email.',
      });
      return;
    }

    res.status(200).json({
      sent: true,
      deliveryConfigured: true,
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

    // Ensure Firebase Auth user exists and mint a real custom session token
    let fbUser;
    let customToken: string;
    try {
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

      customToken = await adminAuth.createCustomToken(fbUser.uid);
    } catch (adminErr) {
      console.error('Firebase Admin custom token error:', adminErr);
      res.status(503).json({
        error:
          'Email OTP session minting requires Firebase Admin IAM permissions on this server. Please sign in with Google or Password instead.',
      });
      return;
    }

    // Sync PostgreSQL user + profile record
    const desiredRole = email === INITIAL_ADMIN_EMAIL ? 'admin' : 'customer';
    const [existingUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!existingUser) {
      const [created] = await db
        .insert(users)
        .values({
          uid: fbUser.uid,
          email,
          role: desiredRole,
          emailVerified: true,
        })
        .returning();
      if (created) {
        await db
          .insert(profiles)
          .values({
            userId: created.id,
            fullName: fbUser.displayName ?? email.split('@')[0],
          })
          .onConflictDoNothing();
      }
    } else if (
      !existingUser.emailVerified ||
      existingUser.uid !== fbUser.uid ||
      (email === INITIAL_ADMIN_EMAIL && existingUser.role !== 'admin')
    ) {
      await db
        .update(users)
        .set({
          uid: fbUser.uid,
          role: email === INITIAL_ADMIN_EMAIL ? 'admin' : existingUser.role,
          emailVerified: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingUser.id));
    }

    res.json({ verified: true, customToken, email });
  } catch (error) {
    console.error('OTP verify error:', error);
    res.status(500).json({ error: 'Unable to verify OTP right now.' });
  }
});
