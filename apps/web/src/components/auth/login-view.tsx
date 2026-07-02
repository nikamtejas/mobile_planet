'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Mode = 'login' | 'register' | 'otp' | 'verify';

const inputCls =
  'h-11 w-full rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function LoginView() {
  const {
    requestOtp,
    login,
    register,
    loginWithPassword,
    verifyMobile,
    verifyEmail,
    sendMobileCode,
    sendEmailCode,
    isAuthed,
    hydrated,
  } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  // Never send an authed user back to /login (that would loop); fall back to /account.
  const rawNext = params.get('next') || '/account';
  const next = rawNext.startsWith('/login') ? '/account' : rawNext;

  const [mode, setMode] = useState<Mode>('login');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Password login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // OTP login
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'mobile' | 'otp'>('mobile');
  const [devCode, setDevCode] = useState<string | null>(null);

  // Post-register verification: mobile first, then email.
  const [verifyStage, setVerifyStage] = useState<'mobile' | 'email'>('mobile');
  const [verifyCode, setVerifyCode] = useState('');
  const [regDevMobileCode, setRegDevMobileCode] = useState<string | null>(null);
  const [regDevEmailCode, setRegDevEmailCode] = useState<string | null>(null);

  // Redirect an already-authed visitor away from /login — but NOT during sign-up,
  // where we stay to show the verify step.
  useEffect(() => {
    if (hydrated && isAuthed && mode !== 'register' && mode !== 'verify') router.replace(next);
  }, [hydrated, isAuthed, next, router, mode]);

  const guard = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const doLogin = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      await loginWithPassword(identifier, password);
      router.replace(next);
    });
  };

  const doRegister = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      const codes = await register({ name, email, mobile: regMobile, password: regPassword });
      setRegDevMobileCode(codes.devMobileCode ?? null);
      setRegDevEmailCode(codes.devEmailCode ?? null);
      setVerifyCode('');
      setVerifyStage('mobile');
      setMode('verify'); // verify mobile, then email
    });
  };

  const doVerifyMobile = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      await verifyMobile(verifyCode);
      setVerifyCode('');
      setVerifyStage('email'); // next: email
    });
  };

  const doVerifyEmail = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      await verifyEmail(verifyCode);
      router.replace(next);
    });
  };

  const resendCode = () =>
    guard(async () => {
      if (verifyStage === 'mobile') {
        const r = await sendMobileCode();
        setRegDevMobileCode(r.devCode ?? null);
      } else {
        const r = await sendEmailCode();
        setRegDevEmailCode(r.devCode ?? null);
      }
    });

  const doRequestOtp = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      const r = await requestOtp(mobile);
      setDevCode(r.devCode ?? null);
      setStage('otp');
    });
  };

  const doVerifyOtp = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => {
      await login(mobile, code);
      router.replace(next);
    });
  };

  return (
    <main id="main" className="container mx-auto max-w-md px-4 py-16">
      {/* Primary tabs: password login vs sign up (hidden during verification) */}
      {mode !== 'verify' && (
        <div className="mb-6 flex rounded-lg border border-border p-1">
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={cn(
                'flex-1 cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors',
                mode === m ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {m === 'login' ? 'Log in' : 'Sign up'}
            </button>
          ))}
        </div>
      )}

      {mode === 'login' && (
        <>
          <h1 className="mb-2 text-2xl font-extrabold">Welcome back</h1>
          <p className="mb-6 text-sm text-muted-foreground">Log in with your email or mobile.</p>
          <form onSubmit={doLogin} className="space-y-4">
            <input
              className={inputCls}
              placeholder="Email or mobile number"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              aria-label="Email or mobile"
            />
            <input
              className={inputCls}
              type="password"
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="Password"
            />
            <Button type="submit" className="w-full" disabled={busy || !identifier || !password}>
              {busy ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
        </>
      )}

      {mode === 'register' && (
        <>
          <h1 className="mb-2 text-2xl font-extrabold">Create your account</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            We&apos;ll text a one-time code to your mobile to verify it.
          </p>
          <form onSubmit={doRegister} className="space-y-4">
            <input
              className={inputCls}
              placeholder="Full name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Full name"
            />
            <input
              className={inputCls}
              type="email"
              placeholder="Email address"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label="Email"
            />
            <input
              className={inputCls}
              inputMode="numeric"
              placeholder="10-digit mobile number"
              autoComplete="tel"
              value={regMobile}
              onChange={(e) => setRegMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              aria-label="Mobile number"
            />
            <input
              className={inputCls}
              type="password"
              placeholder="Password (min 8 chars, a letter and a number)"
              autoComplete="new-password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              aria-label="Password"
            />
            <Button
              type="submit"
              className="w-full"
              disabled={busy || !name || !email || regMobile.length < 10 || regPassword.length < 8}
            >
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
          </form>
        </>
      )}

      {mode === 'verify' && (
        <>
          {/* Progress: mobile → email */}
          <div className="mb-4 flex items-center gap-2 text-xs font-medium">
            <span
              className={cn(
                'rounded-full px-2 py-0.5',
                verifyStage === 'mobile' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              1 · Mobile
            </span>
            <span className="text-muted-foreground" aria-hidden>
              →
            </span>
            <span
              className={cn(
                'rounded-full px-2 py-0.5',
                verifyStage === 'email' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              2 · Email
            </span>
          </div>

          {verifyStage === 'mobile' ? (
            <>
              <h1 className="mb-2 text-2xl font-extrabold">Verify your mobile</h1>
              <p className="mb-6 text-sm text-muted-foreground">
                Enter the code we sent to <span className="font-medium">+91 {regMobile}</span>.
              </p>
              <form onSubmit={doVerifyMobile} className="space-y-4">
                <input
                  className={inputCls}
                  inputMode="numeric"
                  placeholder="Enter mobile OTP"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  aria-label="Mobile OTP"
                  autoFocus
                />
                {regDevMobileCode && (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                    Dev OTP: <span className="font-mono font-semibold">{regDevMobileCode}</span>
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={busy || verifyCode.length < 4}>
                  {busy ? 'Verifying…' : 'Verify mobile'}
                </Button>
              </form>
            </>
          ) : (
            <>
              <h1 className="mb-2 text-2xl font-extrabold">Verify your email</h1>
              <p className="mb-6 text-sm text-muted-foreground">
                Enter the code we sent to <span className="font-medium">{email}</span>.
              </p>
              <form onSubmit={doVerifyEmail} className="space-y-4">
                <input
                  className={inputCls}
                  inputMode="numeric"
                  placeholder="Enter email OTP"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  aria-label="Email OTP"
                  autoFocus
                />
                {regDevEmailCode && (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                    Dev code: <span className="font-mono font-semibold">{regDevEmailCode}</span>
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={busy || verifyCode.length < 4}>
                  {busy ? 'Verifying…' : 'Verify email & finish'}
                </Button>
              </form>
            </>
          )}

          <div className="mt-3 flex justify-between text-sm">
            <button
              type="button"
              onClick={() => void resendCode()}
              disabled={busy}
              className="cursor-pointer font-medium text-accent hover:underline disabled:opacity-50"
            >
              Resend code
            </button>
            <button
              type="button"
              onClick={() => router.replace(next)}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              Skip for now
            </button>
          </div>
        </>
      )}

      {mode === 'otp' && (
        <>
          <h1 className="mb-2 text-2xl font-extrabold">Log in with OTP</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            We&apos;ll send a one-time password to your registered mobile.
          </p>
          {stage === 'mobile' ? (
            <form onSubmit={doRequestOtp} className="space-y-4">
              <input
                className={inputCls}
                inputMode="numeric"
                placeholder="10-digit mobile number"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                aria-label="Mobile number"
              />
              <Button type="submit" className="w-full" disabled={busy || mobile.length < 10}>
                {busy ? 'Sending…' : 'Send OTP'}
              </Button>
            </form>
          ) : (
            <form onSubmit={doVerifyOtp} className="space-y-4">
              <input
                className={inputCls}
                inputMode="numeric"
                placeholder="Enter OTP"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-label="OTP"
              />
              {devCode && (
                <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                  Dev OTP: <span className="font-mono font-semibold">{devCode}</span>
                </p>
              )}
              <Button type="submit" className="w-full" disabled={busy || code.length < 4}>
                {busy ? 'Verifying…' : 'Verify & continue'}
              </Button>
              <button
                type="button"
                className="w-full cursor-pointer text-sm text-muted-foreground hover:text-foreground"
                onClick={() => setStage('mobile')}
              >
                Change number
              </button>
            </form>
          )}
        </>
      )}

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {/* Secondary: switch between password and OTP login (hidden during verification). */}
      {mode !== 'verify' && (
        <div className="mt-6 text-center text-sm text-muted-foreground">
          {mode === 'otp' ? (
            <button
              type="button"
              className="cursor-pointer font-medium text-accent hover:underline"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              ← Back to password login
            </button>
          ) : (
            <button
              type="button"
              className="cursor-pointer font-medium text-accent hover:underline"
              onClick={() => {
                setMode('otp');
                setError(null);
              }}
            >
              Prefer a one-time password? Log in with OTP
            </button>
          )}
        </div>
      )}
    </main>
  );
}
