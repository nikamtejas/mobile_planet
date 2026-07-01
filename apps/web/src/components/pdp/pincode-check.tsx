'use client';

import { useState, type FormEvent } from 'react';
import { MapPin, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Result {
  ok: boolean;
  message: string;
}

/** Stubbed serviceability — deterministic from the pincode until we integrate a courier API. */
function checkServiceability(pincode: string): Result {
  if (!/^\d{6}$/.test(pincode)) {
    return { ok: false, message: 'Enter a valid 6-digit pincode.' };
  }
  const sum = pincode.split('').reduce((a, d) => a + Number(d), 0);
  const eta = 2 + (sum % 4); // 2–5 days
  const cod = sum % 3 !== 0;
  return {
    ok: true,
    message: `Delivery in ${eta}–${eta + 1} days${cod ? ' · Cash on Delivery available' : ' · Prepaid only'}`,
  };
}

export function PincodeCheck() {
  const [pincode, setPincode] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setResult(checkServiceability(pincode));
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="flex items-center gap-2 font-semibold">
        <MapPin className="h-4 w-4 text-primary" aria-hidden />
        Delivery
      </h3>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          placeholder="Enter pincode"
          aria-label="Delivery pincode"
          className="h-10 w-40 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" variant="outline" size="md">
          Check
        </Button>
      </form>
      {result && (
        <p
          className={cnResult(result.ok)}
          role="status"
        >
          {result.ok && <Truck className="h-4 w-4" aria-hidden />}
          {result.message}
        </p>
      )}
    </div>
  );
}

function cnResult(ok: boolean): string {
  return `mt-3 flex items-center gap-2 text-sm ${ok ? 'text-primary' : 'text-destructive'}`;
}
