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
    /** Weekly opening hours, Sunday-first; null entry = closed that day
     *  (shape enforced by weeklyHoursSchema at the route layer). Falls back
     *  to parsing the legacy `hours` string when absent. */
    openingHours: { type: [Schema.Types.Mixed], default: undefined },
  },
  { timestamps: true },
);

storeLocationSchema.index({ city: 1 });

export type StoreLocation = InferSchemaType<typeof storeLocationSchema>;
export type StoreLocationDoc = HydratedDocument<StoreLocation>;
export const StoreLocationModel = model('StoreLocation', storeLocationSchema);
