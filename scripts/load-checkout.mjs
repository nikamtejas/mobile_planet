#!/usr/bin/env node
/**
 * Basic load test of the checkout path (browse → product → cart → serviceability).
 * Dependency-free. Safe to run against staging: it uses guest carts and never
 * places orders (so no stock/coupon side effects).
 *
 *   BASE=http://localhost:4000 CONCURRENCY=20 ITERATIONS=10 node scripts/load-checkout.mjs
 */
const BASE = process.env.BASE ?? 'http://localhost:4000';
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 20);
const ITERATIONS = Number(process.env.ITERATIONS ?? 10);

const timings = []; // per-request ms
let failures = 0;

async function timed(name, fn) {
  const t0 = performance.now();
  try {
    const res = await fn();
    if (!res.ok && res.status !== 429) failures++;
    return res;
  } catch {
    failures++;
    return null;
  } finally {
    timings.push({ name, ms: performance.now() - t0 });
  }
}

async function journey() {
  // 1) PLP: browse the list
  const list = await timed('GET /api/products', () => fetch(`${BASE}/api/products?limit=12`));
  const body = list && list.ok ? await list.json() : { data: [] };
  const first = body.data?.[0];
  if (!first) return;

  // 2) PDP: product detail
  const detail = await timed('GET /api/products/:slug', () => fetch(`${BASE}/api/products/${first.slug}`));
  const d = detail && detail.ok ? await detail.json() : null;
  const sku = d?.data?.variants?.[0]?.sku;
  if (!sku) return;

  // 3) guest cart: add + read (checkout precursor)
  const add = await timed('POST /api/cart/items', () =>
    fetch(`${BASE}/api/cart/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sku, qty: 1 }),
    }),
  );
  const cartId = add?.headers?.get('x-cart-id');
  await timed('GET /api/cart', () =>
    fetch(`${BASE}/api/cart`, { headers: cartId ? { 'x-cart-id': cartId } : {} }),
  );

  // 4) serviceability check (checkout page does this)
  await timed('GET /api/serviceability', () => fetch(`${BASE}/api/serviceability/411001`));
}

function pct(sorted, p) {
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
}

const t0 = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
  await Promise.all(Array.from({ length: CONCURRENCY }, () => journey()));
}
const wall = (performance.now() - t0) / 1000;

const byName = {};
for (const t of timings) (byName[t.name] ??= []).push(t.ms);

console.log(`\nLoad test: ${CONCURRENCY} concurrent × ${ITERATIONS} iterations against ${BASE}`);
console.log(`Total requests: ${timings.length} in ${wall.toFixed(1)}s (${Math.round(timings.length / wall)} req/s) · failures: ${failures}\n`);
console.log('endpoint                        p50     p95     p99     max');
for (const [name, arr] of Object.entries(byName)) {
  const s = arr.slice().sort((a, b) => a - b);
  console.log(
    `${name.padEnd(28)} ${String(pct(s, 50)).padStart(5)}ms ${String(pct(s, 95)).padStart(5)}ms ${String(pct(s, 99)).padStart(5)}ms ${String(Math.round(s[s.length - 1])).padStart(5)}ms`,
  );
}
process.exit(failures > timings.length * 0.05 ? 1 : 0);
