import type { StoreSettingsDto, StoreSettingsInput } from '@mobile-planet/types';
import { StoreSettingsModel } from '../models/store-settings.model';

function toDto(doc: { returnWindowDays?: number | null }): StoreSettingsDto {
  return { returnWindowDays: doc.returnWindowDays ?? 7 };
}

/** Read the store policy, creating the default document on first access. */
export async function getSettings(): Promise<StoreSettingsDto> {
  const doc = await StoreSettingsModel.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true },
  );
  return toDto(doc ?? {});
}

export async function updateSettings(patch: StoreSettingsInput): Promise<StoreSettingsDto> {
  const doc = await StoreSettingsModel.findOneAndUpdate(
    { key: 'global' },
    { $set: patch, $setOnInsert: { key: 'global' } },
    { upsert: true, new: true, runValidators: true },
  );
  return toDto(doc ?? {});
}

/** The admin-configurable return window (days after delivery). */
export async function getReturnWindowDays(): Promise<number> {
  return (await getSettings()).returnWindowDays;
}
