import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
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
    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing[0]) {
      const nextRole = isDefaultAdmin ? 'admin' : existing[0].role;
      if (
        existing[0].email !== email ||
        existing[0].emailVerified !== Boolean(decoded.email_verified) ||
        existing[0].role !== nextRole
      ) {
        const [updated] = await db
          .update(users)
          .set({
            email,
            role: nextRole,
            emailVerified: Boolean(decoded.email_verified),
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing[0].id))
          .returning();
        return updated;
      }
      return existing[0];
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
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.dbUser = await syncDbUser(decoded);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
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
        const decoded = await adminAuth.verifyIdToken(token);
        req.user = decoded;
        req.dbUser = await syncDbUser(decoded);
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
