'use client';

import { useCallback, useEffect, useState } from 'react';
import { usersAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AdminUserDto, Role } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const ASSIGNABLE: Role[] = ['catalog', 'ops', 'admin'];

function UserRow({ u, onChanged }: { u: AdminUserDto; onChanged: () => void }) {
  const [roles, setRoles] = useState<Role[]>(u.roles);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const toggle = (r: Role) =>
    setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  const save = async () => {
    setBusy(true);
    setSaved(false);
    try {
      const staffRoles = roles.filter((r) => r !== 'customer');
      const res = await usersAdminApi.setRoles(u.id, staffRoles.length ? staffRoles : ['customer']);
      setRoles(res.data.roles);
      setSaved(true);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm">
      <div className="min-w-40 flex-1">
        <p className="font-semibold">{u.name || u.mobile || u.email || u.id}</p>
        <p className="text-xs text-muted-foreground">{[u.mobile, u.email].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="flex items-center gap-3">
        {ASSIGNABLE.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-1">
            <input type="checkbox" checked={roles.includes(r)} onChange={() => toggle(r)} className="cursor-pointer" />
            {r}
          </label>
        ))}
      </div>
      <Button type="button" size="sm" variant="outline" onClick={save} disabled={busy}>Save</Button>
      {saved && <span className="text-xs text-primary">saved ✓</span>}
    </li>
  );
}

export function UsersAdminView() {
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');

  // Debounce the search box so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(
    () => usersAdminApi.list(debouncedQ || undefined).then((r) => setUsers(r.data)),
    [debouncedQ],
  );
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Users &amp; roles</h1>
      <p className="text-sm text-muted-foreground">
        Assign staff capabilities. Every account keeps the base <b>customer</b> role. Changes are recorded in the audit log.
      </p>
      <input
        className={cn(inputCls, 'w-64')}
        placeholder="Search by name / mobile / email…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {users.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No users found. Search to include customers.</p>
      ) : (
        <ul className="space-y-2">
          {users.map((u) => (
            <UserRow key={u.id} u={u} onChanged={load} />
          ))}
        </ul>
      )}
    </div>
  );
}
