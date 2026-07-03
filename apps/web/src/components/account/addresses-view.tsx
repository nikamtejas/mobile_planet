'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { addressApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AddressDto, AddressInput } from '@mobile-planet/types';

const inputCls =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const emptyForm = (phone: string): AddressInput => ({
  name: '',
  phone,
  line1: '',
  city: '',
  state: 'Maharashtra',
  pincode: '',
});

function AddressForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: AddressInput;
  busy: boolean;
  onSave: (body: AddressInput) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<AddressInput>(initial);
  const set = (k: keyof AddressInput, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...f, name: f.name.trim(), line1: f.line1.trim(), city: f.city.trim() });
  };

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
      <input className={inputCls} placeholder="Full name" value={f.name} onChange={(e) => set('name', e.target.value)} required />
      <input className={inputCls} placeholder="Phone" value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} required />
      <input className={cn(inputCls, 'sm:col-span-2')} placeholder="Address line 1" value={f.line1} onChange={(e) => set('line1', e.target.value)} required />
      <input className={cn(inputCls, 'sm:col-span-2')} placeholder="Address line 2 (optional)" value={f.line2 ?? ''} onChange={(e) => set('line2', e.target.value)} />
      <input className={inputCls} placeholder="City" value={f.city} onChange={(e) => set('city', e.target.value)} required />
      <input className={inputCls} placeholder="State" value={f.state} onChange={(e) => set('state', e.target.value)} required />
      <input className={inputCls} placeholder="Pincode" value={f.pincode} onChange={(e) => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} required />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function AddressesView() {
  const { user, hydrated, isAuthed } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<AddressDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account/addresses');
  }, [hydrated, isAuthed, router]);

  const load = useCallback(() => {
    setLoading(true);
    addressApi
      .list()
      .then((r) => setItems(r.data))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (isAuthed) load();
  }, [isAuthed, load]);

  const save = async (body: AddressInput, id?: string) => {
    setBusy(true);
    setError(null);
    try {
      if (id) await addressApi.update(id, body);
      else await addressApi.create({ ...body, isDefault: items.length === 0 });
      setEditing(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save address');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this address?')) return;
    setError(null);
    try {
      await addressApi.remove(id);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete address');
    }
  };

  const makeDefault = async (id: string) => {
    try {
      await addressApi.update(id, { isDefault: true });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update address');
    }
  };

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  const phone = user?.mobile?.replace('+91', '') ?? '';

  return (
    <main id="main" className="container mx-auto max-w-2xl px-4 py-8">
      <Link href="/account" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Account
      </Link>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Saved addresses</h1>
        {editing !== 'new' && (
          <Button type="button" size="sm" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> Add address
          </Button>
        )}
      </div>

      {editing === 'new' && (
        <div className="mb-4">
          <AddressForm initial={emptyForm(phone)} busy={busy} onSave={(b) => save(b)} onCancel={() => setEditing(null)} />
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-muted-foreground">Loading…</p>
      ) : items.length === 0 && editing !== 'new' ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <MapPin className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="mt-2 text-sm text-muted-foreground">No saved addresses yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((a) =>
            editing === a.id ? (
              <li key={a.id}>
                <AddressForm
                  initial={{ name: a.name, phone: a.phone, line1: a.line1, city: a.city, state: a.state, pincode: a.pincode, ...(a.line2 ? { line2: a.line2 } : {}) }}
                  busy={busy}
                  onSave={(b) => save(b, a.id)}
                  onCancel={() => setEditing(null)}
                />
              </li>
            ) : (
              <li key={a.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">
                      {a.name} · {a.phone}
                      {a.isDefault && (
                        <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">Default</span>
                      )}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  {!a.isDefault && (
                    <button type="button" onClick={() => makeDefault(a.id)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                      <Star className="h-4 w-4" /> Set default
                    </button>
                  )}
                  <button type="button" onClick={() => setEditing(a.id)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button type="button" onClick={() => remove(a.id)} className="inline-flex items-center gap-1 text-destructive hover:underline">
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
    </main>
  );
}
