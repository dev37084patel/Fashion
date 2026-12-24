import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  getAuthErrorMessage,
  registerWithEmail,
  reloadCurrentUser,
  resetPassword,
  sendVerificationEmail,
  setOtpSessionToken,
  signInWithEmail,
  signInWithGoogle,
  signInWithOtpToken,
} from '../lib/firebase.ts';
import { useStore } from '../context/StoreContext.tsx';
import { MEDIA } from '../db/catalog-data.ts';
import { ProductVisual } from '../components/ProductCard.tsx';

function getSafeNextPath(raw: string | null): string {
  if (!raw) return '/profile';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/profile';
  }
  return trimmed;
}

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

function AlreadySignedInPanel({ nextPath }: { nextPath: string }) {
  const { account, signOutUser } = useStore();
  if (!account) return null;

  return (
    <AuthFrame
      title="Already Signed In"
      subtitle="Your KALA session is active and synced across the store."
    >
      <div className="space-y-5">
        <div className="p-5 border border-neutral-200 bg-neutral-50 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-neutral-950">
            {account.role === 'admin' ? (
              <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.7} />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.7} />
            )}
            <span>{account.role === 'admin' ? 'Administrator Account' : 'Authenticated Member'}</span>
          </div>
          <p className="text-sm text-neutral-800 break-all">{account.email}</p>
        </div>
        <div className="flex flex-col gap-3">
          <Link
            to={nextPath}
            className="w-full py-3 text-center bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors"
          >
            Continue to {nextPath === '/profile' ? 'My Account' : 'Requested Page'}
          </Link>
          {account.role === 'admin' && (
            <Link
              to="/admin"
              className="w-full py-3 text-center border border-neutral-950 text-neutral-950 text-xs font-medium hover:bg-neutral-50 transition-colors"
            >
              Open Admin Studio
            </Link>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className="w-full py-2.5 text-center text-xs text-neutral-600 underline underline-offset-4 hover:text-neutral-950 cursor-pointer"
          >
            Sign out and switch account
          </button>
        </div>
      </div>
    </AuthFrame>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get('next'));
  const { account, showToast } = useStore();

  const [authTab, setAuthTab] = useState<'password' | 'otp'>('otp');
  const [otpDeliveryConfigured, setOtpDeliveryConfigured] = useState<boolean | null>(null);
  const [otpProvider, setOtpProvider] = useState<'gmail' | 'smtp' | 'resend' | 'none' | null>(null);

  // Shared / Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email OTP state
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [otpMessage, setOtpMessage] = useState('');

  // Inline Forgot Password panel state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { otpEmailDeliveryConfigured?: boolean; otpProvider?: 'gmail' | 'smtp' | 'resend' | 'none' } | null) => {
        if (!active || !d) return;
        const configured = Boolean(d.otpEmailDeliveryConfigured);
        setOtpDeliveryConfigured(configured);
        setOtpProvider(d.otpProvider ?? (configured ? 'resend' : 'none'));
      })
      .catch(() => {
        if (active) {
          setOtpDeliveryConfigured(false);
          setOtpProvider('none');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (account) {
    return <AlreadySignedInPanel nextPath={nextPath} />;
  }

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOtpMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not request login code.');
      setOtpDeliveryConfigured(data.deliveryConfigured !== false);
      setOtpMessage(data.message ?? 'If configured, a 6-digit login code has been sent to your email.');
      setOtpStep('code');
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Unable to send OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Invalid or expired OTP code.');
      if (data.customToken) {
        await signInWithOtpToken(data.customToken);
      } else if (data.sessionToken) {
        setOtpSessionToken(data.sessionToken);
      } else {
        throw new Error('Could not establish login session. Please try again.');
      }
      showToast('Signed in securely with Email OTP.', 'success');
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(getAuthErrorMessage(err, 'OTP verification failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmail(email.trim(), password);
      showToast('Welcome back to KALA.', 'success');
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Unable to sign in.'));
    } finally {
      setLoading(false);
    }
  };

  const handleInlineForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await resetPassword((forgotEmail || email).trim());
      setForgotSent(true);
      showToast('Password reset link dispatched.', 'success');
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Unable to send password reset email.'));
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
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Google sign-in was cancelled or failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Sign In" subtitle="Access your wardrobe with Google, Password, or Email OTP.">
      {error && (
        <p role="alert" className="mb-4 p-3 bg-neutral-100 border border-neutral-900 text-xs text-neutral-950 leading-relaxed">
          {error}
        </p>
      )}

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

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 border border-neutral-300 mb-5">
        <button
          type="button"
          onClick={() => {
            setAuthTab('otp');
            setForgotOpen(false);
            setError('');
          }}
          className={`py-2.5 text-xs font-medium transition-colors cursor-pointer ${
            authTab === 'otp' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-700 hover:text-neutral-950'
          }`}
        >
          Email OTP Login
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthTab('password');
            setError('');
          }}
          className={`py-2.5 text-xs font-medium transition-colors cursor-pointer ${
            authTab === 'password' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-700 hover:text-neutral-950'
          }`}
        >
          Password Login
        </button>
      </div>

      {authTab === 'otp' ? (
        otpStep === 'email' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            {otpDeliveryConfigured === false && (
              <div className="p-3 border border-neutral-300 bg-neutral-50 text-[11px] text-neutral-700 leading-relaxed">
                To send real 6-digit OTPs to <strong>any email for free</strong>, add <span className="font-mono">GMAIL_USER</span> and <span className="font-mono">GMAIL_APP_PASSWORD</span> in <strong>Settings &gt; Secrets</strong>.
              </div>
            )}
            {otpProvider === 'resend' && (
              <div className="p-3 border border-neutral-300 bg-neutral-50 text-[11px] text-neutral-700 leading-relaxed">
                Resend test mode only delivers to your own Resend account email. For free OTP delivery to any email (no domain needed), set <span className="font-mono">GMAIL_USER</span> &amp; <span className="font-mono">GMAIL_APP_PASSWORD</span>.
              </div>
            )}
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
              />
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              We will email a one-time 6-digit login code valid for 10 minutes.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Sending code...' : 'Send 6-Digit Email OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {otpMessage && (
              <div
                className={`p-3 border text-xs leading-relaxed ${
                  otpDeliveryConfigured ? 'border-neutral-300 bg-neutral-50 text-neutral-800' : 'border-neutral-900 bg-neutral-100 text-neutral-950'
                }`}
              >
                {otpMessage}
              </div>
            )}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs text-neutral-600">6-Digit OTP for {email}</label>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep('email');
                    setOtpCode('');
                    setOtpMessage('');
                    setError('');
                  }}
                  className="text-[11px] text-neutral-600 underline underline-offset-4 cursor-pointer"
                >
                  Change email
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-center tracking-[0.5em] font-mono text-lg outline-none focus:border-neutral-950"
              />
            </div>
            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
            </button>
            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={loading}
              className="w-full text-center text-xs text-neutral-600 underline underline-offset-4 hover:text-neutral-950 cursor-pointer"
            >
              Resend code
            </button>
          </form>
        )
      ) : (
        <div className="space-y-4">
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.6} /> : <Eye className="h-4 w-4" strokeWidth={1.6} />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setForgotOpen((v) => !v);
                  setForgotEmail(email);
                  setForgotSent(false);
                }}
                className="text-neutral-700 hover:text-neutral-950 underline underline-offset-4 cursor-pointer"
              >
                {forgotOpen ? 'Hide reset form' : 'Forgot password?'}
              </button>
              <Link to="/forgot-password" className="text-neutral-500 hover:text-neutral-950">
                Full reset page
              </Link>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In with Password'}
            </button>
          </form>

          {/* Inline Forgot Password Panel directly inside Login Page */}
          {forgotOpen && (
            <form onSubmit={handleInlineForgot} className="p-4 bg-neutral-50 border border-neutral-200 space-y-3">
              <p className="text-xs font-semibold text-neutral-950">Reset your password</p>
              {forgotSent ? (
                <p className="text-xs text-neutral-700 leading-relaxed">
                  If an account exists for <strong>{forgotEmail || email}</strong>, a password reset link has been sent to that email.
                </p>
              ) : (
                <>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Enter registered email"
                    className="w-full px-3 py-2 border border-neutral-300 bg-white text-xs outline-none focus:border-neutral-950"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 border border-neutral-950 bg-white text-neutral-950 text-xs font-medium hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Sending...' : 'Send Password Reset Link'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      )}

      <p className="mt-8 text-xs text-neutral-600 text-center">
        New to KALA?{' '}
        <Link
          to={nextPath !== '/profile' ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'}
          className="font-medium text-neutral-950 underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get('next'));
  const { account, showToast } = useStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (account) {
    return <AlreadySignedInPanel nextPath={nextPath} />;
  }

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Account connected with Google.', 'success');
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Google sign-in was cancelled or failed.'));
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
      navigate(nextPath !== '/profile' ? `/verify-email?next=${encodeURIComponent(nextPath)}` : '/verify-email', { replace: true });
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Unable to register.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Create Account" subtitle="Join KALA for persistent carts, AI styling memory, and express checkout.">
      {error && (
        <p role="alert" className="mb-4 p-3 bg-neutral-100 border border-neutral-900 text-xs text-neutral-950 leading-relaxed">
          {error}
        </p>
      )}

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
            autoComplete="name"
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
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Password (min 6 characters)</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-3.5 pr-10 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.6} /> : <Eye className="h-4 w-4" strokeWidth={1.6} />}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-xs text-neutral-600 mb-1.5">Confirm Password</label>
          <input
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            autoComplete="new-password"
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
        <Link
          to={nextPath !== '/profile' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
          className="font-medium text-neutral-950 underline underline-offset-4"
        >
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
      setError(getAuthErrorMessage(err, 'Unable to send reset email.'));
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
          {error && <p role="alert" className="p-3 bg-neutral-100 border border-neutral-900 text-xs">{error}</p>}
          <div>
            <label className="block text-xs text-neutral-600 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold tracking-wide cursor-pointer disabled:opacity-50"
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
  const [searchParams] = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get('next'));
  const { firebaseUser, refreshAccount, showToast } = useStore();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [verifiedNow, setVerifiedNow] = useState(false);

  const isVerified = verifiedNow || Boolean(firebaseUser?.emailVerified);

  const handleResend = async () => {
    setSending(true);
    try {
      await sendVerificationEmail();
      showToast('Verification email sent.', 'success');
    } catch (err) {
      showToast(getAuthErrorMessage(err, 'Sign in first to resend verification.'), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const ok = await reloadCurrentUser();
      setVerifiedNow(ok);
      await refreshAccount();
      showToast(
        ok ? 'Email verified successfully.' : 'Not verified yet. Click the link in your email first.',
        ok ? 'success' : 'neutral',
      );
    } catch {
      showToast('Could not check verification status.', 'error');
    } finally {
      setChecking(false);
    }
  };

  return (
    <AuthFrame
      title="Email Verification"
      subtitle="Verify your email address to unlock full order notifications and account security."
    >
      <div className="space-y-5 text-sm text-neutral-700">
        {isVerified ? (
          <div className="p-4 border border-neutral-900 bg-neutral-50 flex items-center gap-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-neutral-950" strokeWidth={1.8} />
            <span>
              Your email <strong>{firebaseUser?.email}</strong> is verified.
            </span>
          </div>
        ) : (
          <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-2">
            <p>
              {firebaseUser?.email
                ? `We have sent a verification link to ${firebaseUser.email}.`
                : 'Sign in with your account to trigger email verification.'}
            </p>
            <p className="text-xs text-neutral-500">
              After clicking the link in your inbox, tap &ldquo;I&apos;ve Verified&rdquo; below to update your account immediately.
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {firebaseUser && !isVerified && (
            <>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={checking}
                className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} strokeWidth={1.6} />
                {checking ? 'Checking...' : "I've Verified"}
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={sending}
                className="px-5 py-2.5 border border-neutral-300 text-xs font-medium hover:border-neutral-950 cursor-pointer disabled:opacity-50"
              >
                {sending ? 'Sending...' : 'Resend Link'}
              </button>
            </>
          )}
          <Link to={nextPath} className="px-5 py-2.5 border border-neutral-950 text-xs font-medium hover:bg-neutral-50">
            {nextPath === '/profile' ? 'Go to Account' : 'Continue'}
          </Link>
        </div>
      </div>
    </AuthFrame>
  );
}
