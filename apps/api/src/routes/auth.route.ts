import { Router } from 'express';
import {
  googleLoginSchema,
  otpRequestSchema,
  otpVerifySchema,
  passwordLoginSchema,
  refreshSchema,
  registerSchema,
  staffSignupSchema,
  verifyCodeSchema,
} from '@mobile-planet/types';
import type {
  GoogleLogin,
  OtpRequest,
  OtpVerify,
  PasswordLogin,
  RefreshRequest,
  RegisterInput,
  StaffSignup,
  VerifyCode,
} from '@mobile-planet/types';
import { validateBody } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import type { AccessTokenPayload } from '../services/token.service';
import * as authService from '../services/auth.service';
import { writeAudit } from '../services/audit.service';

export const authRouter = Router();

// Step 1: request an OTP for a mobile number.
authRouter.post('/otp/request', validateBody(otpRequestSchema), async (_req, res, next) => {
  try {
    const { mobile } = res.locals.validatedBody as OtpRequest;
    res.json(await authService.requestOtp(mobile));
  } catch (err) {
    next(err);
  }
});

// Step 2: verify the OTP → issue access + refresh tokens (registers on first login).
authRouter.post('/otp/verify', validateBody(otpVerifySchema), async (_req, res, next) => {
  try {
    const { mobile, code } = res.locals.validatedBody as OtpVerify;
    res.json(await authService.verifyOtp(mobile, code));
  } catch (err) {
    next(err);
  }
});

// Register with name + email + mobile + password. Issues tokens and dispatches a
// verification code to both the email and the mobile (dev stubs echo the codes).
authRouter.post('/register', validateBody(registerSchema), async (_req, res, next) => {
  try {
    const body = res.locals.validatedBody as RegisterInput;
    res.status(201).json(await authService.register(body));
  } catch (err) {
    next(err);
  }
});

// Password login — identifier may be the email or the mobile.
authRouter.post('/login', validateBody(passwordLoginSchema), async (_req, res, next) => {
  try {
    const { identifier, password } = res.locals.validatedBody as PasswordLogin;
    res.json(await authService.loginWithPassword(identifier, password));
  } catch (err) {
    next(err);
  }
});

// Send / resend the email verification code (to the signed-in user's email).
authRouter.post('/email/send', requireAuth, async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    res.json(await authService.sendEmailVerification(auth.sub));
  } catch (err) {
    next(err);
  }
});

// Verify the email with the emailed code.
authRouter.post('/email/verify', requireAuth, validateBody(verifyCodeSchema), async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    const { code } = res.locals.validatedBody as VerifyCode;
    res.json({ user: await authService.verifyEmail(auth.sub, code) });
  } catch (err) {
    next(err);
  }
});

// Send / resend the mobile verification code (to the signed-in user's mobile).
authRouter.post('/mobile/send', requireAuth, async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    res.json(await authService.sendMobileVerification(auth.sub));
  } catch (err) {
    next(err);
  }
});

// Verify the mobile with the SMS code.
authRouter.post('/mobile/verify', requireAuth, validateBody(verifyCodeSchema), async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    const { code } = res.locals.validatedBody as VerifyCode;
    res.json({ user: await authService.verifyMobile(auth.sub, code) });
  } catch (err) {
    next(err);
  }
});

// Create a staff account (admin/catalog/ops) — authorised by the setup secret
// key, not a session. Audited. Disabled when ADMIN_SETUP_KEY is unset.
authRouter.post('/staff-signup', validateBody(staffSignupSchema), async (_req, res, next) => {
  try {
    const body = res.locals.validatedBody as StaffSignup;
    const user = await authService.createStaffWithKey(body);
    await writeAudit({
      actorId: user.id,
      action: 'staff.signup_via_key',
      target: user.mobile ?? user.email ?? user.id,
      meta: { role: body.role },
    });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

// Google sign-in via ID token from the web client.
authRouter.post('/google', validateBody(googleLoginSchema), async (_req, res, next) => {
  try {
    const { idToken } = res.locals.validatedBody as GoogleLogin;
    res.json(await authService.googleLogin(idToken));
  } catch (err) {
    next(err);
  }
});

// Rotate refresh token → new access + refresh pair.
authRouter.post('/refresh', validateBody(refreshSchema), async (_req, res, next) => {
  try {
    const { refreshToken } = res.locals.validatedBody as RefreshRequest;
    res.json(await authService.rotateRefreshToken(refreshToken));
  } catch (err) {
    next(err);
  }
});

// Revoke a refresh token (idempotent).
authRouter.post('/logout', validateBody(refreshSchema), async (_req, res, next) => {
  try {
    const { refreshToken } = res.locals.validatedBody as RefreshRequest;
    await authService.logout(refreshToken);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// Protected: current user.
authRouter.get('/me', requireAuth, async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    res.json({ user: await authService.getUserDto(auth.sub) });
  } catch (err) {
    next(err);
  }
});
