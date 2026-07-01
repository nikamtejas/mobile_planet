import type { StoreInput, StoreLocationDto } from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { escapeRegex } from '../utils/localize';
import { StoreLocationModel, type StoreLocationDoc } from '../models/store-location.model';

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
