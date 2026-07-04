'use client';

import { useEffect, useState } from 'react';
import { auditApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import type { AuditLogDto } from '@mobile-planet/types';

const label: Record<string, string> = {
  'order.refund': 'Refund issued',
  'order.refund_completed': 'Refund completed',
  'order.refund_synced': 'Refund status synced',
  'order.mark_paid': 'COD marked paid',
  'order.return_approve': 'Return approved',
  'order.return_reject': 'Return declined',
  'order.return_received': 'Return received',
  'order.return_pickup': 'Return pickup updated',
  'order.shipment': 'Delivery updated',
  'settings.update': 'Store settings changed',
  'role.change': 'Role changed',
  'staff.signup_via_key': 'Staff account created',
  'buyback.price_rule.create': 'Trade-in price rule created',
  'buyback.price_rule.update': 'Trade-in price rule updated',
  'buyback.price_rule.delete': 'Trade-in price rule deleted',
};

/** Nicer names for meta keys where the raw key reads like code. */
const KEY_LABELS: Record<string, string> = {
  paymentMethod: 'payment',
  basePrice: 'base price',
  returnWindowDays: 'return window (days)',
  agentName: 'agent',
  creditCouponCode: 'credit coupon',
};

/** Keys that are internal references — noise for a human reader. */
const HIDDEN_KEYS = new Set(['refundId']);

const MONEY_KEYS = new Set(['amount', 'basePrice']);

const looksLikeObjectId = (s: string): boolean => /^[0-9a-f]{24}$/i.test(s);

/** Render one meta entry as a plain phrase instead of JSON. */
function metaPhrase(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const name = KEY_LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').toLowerCase();
  if (MONEY_KEYS.has(key) && typeof value === 'number') return `${name} ${formatInr(value)}`;
  if (typeof value === 'boolean') return `${name}: ${value ? 'yes' : 'no'}`;
  if (Array.isArray(value)) return `${name}: ${value.join(', ')}`;
  if (typeof value === 'object') return null; // nested blobs stay out of the UI
  const text = String(value).replace(/_/g, ' ');
  return key === 'reason' || key === 'note' ? `${name}: “${text}”` : `${name}: ${text}`;
}

function describeMeta(meta: Record<string, unknown>): string {
  return Object.entries(meta)
    .filter(([k]) => !HIDDEN_KEYS.has(k))
    .map(([k, v]) => metaPhrase(k, v))
    .filter(Boolean)
    .join(' · ');
}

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
          {rows.map((r) => {
            const details = r.meta ? describeMeta(r.meta) : '';
            return (
              <li key={r.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.at).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                  <Badge variant="primary">{label[r.action] ?? r.action.replace(/[._]/g, ' ')}</Badge>
                  <span className="font-medium">{r.actor}</span>
                  {r.target && !looksLikeObjectId(r.target) && (
                    <span className="text-muted-foreground">
                      on <span className="font-medium text-foreground">{r.target}</span>
                    </span>
                  )}
                </div>
                {details && <p className="mt-1 text-xs text-muted-foreground">{details}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
