import { Schema, model } from 'mongoose';

/** One-time codes for verifying an email address. Mirrors the mobile OtpModel. */
const emailOtpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    codeHash: { type: String, required: true }, // bcrypt hash of the code
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    consumedAt: { type: Date },
  },
  { timestamps: true },
);

emailOtpSchema.index({ email: 1, createdAt: -1 });
// TTL: expired codes are purged automatically.
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EmailOtpModel = model('EmailOtp', emailOtpSchema);
