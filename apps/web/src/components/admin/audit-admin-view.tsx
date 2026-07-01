'use client';

import { useEffect, useState } from 'react';
import { auditApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import type { AuditLogDto } from '@mobile-planet/types';

const label: Record<string, string> = {
  'order.refund': 'Refund issued',
  'role.change': 'Role changed',
  'buyback.price_rule.create': 'Price rule created',
  'buyback.price_rule.update': 'Price rule updated',
  'buyback.price_rule.delete': 'Price rule deleted',
};

export function AuditAdminView() {
  const [rows, setRows] = useState<AuditLogDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    auditApi
      .list(200)
      .then((r) => setRows(r.data))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  if (error) return <p className="py-12 text-center text-destructive">{error}</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Audit log</h1>
      <p className="text-sm text-muted-foreground">
        Append-only trail of sensitive actions: refunds, price-rule edits, and role changes.
      </p>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No audit entries yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm">
              <span className="text-xs text-muted-foreground">{new Date(r.at).toLocaleString()}</span>
              <Badge variant="primary">{label[r.action] ?? r.action}</Badge>
              <span className="font-medium">{r.actor}</span>
              {r.target && <span className="text-muted-foreground">→ {r.target}</span>}
              {r.meta && (
                <span className="font-mono text-xs text-muted-foreground">
                  {JSON.stringify(r.meta)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
