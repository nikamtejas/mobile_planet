'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { supportAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { SupportThreadDto, SupportThreadSummaryDto } from '@mobile-planet/types';

export function SupportAdminView() {
  const [threads, setThreads] = useState<SupportThreadSummaryDto[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [thread, setThread] = useState<SupportThreadDto | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(() => {
    void supportAdminApi
      .list()
      .then((r) => setThreads(r.data))
      .catch(() => {});
  }, []);
  const loadThread = useCallback((id: string) => {
    void supportAdminApi
      .get(id)
      .then((r) => setThread(r.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadList();
    const t = setInterval(loadList, 8000);
    return () => clearInterval(t);
  }, [loadList]);

  useEffect(() => {
    if (!selected) return;
    loadThread(selected);
    const t = setInterval(() => loadThread(selected), 5000);
    return () => clearInterval(t);
  }, [selected, loadThread]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [count]);

  const reply = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !selected) return;
    setBusy(true);
    setText('');
    try {
      const r = await supportAdminApi.reply(selected, body);
      setThread(r.data);
      loadList();
    } catch {
      setText(body);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    if (!thread || !selected) return;
    const r = await supportAdminApi.setStatus(selected, thread.status === 'open' ? 'closed' : 'open');
    setThread(r.data);
    loadList();
  };

  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">Support</h1>
      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <aside className="space-y-2">
          {threads.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No conversations yet.</p>
          ) : (
            threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected(t.id)}
                className={cn(
                  'w-full cursor-pointer rounded-lg border p-3 text-left transition-colors',
                  selected === t.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {t.customer.name || t.customer.mobile || t.customer.email || 'Customer'}
                  </span>
                  <Badge variant={t.status === 'open' ? 'success' : 'outline'}>{t.status}</Badge>
                </div>
                {t.lastMessage && (
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {t.lastMessage.sender === 'staff' ? 'You: ' : ''}
                    {t.lastMessage.body}
                  </p>
                )}
              </button>
            ))
          )}
        </aside>

        <div className="flex h-[65vh] flex-col rounded-xl border border-border bg-card">
          {!thread ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              Select a conversation
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-border p-3">
                <span className="text-sm font-semibold">Conversation</span>
                <Button type="button" size="sm" variant="outline" onClick={toggleStatus}>
                  {thread.status === 'open' ? 'Close' : 'Reopen'}
                </Button>
              </div>
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
                {thread.messages.map((m) => {
                  const staff = m.sender === 'staff';
                  return (
                    <div key={m.id} className={cn('flex flex-col', staff ? 'items-end' : 'items-start')}>
                      {!staff && (
                        <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">Customer</span>
                      )}
                      <div
                        className={cn(
                          'max-w-[80%] rounded-2xl px-3 py-2 text-sm',
                          staff ? 'bg-primary text-primary-foreground' : 'bg-muted',
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <div className="mt-1 text-[10px] opacity-70">
                          {new Date(m.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={reply} className="flex gap-2 border-t border-border p-3">
                <input
                  className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="Reply to the customer…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  aria-label="Reply"
                />
                <Button type="submit" size="sm" disabled={busy || !text.trim()}>
                  <Send className="h-4 w-4" aria-hidden /> Reply
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
