import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const imageSchema = new Schema(
  { url: { type: String, required: true }, alt: String, width: Number, height: Number },
  { _id: false },
);

const productVariantSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true, unique: true, trim: true },
    color: { type: String, required: true },
    ramGb: { type: Number, required: true },
    storageGb: { type: Number, required: true },
    mrp: { type: Number, required: true, min: 0 }, // paise
    price: { type: Number, required: true, min: 0 }, // paise
    stock: { type: Number, default: 0, min: 0 },
    images: { type: [imageSchema], default: [] },
  },
  { timestamps: true },
);

// Enforce price <= mrp. `this` is the document on save, or the Query on update
// validators — `.get('mrp')` reads the sibling value in both contexts. If mrp
// isn't part of a partial update we can't compare, so we allow it.
productVariantSchema.path('price').validate(function (value: number) {
  const ctx = this as unknown as { get?: (p: string) => unknown; mrp?: number };
  const mrp = typeof ctx.get === 'function' ? (ctx.get('mrp') as number | undefined) : ctx.mrp;
  return mrp === undefined || mrp === null || value <= mrp;
}, 'price must be <= mrp');

productVariantSchema.index({ productId: 1 });

export type ProductVariant = InferSchemaType<typeof productVariantSchema>;
export type ProductVariantDoc = HydratedDocument<ProductVariant>;
export const ProductVariantModel = model('ProductVariant', productVariantSchema);
