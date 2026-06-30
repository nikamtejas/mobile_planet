import { Schema, model } from 'mongoose';

/**
 * One row per issued refresh token. Rotation: on use we revoke the row and issue
 * a new one in the same `family`. Presenting a revoked token (reuse) lets us
 * revoke the whole family — the standard refresh-token theft mitigation.
 */
const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    jti: { type: String, required: true, unique: true },
    family: { type: String, required: true },
    tokenHash: { type: String, required: true }, // sha256 of the raw token
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedByJti: { type: String },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ family: 1 });
// TTL: let Mongo purge expired rows automatically.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model('RefreshToken', refreshTokenSchema);
