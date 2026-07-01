import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ROLES } from '@mobile-planet/types';

const userSchema = new Schema(
  {
    name: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    mobile: { type: String, trim: true }, // E.164 (+91XXXXXXXXXX)
    passwordHash: { type: String }, // bcrypt; absent for OTP-/Google-only accounts
    roles: { type: [String], enum: [...ROLES], default: ['customer'] },
    googleId: { type: String },
    avatarUrl: { type: String },
    emailVerified: { type: Boolean, default: false },
    mobileVerified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Sparse + unique so multiple users can have no email/mobile/googleId, but each
// present value is unique.
userSchema.index({ mobile: 1 }, { unique: true, sparse: true });
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;

export const UserModel = model('User', userSchema);
