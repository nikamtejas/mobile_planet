import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const imageSchema = new Schema(
  { url: { type: String, required: true }, alt: String, width: Number, height: Number },
  { _id: false },
);

const refurbCheckItemSchema = new Schema(
  { label: { type: String, required: true }, category: { type: String }, ok: { type: Boolean, required: true } },
  { _id: false },
);

const refurbSchema = new Schema(
  {
    grade: { type: String, enum: ['A', 'B', 'C'], required: true },
    warrantyDays: { type: Number, required: true },
    checkReport: { type: String },
    checklist: { type: [refurbCheckItemSchema], default: undefined },
  },
  { _id: false },
);

/** Real-world specifications shoppers compare (all optional — partial data renders fine). */
const specsSchema = new Schema(
  {
    displaySizeInch: Number,
    displayType: String,
    refreshRateHz: Number,
    resolution: String,
    processor: String,
    rearCamera: String,
    frontCamera: String,
    batteryMah: Number,
    chargingW: Number,
    os: String,
    weightG: Number,
    sim: String,
    expandableStorage: Boolean,
    nfc: Boolean,
  },
  { _id: false },
);

const productSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
    condition: { type: String, enum: ['new', 'refurbished'], required: true },
    refurb: { type: refurbSchema, default: undefined }, // only for refurbished
    specs: { type: specsSchema, default: undefined },
    tags: { type: [String], default: [] },
    is5g: { type: Boolean, default: false },
    images: { type: [imageSchema], default: [] },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },

    // ----- Denormalized aggregates derived from variants (kept in sync) -----
    // `price` = min variant price (the "from" price); indexed for fast sort/filter.
    price: { type: Number, default: 0 },
    priceMax: { type: Number, default: 0 },
    mrp: { type: Number, default: 0 }, // mrp of the cheapest variant
    discountPct: { type: Number, default: 0 }, // best discount across variants
    inStock: { type: Boolean, default: false },
    ramOptions: { type: [Number], default: [] },
    storageOptions: { type: [Number], default: [] },
    variantCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// Text search over title/description + tags.
productSchema.index({ title: 'text', description: 'text', tags: 'text' });
// Compound indexes backing brand/category browse sorted by price.
productSchema.index({ brandId: 1, price: 1 });
productSchema.index({ categoryId: 1, price: 1 });
// Common filter facets paired with price.
productSchema.index({ condition: 1, price: 1 });
productSchema.index({ is5g: 1, price: 1 });
productSchema.index({ ramOptions: 1 });
productSchema.index({ storageOptions: 1 });

export type Product = InferSchemaType<typeof productSchema>;
export type ProductDoc = HydratedDocument<Product>;
export const ProductModel = model('Product', productSchema);
