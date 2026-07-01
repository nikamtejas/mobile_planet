import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

// "Shop by price / use / feature" sections on the home page. `query` is the
// catalog querystring the tile links to (e.g. "maxPrice=1500000").
const cmsSectionSchema = new Schema(
  {
    group: { type: String, enum: ['price', 'use', 'feature'], required: true },
    title: { type: String, required: true },
    subtitle: { type: String },
    query: { type: String, required: true },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

cmsSectionSchema.index({ group: 1, order: 1 });

export type CmsSection = InferSchemaType<typeof cmsSectionSchema>;
export type CmsSectionDoc = HydratedDocument<CmsSection>;
export const CmsSectionModel = model('CmsSection', cmsSectionSchema);
