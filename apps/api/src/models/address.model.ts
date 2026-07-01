import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const addressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

addressSchema.index({ userId: 1 });

export type Address = InferSchemaType<typeof addressSchema>;
export type AddressDoc = HydratedDocument<Address>;
export const AddressModel = model('Address', addressSchema);
