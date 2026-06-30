import bcrypt from 'bcryptjs';
import type { AuthTokens, Role, UserDto } from '@mobile-planet/types';
import { env } from '../config/env';
import { ApiError } from '../utils/errors';
import { normalizeMobile } from '../utils/mobile';
import { generateOtp } from '../utils/otp';
import { getSmsSender } from './sms';
import { verifyGoogleIdToken } from './google';
import {
  hashToken,
  newId,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from './token.service';
import { UserModel, type UserDoc } from '../models/user.model';
import { OtpModel } from '../models/otp.model';
import { RefreshTokenModel } from '../models/refresh-token.model';

const BCRYPT_ROUNDS = 10;

function toUserDto(user: UserDoc): UserDto {
  return {
    id: user.id,
    roles: user.roles as Role[],
    emailVerified: user.emailVerified ?? false,
    mobileVerified: user.mobileVerified ?? false,
    ...(user.name ? { name: user.name } : {}),
    ...(user.email ? { email: user.email } : {}),
    ...(user.mobile ? { mobile: user.mobile } : {}),
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  };
}

async function issueTokens(user: UserDoc): Promise<AuthTokens> {
  const roles = user.roles as Role[];
  const family = newId();
  const jti = newId();
  const accessToken = signAccessToken({ sub: user.id, roles });
  const refreshToken = signRefreshToken({ sub: user.id, jti, family });

  await RefreshTokenModel.create({
    user: user._id,
    jti,
    family,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL * 1000),
  });

  return { accessToken, refreshToken, user: toUserDto(user) };
}

/* ----------------------------- OTP login ----------------------------- */

export async function requestOtp(mobile: string): Promise<{ mobile: string; devCode?: string }> {
  const normalized = normalizeMobile(mobile);

  const latest = await OtpModel.findOne({ mobile: normalized }).sort({ createdAt: -1 });
  if (
    latest &&
    !latest.consumedAt &&
    Date.now() - latest.createdAt.getTime() < env.OTP_RESEND_COOLDOWN * 1000
  ) {
    throw new ApiError(429, 'OTP_COOLDOWN', 'Please wait before requesting another OTP.');
  }

  const code = generateOtp(env.OTP_LENGTH);
  await OtpModel.create({
    mobile: normalized,
    codeHash: await bcrypt.hash(code, BCRYPT_ROUNDS),
    expiresAt: new Date(Date.now() + env.OTP_TTL * 1000),
  });

  await getSmsSender().sendOtp(normalized, code);

  // Dev affordance: surface the code only when using the console stub.
  const exposeDevCode = env.NODE_ENV !== 'production' && env.SMS_PROVIDER === 'console';
  return { mobile: normalized, ...(exposeDevCode ? { devCode: code } : {}) };
}

export async function verifyOtp(mobile: string, code: string): Promise<AuthTokens> {
  const normalized = normalizeMobile(mobile);

  const otp = await OtpModel.findOne({
    mobile: normalized,
    consumedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (!otp) {
    throw new ApiError(400, 'OTP_NOT_FOUND', 'No active OTP found. Please request a new one.');
  }
  if (otp.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'OTP_EXPIRED', 'OTP has expired. Please request a new one.');
  }
  if (otp.attempts >= env.OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many attempts. Please request a new OTP.');
  }

  const ok = await bcrypt.compare(code, otp.codeHash);
  if (!ok) {
    otp.attempts += 1;
    await otp.save();
    throw new ApiError(401, 'OTP_INVALID', 'Incorrect OTP.');
  }

  otp.consumedAt = new Date();
  await otp.save();

  const user = await UserModel.findOneAndUpdate(
    { mobile: normalized },
    { $setOnInsert: { mobile: normalized, roles: ['customer'] }, $set: { mobileVerified: true } },
    { upsert: true, new: true },
  );
  if (!user) throw new ApiError(500, 'USER_UPSERT_FAILED', 'Could not create user.');

  return issueTokens(user);
}

/* ----------------------------- Google login ----------------------------- */

export async function googleLogin(idToken: string): Promise<AuthTokens> {
  const profile = await verifyGoogleIdToken(idToken);

  let user = await UserModel.findOne({ googleId: profile.googleId });
  if (!user && profile.email) {
    user = await UserModel.findOne({ email: profile.email });
  }

  if (!user) {
    user = await UserModel.create({
      googleId: profile.googleId,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.picture,
      emailVerified: profile.emailVerified,
      roles: ['customer'],
    });
  } else {
    if (!user.googleId) user.googleId = profile.googleId;
    if (profile.emailVerified) user.emailVerified = true;
    await user.save();
  }

  return issueTokens(user);
}

/* ----------------------------- Refresh rotation ----------------------------- */

export async function rotateRefreshToken(token: string): Promise<AuthTokens> {
  const payload = verifyRefreshToken(token); // throws JsonWebTokenError → 401 in handler

  const record = await RefreshTokenModel.findOne({ jti: payload.jti });

  // Unknown jti or mismatched hash → treat as compromised; revoke the family.
  if (!record || record.tokenHash !== hashToken(token)) {
    await RefreshTokenModel.updateMany(
      { family: payload.family, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
    throw new ApiError(401, 'INVALID_REFRESH', 'Refresh token is invalid.');
  }

  // Reuse of an already-rotated token → revoke the entire family.
  if (record.revokedAt) {
    await RefreshTokenModel.updateMany(
      { family: record.family },
      { $set: { revokedAt: new Date() } },
    );
    throw new ApiError(401, 'REFRESH_REUSE_DETECTED', 'Refresh token reuse detected. Log in again.');
  }

  const user = await UserModel.findById(payload.sub);
  if (!user) throw new ApiError(401, 'USER_NOT_FOUND', 'User no longer exists.');

  const newJti = newId();
  const newRefreshToken = signRefreshToken({ sub: user.id, jti: newJti, family: record.family });

  record.revokedAt = new Date();
  record.replacedByJti = newJti;
  await record.save();

  await RefreshTokenModel.create({
    user: user._id,
    jti: newJti,
    family: record.family,
    tokenHash: hashToken(newRefreshToken),
    expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL * 1000),
  });

  const accessToken = signAccessToken({ sub: user.id, roles: user.roles as Role[] });
  return { accessToken, refreshToken: newRefreshToken, user: toUserDto(user) };
}

export async function logout(token: string): Promise<void> {
  try {
    const payload = verifyRefreshToken(token);
    await RefreshTokenModel.updateOne(
      { jti: payload.jti },
      { $set: { revokedAt: new Date() } },
    );
  } catch {
    // Invalid/expired token — nothing to revoke; logout is idempotent.
  }
}

/* ----------------------------- Profile ----------------------------- */

export async function getUserDto(userId: string): Promise<UserDto> {
  const user = await UserModel.findById(userId);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  return toUserDto(user);
}
