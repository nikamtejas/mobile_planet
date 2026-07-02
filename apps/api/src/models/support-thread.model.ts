import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

/** One support conversation per customer, with messages embedded in order. */
const supportMessageSchema = new Schema(
  {
    sender: { type: String, enum: ['user', 'staff'], required: true },
    body: { type: String, required: true, trim: true },
    staffId: { type: Schema.Types.ObjectId, ref: 'User' }, // set on staff replies
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const supportThreadSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    messages: { type: [supportMessageSchema], default: [] },
  },
  { timestamps: true },
);

supportThreadSchema.index({ updatedAt: -1 });

export type SupportThread = InferSchemaType<typeof supportThreadSchema>;
export type SupportThreadDoc = HydratedDocument<SupportThread>;
export const SupportThreadModel = model('SupportThread', supportThreadSchema);
