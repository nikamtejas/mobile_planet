'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Headset, Send } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { supportApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SupportThreadDto } from '@mobile-planet/types';

export function SupportView() {
  const { hydrated, isAuthed } = useAuth();
  const router = useRouter();
  const [thread, setThread] = useState<SupportThreadDto | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account/support');
  }, [hydrated, isAuthed, router]);

  const load = useCallback(() => {
    void supportApi
      .thread()
      .then((r) => setThread(r.data))
      .catch(() => {});
  }, []);

  // Poll for staff replies while the page is open.
  useEffect(() => {
    if (!isAuthed) return;
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [isAuthed, load]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [count]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setText('');
    try {
      const r = await supportApi.send(body);
      setThread(r.data);
    } catch {
      setText(body); // restore on failure
    } finally {
      setBusy(false);
    }
  };

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  const messages = thread?.messages ?? [];

  return (
    <main id="main" className="container mx-auto max-w-2xl px-4 py-8">
      <Link href="/account" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Account
      </Link>
      <h1 className="text-2xl font-extrabold">Support</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Chat with our support team — we usually reply within a few hours.
      </p>

      <div className="flex h-[60vh] flex-col rounded-xl border border-border bg-card">
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <Headset className="h-8 w-8" aria-hidden />
              <p className="text-sm">Send us a message and we&apos;ll get back to you.</p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender === 'user';
              return (
                <div key={m.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                  {!mine && <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">Support</span>}
                  <div className={cn('max-w-[80%] rounded-2xl px-3 py-2 text-sm', mine ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <div className="mt-1 text-[10px] opacity-70">{new Date(m.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-border p-3">
          <input
            className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="Type your message…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Message"
          />
          <Button type="submit" size="sm" disabled={busy || !text.trim()}>
            <Send className="h-4 w-4" aria-hidden /> Send
          </Button>
        </form>
      </div>
    </main>
  );
}
