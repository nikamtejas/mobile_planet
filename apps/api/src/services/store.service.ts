import type {
  PickupOptionsDto,
  PickupStoreDto,
  SkuStoreStockDto,
  StoreInput,
  StoreLocationDto,
  StoreStockDto,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { escapeRegex } from '../utils/localize';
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

/* ----------------------------- Store pickup ----------------------------- */

/** Rank a store's closeness to a pincode: exact → same region (3-digit prefix) → rest. */
function proximityRank(storePincode: string, pincode: string): number {
  if (storePincode === pincode) return 0;
  if (storePincode.slice(0, 3) === pincode.slice(0, 3)) return 1;
  if (storePincode.slice(0, 2) === pincode.slice(0, 2)) return 2;
  return 3;
}

/** Appointment windows for the next 5 days (starting tomorrow, so the store can prepare). */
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

/**
 * Find stores for picking up the given SKUs, ranked by pincode proximity.
 * A store is `available` only when it holds stock for every requested SKU.
 */
export async function findPickupStores(pincode: string, skus: string[]): Promise<PickupOptionsDto> {
  const stores = (await StoreLocationModel.find({}).lean()) as Lean[];
  const stocks = await StoreStockModel.find({ sku: { $in: skus }, stock: { $gt: 0 } }).lean();

  const bySkuStore = new Set(stocks.map((s) => `${String(s.storeId)}:${s.sku}`));
  const options: PickupStoreDto[] = stores
    .map((s) => {
      const unavailableSkus = skus.filter((sku) => !bySkuStore.has(`${String(s._id)}:${sku}`));
      return { store: toDto(s), available: skus.length > 0 && unavailableSkus.length === 0, unavailableSkus };
    })
    .sort((a, b) => {
      const rank = proximityRank(a.store.pincode, pincode) - proximityRank(b.store.pincode, pincode);
      if (rank !== 0) return rank;
      // Available stores first within the same proximity band.
      return Number(b.available) - Number(a.available);
    });

  return { pincode, stores: options, slots: pickupSlots() };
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
