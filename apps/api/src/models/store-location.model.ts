import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const storeLocationSchema = new Schema(
  {
    name: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    phone: { type: String },
    hours: { type: String },
  },
  { timestamps: true },
);

storeLocationSchema.index({ city: 1 });

export type StoreLocation = InferSchemaType<typeof storeLocationSchema>;
export type StoreLocationDoc = HydratedDocument<StoreLocation>;
export const StoreLocationModel = model('StoreLocation', storeLocationSchema);
