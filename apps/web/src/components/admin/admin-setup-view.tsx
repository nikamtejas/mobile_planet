'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { authApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { StaffRole, UserDto } from '@mobile-planet/types';

const inputCls =
  'h-11 w-full rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring';

const ROLES: { value: StaffRole; label: string; desc: string }[] = [
  { value: 'admin', label: 'Admin', desc: 'Full access: users, catalog, orders, everything' },
  { value: 'catalog', label: 'Catalog manager', desc: 'Products, reviews, coupons, CMS, stores' },
  { value: 'ops', label: 'Ops', desc: 'Orders, buyback, support' },
];

export function AdminSetupView() {
  const [secretKey, setSecretKey] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('admin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<UserDto | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    void authApi
      .staffSignup({ secretKey, name, email, mobile, password, role })
      .then((r) => setCreated(r.user))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed'))
      .finally(() => setBusy(false));
  };

  if (created) {
    return (
      <main id="main" className="container mx-auto max-w-md px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <h1 className="mt-3 text-2xl font-extrabold">Staff account ready</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium">{created.name || created.mobile}</span> now has the{' '}
          <span className="font-semibold text-primary">{created.roles.filter((r) => r !== 'customer').join(', ')}</span>{' '}
          role. They can log in with their mobile/email + password, or with a mobile OTP.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/login" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            Go to login
          </Link>
          <button
            type="button"
            onClick={() => {
              setCreated(null);
              setName('');
              setEmail('');
              setMobile('');
              setPassword('');
            }}
            className="cursor-pointer rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Create another
          </button>
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="container mx-auto max-w-md px-4 py-16">
      <div className="mb-2 flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-primary" aria-hidden />
        <h1 className="text-2xl font-extrabold">Create staff account</h1>
      </div>
      <p className="mb-6 text-sm text-muted-foreground">
        Restricted: you need the server&apos;s setup secret key to create an admin, catalog manager or
        ops account.
      </p>

      <form onSubmit={submit} className="space-y-4">
        <div className="relative">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            className={cn(inputCls, 'pl-9')}
            type="password"
            placeholder="Setup secret key"
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            aria-label="Setup secret key"
            autoComplete="off"
          />
        </div>

        <div className="space-y-2">
          {ROLES.map((r) => (
            <label
              key={r.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border p-3',
                role === r.value ? 'border-primary bg-primary/5' : 'border-border',
              )}
            >
              <input
                type="radio"
                name="role"
                className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                checked={role === r.value}
                onChange={() => setRole(r.value)}
              />
              <span className="text-sm">
                <span className="font-semibold">{r.label}</span>
                <br />
                <span className="text-muted-foreground">{r.desc}</span>
              </span>
            </label>
          ))}
        </div>

        <input className={inputCls} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Full name" />
        <input className={inputCls} type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
        <input
          className={inputCls}
          inputMode="numeric"
          placeholder="10-digit mobile number"
          value={mobile}
          onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
          aria-label="Mobile number"
        />
        <input
          className={inputCls}
          type="password"
          placeholder="Password (min 8 chars, a letter and a number)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-label="Password"
          autoComplete="new-password"
        />

        <Button
          type="submit"
          className="w-full"
          disabled={busy || !secretKey || !name || !email || mobile.length < 10 || password.length < 8}
        >
          {busy ? 'Creating…' : `Create ${ROLES.find((r) => r.value === role)?.label.toLowerCase()}`}
        </Button>
      </form>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        If the account already exists, the selected role is added to it (its password is unchanged).
      </p>
    </main>
  );
}
