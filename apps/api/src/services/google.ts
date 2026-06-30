import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { ApiError } from '../utils/errors';

export interface GoogleProfile {
  googleId: string;
  email: string | undefined;
  name: string | undefined;
  picture: string | undefined;
  emailVerified: boolean;
}

const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);

/** Verify a Google ID token (from the web client) and return the profile. */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(503, 'GOOGLE_NOT_CONFIGURED', 'Google login is not configured');
  }
  const ticket = await client.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.sub) {
    throw new ApiError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid Google token');
  }
  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name,
    picture: payload.picture,
    emailVerified: payload.email_verified ?? false,
  };
}
