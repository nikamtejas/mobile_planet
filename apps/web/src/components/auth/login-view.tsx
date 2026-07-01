'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { Button } from '@/components/ui/button';

export function LoginView() {
  const { requestOtp, login, isAuthed, hydrated } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/account/orders';

  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'mobile' | 'otp'>('mobile');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hydrated && isAuthed) router.replace(next);
  }, [hydrated, isAuthed, next, router]);

  const doRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await requestOtp(mobile);
      setDevCode(r.devCode ?? null);
      setStage('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP');
    } finally {
      setBusy(false);
    }
  };

  const doVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(mobile, code);
      router.replace(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'h-11 w-full rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <main id="main" className="container mx-auto max-w-md px-4 py-16">
      <h1 className="mb-2 text-2xl font-extrabold">Log in</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        We&apos;ll send a one-time password to your mobile.
      </p>

      {stage === 'mobile' ? (
        <form onSubmit={doRequest} className="space-y-4">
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
        <form onSubmit={doVerify} className="space-y-4">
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

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
    </main>
  );
}
