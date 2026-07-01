import type { StoreLocationDto } from '@mobile-planet/types';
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
