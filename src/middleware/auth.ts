import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyOtpSessionToken } from '../lib/otp-session.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    role: string;
    emailVerified: boolean;
  };
}

export const INITIAL_ADMIN_EMAIL = (
  process.env['ADMIN_EMAIL'] || 'devp37084@gmail.com'
).toLowerCase();

export async function syncDbUser(decoded: DecodedIdToken) {
  const email = (decoded.email ?? `${decoded.uid}@users.kala.local`).toLowerCase();
  const isDefaultAdmin = email === INITIAL_ADMIN_EMAIL;
  try {
    const byUid = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (byUid[0]) {
      const nextRole = isDefaultAdmin ? 'admin' : byUid[0].role;
      const nextVerified = Boolean(decoded.email_verified) || byUid[0].emailVerified;
      if (
        byUid[0].email !== email ||
        byUid[0].emailVerified !== nextVerified ||
        byUid[0].role !== nextRole
      ) {
        const [updated] = await db
          .update(users)
          .set({
            email,
            role: nextRole,
            emailVerified: nextVerified,
            updatedAt: new Date(),
          })
          .where(eq(users.id, byUid[0].id))
          .returning();
        return updated;
      }
      return byUid[0];
    }

    // Reconcile if the same email previously signed in via another provider (e.g. Email OTP vs Google)
    const byEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (byEmail[0]) {
      const nextRole = isDefaultAdmin ? 'admin' : byEmail[0].role;
      const nextVerified = Boolean(decoded.email_verified) || byEmail[0].emailVerified;
      const [reconciled] = await db
        .update(users)
        .set({
          uid: decoded.uid,
          role: nextRole,
          emailVerified: nextVerified,
          updatedAt: new Date(),
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return reconciled;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        role: isDefaultAdmin ? 'admin' : 'customer',
        emailVerified: Boolean(decoded.email_verified),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          role: isDefaultAdmin ? 'admin' : undefined,
          emailVerified: Boolean(decoded.email_verified),
          updatedAt: new Date(),
        },
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Authentication sync failed. Please try again later.', { cause: error });
  }
}

async function resolveBearerUser(token: string): Promise<{
  decoded: DecodedIdToken;
  dbUser: NonNullable<AuthRequest['dbUser']>;
} | null> {
  if (token.startsWith('otp.')) {
    const payload = verifyOtpSessionToken(token);
    if (!payload) return null;
    const [row] = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
    if (!row || row.email.toLowerCase() !== payload.email.toLowerCase()) return null;
    const nextRole = row.email.toLowerCase() === INITIAL_ADMIN_EMAIL ? 'admin' : row.role;
    const decoded = {
      uid: row.uid,
      email: row.email,
      email_verified: true,
      name: row.email.split('@')[0],
    } as unknown as DecodedIdToken;
    return {
      decoded,
      dbUser: {
        id: row.id,
        uid: row.uid,
        email: row.email,
        role: nextRole,
        emailVerified: true,
      },
    };
  }

  const decoded = await adminAuth.verifyIdToken(token);
  const dbUser = await syncDbUser(decoded);
  return { decoded, dbUser };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token.' });
    return;
  }
  try {
    const resolved = await resolveBearerUser(token);
    if (!resolved) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    req.user = resolved.decoded;
    req.dbUser = resolved.dbUser;
    next();
  } catch (error) {
    console.error('Error verifying session token:', error);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const resolved = await resolveBearerUser(token);
        if (resolved) {
          req.user = resolved.decoded;
          req.dbUser = resolved.dbUser;
        }
      } catch {
        // Ignore invalid optional tokens for public endpoints
      }
    }
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || req.dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    next();
  });
};
