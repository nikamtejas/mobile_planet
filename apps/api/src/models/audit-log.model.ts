import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

// Append-only trail for sensitive admin actions (refunds, price-rule edits,
// role changes). Never updated after creation.
const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorLabel: { type: String, required: true }, // name/mobile snapshot for display
    action: { type: String, required: true }, // e.g. 'order.refund', 'role.change'
    target: { type: String }, // affected entity id/label
    meta: { type: Schema.Types.Mixed }, // action-specific detail
  },
  { timestamps: true },
);

auditLogSchema.index({ createdAt: -1 });

export type AuditLog = InferSchemaType<typeof auditLogSchema>;
export type AuditLogDoc = HydratedDocument<AuditLog>;
export const AuditLogModel = model('AuditLog', auditLogSchema);
