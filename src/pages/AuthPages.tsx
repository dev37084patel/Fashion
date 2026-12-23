import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  registerWithEmail,
  resetPassword,
  sendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { useStore } from '../context/StoreContext.tsx';
import { MEDIA } from '../db/catalog-data.ts';
import { ProductVisual } from '../components/ProductCard.tsx';

function AuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[78vh] grid grid-cols-1 lg:grid-cols-2">
      <div className="hidden lg:block relative bg-neutral-100 overflow-hidden">
        <ProductVisual
          src={MEDIA.hero}
          alt="KALA Monochrome Fashion House"
          focalPosition="50% 30%"
          className="h-full"
        />
        <div className="absolute inset-0 bg-black/25" aria-hidden="true" />
      </div>
      <div className="flex items-center justify-center px-6 py-16 md:px-14">
        <div className="w-full max-w-md">
          <p className="font-display text-2xl tracking-[0.22em] text-neutral-950 mb-8">KALA</p>
          <h1 className="font-display text-4xl font-normal text-neutral-950">{title}</h1>
          <p className="mt-2 text-sm text-neutral-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.1c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const { showToast } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmail(email.trim(), password);
      showToast('Welcome back to KALA.', 'success');
      navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google.', 'success');
      navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Sign In" subtitle="Access your wardrobe, saved bags, orders, and styling profile.">
      {error && <p className="mb-4 p-3 bg-neutral-100 border border-neutral-900 text-xs text-neutral-950">{error}</p>}

      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading}
        className="w-full py-3.5 px-4 border border-neutral-950 bg-white text-neutral-950 text-xs font-semibold tracking-wide hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-3"
      >
        <GoogleIcon />
        Continue with Google
      </button>
      <p className="mt-2 text-[11px] text-neutral-500 text-center">
        Secured via Google Firebase Authentication
      </p>

      <div className="my-6 flex items-center gap-4 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" />
        OR
        <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-neutral-600 hover:text-neutral-950 underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Signing in...' : 'Sign In with Email'}
        </button>
      </form>

      <p className="mt-8 text-xs text-neutral-600 text-center">
        New to KALA?{' '}
        <Link to="/register" className="font-medium text-neutral-950 underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Account connected with Google.', 'success');
      navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await registerWithEmail(name, email.trim(), password);
      showToast('Account created. Check your inbox for verification.', 'success');
      navigate('/verify-email');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Create Account" subtitle="Join KALA for persistent carts, AI styling memory, and express checkout.">
      {error && <p className="mb-4 p-3 bg-neutral-100 border border-neutral-900 text-xs text-neutral-950">{error}</p>}

      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading}
        className="w-full py-3.5 px-4 border border-neutral-950 bg-white text-neutral-950 text-xs font-semibold tracking-wide hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-3"
      >
        <GoogleIcon />
        Sign up with Google
      </button>
      <p className="mt-2 text-[11px] text-neutral-500 text-center">
        Instant one-click sign-up via Google Firebase Authentication
      </p>

      <div className="my-6 flex items-center gap-4 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" />
        OR
        <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Full Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Password (min 6 characters)</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Confirm Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Creating account...' : 'Create Account with Email'}
        </button>
      </form>

      <p className="mt-8 text-xs text-neutral-600 text-center">
        Already registered?{' '}
        <Link to="/login" className="font-medium text-neutral-950 underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Reset Password" subtitle="We will email a secure password reset link via Firebase Authentication.">
      {sent ? (
        <div className="space-y-5">
          <p className="p-4 border border-neutral-900 bg-neutral-50 text-sm">
            If an account exists for <strong>{email}</strong>, a password reset link has been dispatched.
          </p>
          <Link to="/login" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="p-3 bg-neutral-100 border border-neutral-900 text-xs">{error}</p>}
          <div>
            <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide cursor-pointer"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
          <Link to="/login" className="block text-center text-xs text-neutral-600 hover:text-neutral-950 pt-2">
            Return to Sign In
          </Link>
        </form>
      )}
    </AuthFrame>
  );
}

export function VerifyEmailPage() {
  const { firebaseUser, showToast } = useStore();
  const [sending, setSending] = useState(false);

  const handleResend = async () => {
    setSending(true);
    try {
      await sendVerificationEmail();
      showToast('Verification email sent.', 'success');
    } catch {
      showToast('Sign in first to resend verification.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthFrame
      title="Email Verification"
      subtitle="Verify your email address to unlock full order notifications and account security."
    >
      <div className="space-y-5 text-sm text-neutral-700">
        {firebaseUser?.emailVerified ? (
          <div className="p-4 border border-neutral-900 bg-neutral-50">
            Your email <strong>{firebaseUser.email}</strong> is verified.
          </div>
        ) : (
          <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-2">
            <p>
              {firebaseUser?.email
                ? `We have sent a verification link to ${firebaseUser.email}.`
                : 'Sign in with your account to trigger email verification.'}
            </p>
            <p className="text-xs text-neutral-500">
              After clicking the link in your inbox, refresh this page to continue.
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {firebaseUser && !firebaseUser.emailVerified && (
            <button
              type="button"
              onClick={handleResend}
              disabled={sending}
              className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
            >
              {sending ? 'Sending...' : 'Resend Verification Email'}
            </button>
          )}
          <Link to="/profile" className="px-5 py-2.5 border border-neutral-950 text-xs font-medium">
            Go to Account
          </Link>
        </div>
      </div>
    </AuthFrame>
  );
}
