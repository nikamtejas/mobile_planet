import { Schema, model } from 'mongoose';

const localizedString = {
  en: { type: String, required: true },
  mr: { type: String },
};

const money = {
  amount: { type: Number, required: true, min: 0 },
  currency: { type: String, default: 'INR', enum: ['INR'] },
};

const productSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: localizedString, required: true },
    description: { type: localizedString, required: true },
    brand: { type: String, required: true },
    condition: {
      type: String,
      required: true,
      enum: ['new', 'refurbished', 'buyback'],
    },
    refurbGrade: { type: String, enum: ['A', 'B', 'C'] },
    price: { type: money, required: true },
    mrp: { type: money },
    images: [{ url: String, alt: localizedString, width: Number, height: Number }],
    inStock: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// Indexes that back the list endpoint's filter + sort, plus bilingual search.
// (slug already gets a unique index from `unique: true` above.)
productSchema.index({ condition: 1, createdAt: -1 });
productSchema.index({ brand: 1, createdAt: -1 });
productSchema.index({ 'title.en': 'text', 'title.mr': 'text', brand: 'text' });

export const ProductModel = model('Product', productSchema);
