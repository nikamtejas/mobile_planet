import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const deductionRuleSchema = new Schema(
  {
    questionKey: { type: String, required: true },
    optionValue: { type: String, required: true },
    amount: { type: Number }, // flat paise
    percent: { type: Number }, // percent of basePrice
  },
  { _id: false },
);

const buybackPriceRuleSchema = new Schema(
  {
    sku: { type: String, required: true, unique: true, trim: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', required: true },
    model: { type: String, required: true }, // product slug
    variant: { type: String, required: true }, // human label e.g. "8GB / 256GB · Silky Black"
    basePrice: { type: Number, required: true }, // paise
    deductionRules: { type: [deductionRuleSchema], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

buybackPriceRuleSchema.index({ brandId: 1, model: 1 });

export type BuybackPriceRule = InferSchemaType<typeof buybackPriceRuleSchema>;
export type BuybackPriceRuleDoc = HydratedDocument<BuybackPriceRule>;
export const BuybackPriceRuleModel = model('BuybackPriceRule', buybackPriceRuleSchema);
