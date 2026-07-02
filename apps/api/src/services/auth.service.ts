import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type {
  AuthTokens,
  AuthTokensWithDev,
  RegisterInput,
  Role,
  StaffSignup,
  UserDto,
} from '@mobile-planet/types';
import { env } from '../config/env';
import { ApiError } from '../utils/errors';
import { normalizeMobile } from '../utils/mobile';
import { generateOtp } from '../utils/otp';
import { consoleSmsSender, getSmsSender } from './sms';
import { getEmailSender } from './email';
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
import { EmailOtpModel } from '../models/email-otp.model';
import { RefreshTokenModel } from '../models/refresh-token.model';

const BCRYPT_ROUNDS = 10;

/** Whether the SMS/email stubs may echo the code back to the caller (dev only). */
const exposeSmsCode = env.NODE_ENV !== 'production' && env.SMS_PROVIDER === 'console';
const exposeEmailCode = env.NODE_ENV !== 'production' && env.EMAIL_PROVIDER === 'console';

/**
 * Seeded demo accounts (+91 99999 000xx — admin/catalog/ops/customer). Real SMS
 * gateways cannot deliver to these fake numbers, so outside production their OTPs
 * go to the server console and are echoed back as devCode regardless of
 * SMS_PROVIDER. Production behaviour is unchanged.
 */
function isDemoMobile(mobile: string): boolean {
  return env.NODE_ENV !== 'production' && /^\+9199999000\d{2}$/.test(mobile);
}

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

/* ----------------------------- OTP helpers ----------------------------- */

/** Create + "send" a mobile OTP (respecting the resend cooldown). Returns the code. */
async function issueMobileOtp(normalized: string): Promise<string> {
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
  await (isDemoMobile(normalized) ? consoleSmsSender : getSmsSender()).sendOtp(normalized, code);
  return code;
}

/** Validate + consume the latest mobile OTP for a number. Throws on any failure. */
async function consumeMobileOtp(normalized: string, code: string): Promise<void> {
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
}

/** Create + "send" an email OTP (respecting the resend cooldown). Returns the code. */
async function issueEmailOtp(email: string): Promise<string> {
  const latest = await EmailOtpModel.findOne({ email }).sort({ createdAt: -1 });
  if (
    latest &&
    !latest.consumedAt &&
    Date.now() - latest.createdAt.getTime() < env.OTP_RESEND_COOLDOWN * 1000
  ) {
    throw new ApiError(429, 'EMAIL_OTP_COOLDOWN', 'Please wait before requesting another code.');
  }
  const code = generateOtp(env.OTP_LENGTH);
  await EmailOtpModel.create({
    email,
    codeHash: await bcrypt.hash(code, BCRYPT_ROUNDS),
    expiresAt: new Date(Date.now() + env.OTP_TTL * 1000),
  });
  await getEmailSender().sendOtp(email, code);
  return code;
}

/** Validate + consume the latest email OTP for an address. Throws on any failure. */
async function consumeEmailOtp(email: string, code: string): Promise<void> {
  const otp = await EmailOtpModel.findOne({
    email,
    consumedAt: { $exists: false },
  }).sort({ createdAt: -1 });
  if (!otp) {
    throw new ApiError(400, 'EMAIL_OTP_NOT_FOUND', 'No active code found. Please request a new one.');
  }
  if (otp.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'EMAIL_OTP_EXPIRED', 'Code has expired. Please request a new one.');
  }
  if (otp.attempts >= env.OTP_MAX_ATTEMPTS) {
    throw new ApiError(
      429,
      'EMAIL_OTP_TOO_MANY_ATTEMPTS',
      'Too many attempts. Please request a new code.',
    );
  }
  const ok = await bcrypt.compare(code, otp.codeHash);
  if (!ok) {
    otp.attempts += 1;
    await otp.save();
    throw new ApiError(401, 'EMAIL_OTP_INVALID', 'Incorrect code.');
  }
  otp.consumedAt = new Date();
  await otp.save();
}

/* ----------------------------- OTP login ----------------------------- */

export async function requestOtp(mobile: string): Promise<{ mobile: string; devCode?: string }> {
  const normalized = normalizeMobile(mobile);
  // OTP is a login shortcut for existing accounts only — new users must sign up
  // first (so we capture their name + email).
  const user = await UserModel.findOne({ mobile: normalized });
  if (!user) {
    throw new ApiError(404, 'NOT_REGISTERED', 'No account found for this mobile. Please sign up first.');
  }
  const code = await issueMobileOtp(normalized);
  return {
    mobile: normalized,
    ...(exposeSmsCode || isDemoMobile(normalized) ? { devCode: code } : {}),
  };
}

export async function verifyOtp(mobile: string, code: string): Promise<AuthTokens> {
  const normalized = normalizeMobile(mobile);

  const user = await UserModel.findOne({ mobile: normalized });
  if (!user) {
    throw new ApiError(404, 'NOT_REGISTERED', 'No account found for this mobile. Please sign up first.');
  }

  await consumeMobileOtp(normalized, code);
  if (!user.mobileVerified) {
    user.mobileVerified = true;
    await user.save();
  }
  return issueTokens(user);
}

/* --------------------- Password register / login --------------------- */

/** Register with name + email + mobile + password. Both channels start
 * unverified; a code is dispatched to each so the user can confirm ownership. */
export async function register(input: RegisterInput): Promise<AuthTokensWithDev> {
  const normalized = normalizeMobile(input.mobile);
  const email = input.email.toLowerCase().trim();

  const existing = await UserModel.findOne({ $or: [{ email }, { mobile: normalized }] });
  if (existing) {
    const which = existing.email === email ? 'email' : 'mobile number';
    throw new ApiError(409, 'ACCOUNT_EXISTS', `An account with this ${which} already exists.`);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await UserModel.create({
    name: input.name,
    email,
    mobile: normalized,
    passwordHash,
    roles: ['customer'],
  });

  // Dispatch a verification code to each channel.
  const mobileCode = await issueMobileOtp(normalized);
  const emailCode = await issueEmailOtp(email);

  const tokens = await issueTokens(user);
  return {
    ...tokens,
    ...(exposeSmsCode ? { devMobileCode: mobileCode } : {}),
    ...(exposeEmailCode ? { devEmailCode: emailCode } : {}),
  };
}

/** Log in with email OR mobile as the identifier, plus password. */
export async function loginWithPassword(identifier: string, password: string): Promise<AuthTokens> {
  const id = identifier.trim();
  const looksMobile = /^(\+?91)?[6-9]\d{9}$/.test(id);
  const query = looksMobile ? { mobile: normalizeMobile(id) } : { email: id.toLowerCase() };

  const user = await UserModel.findOne(query);
  // Same error whether the account is missing, has no password (OTP/Google-only),
  // or the password is wrong — never reveal which.
  if (!user || !user.passwordHash) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email/mobile or password.');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email/mobile or password.');
  }
  return issueTokens(user);
}

/* --------------------- Staff signup (secret key) --------------------- */

/**
 * Create a staff account (admin/catalog/ops) authorised by ADMIN_SETUP_KEY.
 * If an account with that mobile/email already exists, the role is added to it
 * (password untouched); otherwise a fresh, pre-verified account is created.
 */
export async function createStaffWithKey(input: StaffSignup): Promise<UserDto> {
  if (!env.ADMIN_SETUP_KEY) {
    throw new ApiError(503, 'SETUP_DISABLED', 'Staff signup is not configured on this server.');
  }
  const given = Buffer.from(input.secretKey);
  const expected = Buffer.from(env.ADMIN_SETUP_KEY);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw new ApiError(401, 'BAD_SETUP_KEY', 'Invalid secret key.');
  }

  const mobile = normalizeMobile(input.mobile);
  const email = input.email.toLowerCase().trim();

  let user = await UserModel.findOne({ $or: [{ mobile }, { email }] });
  if (user) {
    // Existing account → grant the role, keep credentials as they are.
    const roles = new Set<Role>([...(user.roles as Role[]), input.role]);
    user.roles = [...roles];
    await user.save();
  } else {
    user = await UserModel.create({
      name: input.name,
      email,
      mobile,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      roles: [input.role, 'customer'],
      mobileVerified: true, // staff accounts are created pre-verified
      emailVerified: true,
    });
  }
  return toUserDto(user);
}

/* --------------------- Email / mobile verification --------------------- */

export async function sendEmailVerification(userId: string): Promise<{ email: string; devCode?: string }> {
  const user = await UserModel.findById(userId);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  if (!user.email) throw new ApiError(400, 'NO_EMAIL', 'No email address on file.');
  if (user.emailVerified) throw new ApiError(400, 'EMAIL_ALREADY_VERIFIED', 'Email is already verified.');

  const code = await issueEmailOtp(user.email);
  return { email: user.email, ...(exposeEmailCode ? { devCode: code } : {}) };
}

export async function verifyEmail(userId: string, code: string): Promise<UserDto> {
  const user = await UserModel.findById(userId);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  if (!user.email) throw new ApiError(400, 'NO_EMAIL', 'No email address on file.');
  if (user.emailVerified) return toUserDto(user);

  await consumeEmailOtp(user.email, code);
  user.emailVerified = true;
  await user.save();
  return toUserDto(user);
}

export async function sendMobileVerification(userId: string): Promise<{ mobile: string; devCode?: string }> {
  const user = await UserModel.findById(userId);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  if (!user.mobile) throw new ApiError(400, 'NO_MOBILE', 'No mobile number on file.');
  if (user.mobileVerified) throw new ApiError(400, 'MOBILE_ALREADY_VERIFIED', 'Mobile is already verified.');

  const code = await issueMobileOtp(user.mobile);
  return {
    mobile: user.mobile,
    ...(exposeSmsCode || isDemoMobile(user.mobile) ? { devCode: code } : {}),
  };
}

export async function verifyMobile(userId: string, code: string): Promise<UserDto> {
  const user = await UserModel.findById(userId);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  if (!user.mobile) throw new ApiError(400, 'NO_MOBILE', 'No mobile number on file.');
  if (user.mobileVerified) return toUserDto(user);

  await consumeMobileOtp(user.mobile, code);
  user.mobileVerified = true;
  await user.save();
  return toUserDto(user);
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
