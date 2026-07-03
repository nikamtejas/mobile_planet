import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('auth flow (register + OTP login + JWT + refresh rotation + RBAC)', () => {
  const person = {
    name: 'Test User',
    email: 'test@example.com',
    mobile: '9876543210',
    password: 'secret123',
  };
  let accessToken = '';
  let refreshToken = '';
  let devMobileCode = '';

  it('returns 422 with zod messages on invalid input', async () => {
    const res = await request(app).post('/api/auth/otp/request').send({ mobile: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.fieldErrors.mobile).toBeTruthy();
  });

  it('rejects OTP login for an unregistered mobile (must sign up first)', async () => {
    const res = await request(app).post('/api/auth/otp/request').send({ mobile: person.mobile });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_REGISTERED');
  });

  it('registers with name + email + mobile + password and returns tokens', async () => {
    const res = await request(app).post('/api/auth/register').send(person);
    expect(res.status).toBe(201);
    accessToken = res.body.accessToken;
    refreshToken = res.body.refreshToken;
    devMobileCode = res.body.devMobileCode;
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(res.body.user.mobile).toBe('+919876543210');
    expect(res.body.user.roles).toContain('customer');
    expect(devMobileCode).toMatch(/^\d{6}$/);
  });

  it('logs in via OTP once the mobile is registered', async () => {
    // Reuse the OTP registration dispatched (avoids the resend cooldown).
    const verified = await request(app)
      .post('/api/auth/otp/verify')
      .send({ mobile: person.mobile, code: devMobileCode });
    expect(verified.status).toBe(200);
    expect(verified.body.accessToken).toBeTruthy();
    expect(verified.body.user.mobile).toBe('+919876543210');
    expect(verified.body.user.mobileVerified).toBe(true);
  });

  it('rejects a wrong OTP with 401', async () => {
    // A second registered account gives a fresh active OTP to test against.
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Two', email: 'two@example.com', mobile: '9000000001', password: 'secret123' });
    expect(reg.status).toBe(201);
    const res = await request(app)
      .post('/api/auth/otp/verify')
      .send({ mobile: '9000000001', code: '000000' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('OTP_INVALID');
  });

  it('allows a protected route with a valid access token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.mobile).toBe('+919876543210');
  });

  it('blocks the protected route without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(refreshToken);

    // Reusing the old (now revoked) token must fail.
    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_REUSE_DETECTED');
  });

  it('enforces RBAC: a customer cannot hit an admin route', async () => {
    const res = await request(app)
      .get('/api/admin/ping')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('returns 503 for Google login when not configured', async () => {
    const res = await request(app).post('/api/auth/google').send({ idToken: 'dummy' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('GOOGLE_NOT_CONFIGURED');
  });
});
