import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

// Home hero banners, editable from the admin CMS.
const bannerSchema = new Schema(
  {
    title: { type: String, required: true },
    subtitle: { type: String },
    imageUrl: { type: String },
    ctaText: { type: String },
    ctaHref: { type: String },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

bannerSchema.index({ active: 1, order: 1 });

export type Banner = InferSchemaType<typeof bannerSchema>;
export type BannerDoc = HydratedDocument<Banner>;
export const BannerModel = model('Banner', bannerSchema);
