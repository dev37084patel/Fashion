import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInWithOtpToken = (customToken: string) => signInWithCustomToken(auth, customToken);
export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const registerWithEmail = async (name: string, email: string, password: string) => {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
  }
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Email verification trigger is best-effort during sign-up
  }
  return credential;
};
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const sendVerificationEmail = async () => {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
};
// In-memory Bearer token for server-verified Email OTP sessions (never persisted to localStorage/sessionStorage).
let otpSessionToken: string | null = null;
const otpSessionListeners = new Set<(token: string | null) => void>();

export function setOtpSessionToken(token: string | null): void {
  otpSessionToken = token;
  for (const listener of otpSessionListeners) {
    listener(token);
  }
}

export function getOtpSessionToken(): string | null {
  return otpSessionToken;
}

export function subscribeOtpSession(listener: (token: string | null) => void): () => void {
  otpSessionListeners.add(listener);
  return () => {
    otpSessionListeners.delete(listener);
  };
}

export function hasActiveSession(): boolean {
  return Boolean(auth.currentUser || otpSessionToken);
}

export const logOut = async () => {
  setOtpSessionToken(null);
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export const reloadCurrentUser = async (): Promise<boolean> => {
  if (!auth.currentUser) return Boolean(otpSessionToken);
  await auth.currentUser.reload();
  return Boolean(auth.currentUser.emailVerified);
};

export function getAuthErrorMessage(err: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials or reset your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password with at least 6 characters.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled before finishing.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Google sign-in requires adding "${host}" to Firebase Console > Authentication > Settings > Authorized domains.`;
    }
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console > Authentication > Sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact store support.';
    case 'auth/network-request-failed':
      return 'Network connection failed. Check your internet and try again.';
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  } else if (otpSessionToken) {
    headers.set('Authorization', `Bearer ${otpSessionToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
