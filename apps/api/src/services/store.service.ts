import type {
  CloneStockResultDto,
  DropoffOptionsDto,
  NearbyStoreInfoDto,
  PickupOptionsDto,
  PickupStoreDto,
  SkuStoreStockDto,
  StoreInput,
  StoreLocationDto,
  StoreSearchOriginDto,
  StoreStockDto,
  WeeklyHours,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { escapeRegex } from '../utils/localize';
import { haversineKm, roundKm } from '../utils/geo';
import { openStatus, parseHoursString, storeSlots } from '../utils/store-hours';
import { resolveOrigin } from './geo.service';
import { StoreLocationModel, type StoreLocationDoc } from '../models/store-location.model';
import { StoreStockModel } from '../models/store-stock.model';

type Lean = StoreLocationDoc & { _id: unknown };

function toDto(s: Lean): StoreLocationDto {
  return {
    id: String(s._id),
    name: s.name,
    address: s.address,
    city: s.city,
    state: s.state,
    pincode: s.pincode,
    lat: s.lat,
    lng: s.lng,
    ...(s.phone ? { phone: s.phone } : {}),
    ...(s.hours ? { hours: s.hours } : {}),
    ...(s.openingHours?.length === 7 ? { openingHours: s.openingHours as WeeklyHours } : {}),
  };
}

export async function listStores(q?: string): Promise<StoreLocationDto[]> {
  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { city: rx }, { pincode: rx }, { address: rx }];
  }
  const stores = (await StoreLocationModel.find(filter).sort({ city: 1 }).lean()) as Lean[];
  return stores.map(toDto);
}

/* ----------------- Nearby-store search (pickup & drop-off) ----------------- */

/** Stores within this distance of the customer are suggested as "nearby". */
const NEARBY_RADIUS_KM = 25;

/** Legacy rank used only when no origin could be resolved at all:
 *  exact pincode → same region (3-digit prefix) → same circle → rest. */
function proximityRank(storePincode: string, pincode: string): number {
  if (storePincode === pincode) return 0;
  if (storePincode.slice(0, 3) === pincode.slice(0, 3)) return 1;
  if (storePincode.slice(0, 2) === pincode.slice(0, 2)) return 2;
  return 3;
}

/** Appointment windows for the next 5 days (starting tomorrow, so the store can
 *  prepare) — the generic fallback when a store has no known opening hours. */
export function pickupSlots(now = new Date()): string[] {
  const windows = ['11:00 AM – 1:00 PM', '1:00 PM – 3:00 PM', '3:00 PM – 5:00 PM', '5:00 PM – 7:00 PM'];
  const slots: string[] = [];
  for (let d = 1; d <= 5; d++) {
    const day = new Date(now);
    day.setDate(day.getDate() + d);
    const label = day.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    for (const w of windows) slots.push(`${label} · ${w}`);
  }
  return slots;
}

/** A store's effective weekly hours: the structured field when set, else a
 *  best-effort parse of the legacy display string. */
function effectiveHours(s: Lean): WeeklyHours | null {
  const structured = s.openingHours as WeeklyHours | undefined;
  if (structured && structured.length === 7) return structured;
  return parseHoursString(s.hours ?? undefined);
}

/** Per-store live search facts: distance from the origin, whether the store is
 *  open right now, and appointment windows that fit its opening hours. */
function nearbyInfo(s: Lean, origin: StoreSearchOriginDto | null, now: Date): NearbyStoreInfoDto {
  const info: NearbyStoreInfoDto = {};
  if (origin) {
    const km = haversineKm(origin, { lat: s.lat, lng: s.lng });
    info.distanceKm = roundKm(km);
    info.nearby = km <= NEARBY_RADIUS_KM;
  }
  const weekly = effectiveHours(s);
  if (weekly) {
    const status = openStatus(weekly, now);
    info.openNow = status.openNow;
    info.openLabel = status.label;
    const slots = storeSlots(weekly, now);
    if (slots.length > 0) info.slots = slots;
  }
  return info;
}

type SearchInput = { pincode?: string; lat?: number; lng?: number };

/** Distance-first comparator, degrading to pincode-prefix rank when the origin
 *  is unknown; open stores win ties. */
function byCloseness(pincode: string | undefined) {
  return (a: { store: StoreLocationDto } & NearbyStoreInfoDto, b: { store: StoreLocationDto } & NearbyStoreInfoDto): number => {
    if (a.distanceKm !== undefined && b.distanceKm !== undefined && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (pincode) {
      const rank = proximityRank(a.store.pincode, pincode) - proximityRank(b.store.pincode, pincode);
      if (rank !== 0) return rank;
    }
    if (a.openNow !== b.openNow) return Number(b.openNow ?? false) - Number(a.openNow ?? false);
    return a.store.name.localeCompare(b.store.name);
  };
}

/**
 * Find stores for picking up the given SKUs.
 *
 * Origin resolution is realtime: browser coordinates when shared, else the
 * pincode via cache/geocoder (see geo.service). Stores that hold every SKU
 * rank first, then by distance; each carries `distanceKm`, a live open/closed
 * label and appointment slots clipped to its own opening hours.
 */
export async function findPickupStores(
  input: SearchInput,
  skus: string[],
  now = new Date(),
): Promise<PickupOptionsDto> {
  const [origin, storesRaw, stocks] = await Promise.all([
    resolveOrigin(input),
    StoreLocationModel.find({}).lean(),
    StoreStockModel.find({ sku: { $in: skus }, stock: { $gt: 0 } }).lean(),
  ]);
  const stores = storesRaw as Lean[];

  const bySkuStore = new Set(stocks.map((s) => `${String(s.storeId)}:${s.sku}`));
  const closer = byCloseness(input.pincode);
  const options: PickupStoreDto[] = stores
    .map((s) => {
      const unavailableSkus = skus.filter((sku) => !bySkuStore.has(`${String(s._id)}:${sku}`));
      return {
        store: toDto(s),
        available: skus.length > 0 && unavailableSkus.length === 0,
        unavailableSkus,
        ...nearbyInfo(s, origin, now),
      };
    })
    .sort((a, b) => {
      // A store without your items is no pickup option, however close.
      if (a.available !== b.available) return Number(b.available) - Number(a.available);
      return closer(a, b);
    });

  return {
    pincode: input.pincode ?? '',
    ...(origin ? { origin, radiusKm: NEARBY_RADIUS_KM } : {}),
    stores: options,
    slots: pickupSlots(now),
  };
}

/** Find stores for dropping off a return — every store qualifies (no stock
 *  check), ranked purely by distance with live open/closed info. */
export async function findDropoffStores(
  input: SearchInput = {},
  now = new Date(),
): Promise<DropoffOptionsDto> {
  const [origin, storesRaw] = await Promise.all([
    resolveOrigin(input),
    StoreLocationModel.find({}).sort({ city: 1 }).lean(),
  ]);
  const stores = (storesRaw as Lean[]).map((s) => ({
    store: toDto(s),
    ...nearbyInfo(s, origin, now),
  }));
  if (origin) stores.sort(byCloseness(input.pincode));

  return {
    ...(origin ? { origin, radiusKm: NEARBY_RADIUS_KM } : {}),
    stores,
    slots: pickupSlots(now),
  };
}

/** Strict availability check used at order time. Throws when the store can't fulfil. */
export async function assertStoreStock(
  storeId: string,
  lines: { sku: string; qty: number; title: string }[],
): Promise<void> {
  for (const l of lines) {
    const row = await StoreStockModel.findOne({ storeId, sku: l.sku }).lean();
    if (!row || row.stock < l.qty) {
      throw new ApiError(409, 'STORE_OUT_OF_STOCK', `${l.title} is not available at this store`);
    }
  }
}

/** Decrement a store's stock after a pickup order is confirmed. */
export async function consumeStoreStock(
  storeId: string,
  lines: { sku: string; qty: number }[],
): Promise<void> {
  for (const l of lines) {
    await StoreStockModel.updateOne({ storeId, sku: l.sku }, { $inc: { stock: -l.qty } });
  }
}

/* ------------------------- Admin: pickup stock ------------------------- */

export async function listStoreStock(storeId: string): Promise<StoreStockDto[]> {
  const rows = await StoreStockModel.find({ storeId }).sort({ sku: 1 }).lean();
  return rows.map((r) => ({ sku: r.sku, stock: r.stock }));
}

/** One SKU's shelf stock across every store — the catalog's per-variant
 *  store-availability editor. Stores without a row show 0. */
export async function listSkuStoreStock(sku: string): Promise<SkuStoreStockDto[]> {
  const [allStoresRaw, rows] = await Promise.all([
    StoreLocationModel.find({}).sort({ city: 1 }).lean(),
    StoreStockModel.find({ sku }).lean(),
  ]);
  const allStores = allStoresRaw as unknown as Lean[];
  const byStore = new Map(rows.map((r) => [String(r.storeId), r.stock]));
  return allStores.map((s) => ({ store: toDto(s), stock: byStore.get(String(s._id)) ?? 0 }));
}

export async function setStoreStock(storeId: string, sku: string, stock: number): Promise<StoreStockDto> {
  const store = await StoreLocationModel.findById(storeId).lean();
  if (!store) throw new ApiError(404, 'STORE_NOT_FOUND', 'Store not found');
  const row = await StoreStockModel.findOneAndUpdate(
    { storeId, sku: sku.trim() },
    { $set: { stock } },
    { upsert: true, new: true },
  );
  return { sku: row!.sku, stock: row!.stock };
}

/** Copy every pickup-stock row from one store to another, so a new store
 *  starts with a full shelf instead of being keyed in SKU by SKU. Rows that
 *  already exist at the target are overwritten; others are left untouched. */
export async function cloneStoreStock(
  fromStoreId: string,
  toStoreId: string,
): Promise<CloneStockResultDto> {
  if (fromStoreId === toStoreId) {
    throw new ApiError(422, 'SAME_STORE', 'Choose a different store to copy stock from');
  }
  const [from, to] = await Promise.all([
    StoreLocationModel.findById(fromStoreId).lean(),
    StoreLocationModel.findById(toStoreId).lean(),
  ]);
  if (!from || !to) throw new ApiError(404, 'STORE_NOT_FOUND', 'Store not found');

  const rows = await StoreStockModel.find({ storeId: fromStoreId }).lean();
  for (const r of rows) {
    await StoreStockModel.findOneAndUpdate(
      { storeId: toStoreId, sku: r.sku },
      { $set: { stock: r.stock } },
      { upsert: true },
    );
  }
  return { copied: rows.length, inStock: rows.filter((r) => r.stock > 0).length };
}

/** Remove one SKU's stock row from a store (the store no longer shelves it). */
export async function deleteStoreStock(storeId: string, sku: string): Promise<void> {
  await StoreStockModel.deleteOne({ storeId, sku });
}

/** Remove every stock row for a store — e.g. before retiring or restocking it. */
export async function clearStoreStock(storeId: string): Promise<{ deleted: number }> {
  const res = await StoreStockModel.deleteMany({ storeId });
  return { deleted: res.deletedCount ?? 0 };
}

/* ----------------------------- Admin CRUD ----------------------------- */
export async function createStore(input: StoreInput): Promise<StoreLocationDto> {
  const doc = await StoreLocationModel.create(input);
  return toDto(doc.toObject() as Lean);
}

export async function updateStore(id: string, input: Partial<StoreInput>): Promise<StoreLocationDto> {
  const doc = await StoreLocationModel.findByIdAndUpdate(id, input, {
    new: true,
    runValidators: true,
  });
  if (!doc) throw new ApiError(404, 'STORE_NOT_FOUND', 'Store not found');
  return toDto(doc.toObject() as Lean);
}

export async function deleteStore(id: string): Promise<void> {
  const doc = await StoreLocationModel.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'STORE_NOT_FOUND', 'Store not found');
}
