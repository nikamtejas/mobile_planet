import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

/** Cached pincode → coordinates lookups, so the store finder geocodes each
 *  pincode against the external service at most once. */
const pincodeGeoSchema = new Schema(
  {
    pincode: { type: String, required: true, unique: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    /** Where the fix came from — external geocoder or a manual/seed entry. */
    source: { type: String, enum: ['nominatim', 'manual'], required: true },
    resolvedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export type PincodeGeo = InferSchemaType<typeof pincodeGeoSchema>;
export type PincodeGeoDoc = HydratedDocument<PincodeGeo>;
export const PincodeGeoModel = model('PincodeGeo', pincodeGeoSchema);
