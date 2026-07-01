'use client';

import { useState, type FormEvent } from 'react';
import { newsletterApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';

export function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await newsletterApi(email);
      setDone(true);
    } catch {
      setError('Could not subscribe — check the email and try again.');
    }
  };

  if (done) {
    return <p className="text-sm text-primary">Thanks! You&apos;re subscribed. 🎉</p>;
  }

  return (
    <form onSubmit={submit} className="flex max-w-sm gap-2">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@email.com"
        aria-label="Email for newsletter"
        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button type="submit" size="sm" variant="outline">
        Subscribe
      </Button>
      {error && <span className="sr-only">{error}</span>}
    </form>
  );
}
