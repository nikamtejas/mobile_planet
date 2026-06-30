import { Schema, model } from 'mongoose';

const otpSchema = new Schema(
  {
    mobile: { type: String, required: true }, // normalized E.164
    codeHash: { type: String, required: true }, // bcrypt hash of the OTP
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    consumedAt: { type: Date },
  },
  { timestamps: true },
);

otpSchema.index({ mobile: 1, createdAt: -1 });
// TTL: expired OTPs are purged automatically.
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpModel = model('Otp', otpSchema);
