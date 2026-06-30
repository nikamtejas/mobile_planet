import { Router } from 'express';
import {
  googleLoginSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshSchema,
} from '@mobile-planet/types';
import type {
  GoogleLogin,
  OtpRequest,
  OtpVerify,
  RefreshRequest,
} from '@mobile-planet/types';
import { validateBody } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import type { AccessTokenPayload } from '../services/token.service';
import * as authService from '../services/auth.service';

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
