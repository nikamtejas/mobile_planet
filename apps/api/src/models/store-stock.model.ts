import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

/** Per-store pickup inventory: how many units of a variant a store holds. */
const storeStockSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'StoreLocation', required: true },
    sku: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

storeStockSchema.index({ storeId: 1, sku: 1 }, { unique: true });
storeStockSchema.index({ sku: 1 });

export type StoreStock = InferSchemaType<typeof storeStockSchema>;
export type StoreStockDoc = HydratedDocument<StoreStock>;
export const StoreStockModel = model('StoreStock', storeStockSchema);
