import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const cartItemSchema = new Schema(
  {
    sku: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const cartSchema = new Schema(
  {
    // "user:<userId>" for authenticated carts, "guest:<guestId>" for guests.
    owner: { type: String, required: true, unique: true },
    items: { type: [cartItemSchema], default: [] },
    couponCode: { type: String },
  },
  { timestamps: true },
);

export type Cart = InferSchemaType<typeof cartSchema>;
export type CartDoc = HydratedDocument<Cart>;
export const CartModel = model('Cart', cartSchema);
