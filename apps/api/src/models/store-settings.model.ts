import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

/** Single-document store-wide policy settings (key is always 'global'). */
const storeSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    returnWindowDays: { type: Number, default: 7, min: 1, max: 60 },
  },
  { timestamps: true },
);

export type StoreSettings = InferSchemaType<typeof storeSettingsSchema>;
export type StoreSettingsDoc = HydratedDocument<StoreSettings>;
export const StoreSettingsModel = model('StoreSettings', storeSettingsSchema);
