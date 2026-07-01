import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const brandSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    logoUrl: { type: String },
    country: { type: String },
  },
  { timestamps: true },
);

export type Brand = InferSchemaType<typeof brandSchema>;
export type BrandDoc = HydratedDocument<Brand>;
export const BrandModel = model('Brand', brandSchema);
