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

describe('password auth (register + login + email/mobile verification)', () => {
  const person = {
    name: 'Alice Kumar',
    email: 'alice@example.com',
    mobile: '9812345678',
    password: 'secret123',
  };
  let accessToken = '';
  let devEmailCode = '';
  let devMobileCode = '';

  it('rejects a weak/invalid registration with 422', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', mobile: '123', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.fieldErrors.email).toBeTruthy();
    expect(res.body.error.details.fieldErrors.password).toBeTruthy();
    expect(res.body.error.details.fieldErrors.mobile).toBeTruthy();
  });

  it('registers a user, issues tokens, and surfaces dev codes for both channels', async () => {
    const res = await request(app).post('/api/auth/register').send(person);
    expect(res.status).toBe(201);
    accessToken = res.body.accessToken;
    devEmailCode = res.body.devEmailCode;
    devMobileCode = res.body.devMobileCode;

    expect(accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user.name).toBe('Alice Kumar');
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.mobile).toBe('+919812345678');
    expect(res.body.user.roles).toContain('customer');
    // Both channels start unverified.
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.body.user.mobileVerified).toBe(false);
    expect(devEmailCode).toMatch(/^\d{6}$/);
    expect(devMobileCode).toMatch(/^\d{6}$/);
  });

  it('never returns the password hash on the user DTO', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();
  });

  it('rejects a duplicate registration with 409', async () => {
    const res = await request(app).post('/api/auth/register').send(person);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ACCOUNT_EXISTS');
  });

  it('rejects login with a wrong password (401, generic message)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: person.email, password: 'wrongpass9' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('logs in with email + password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: person.email, password: person.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe(person.email);
  });

  it('logs in with mobile + password too', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: person.mobile, password: person.password });
    expect(res.status).toBe(200);
    expect(res.body.user.mobile).toBe('+919812345678');
  });

  it('blocks a resend while the cooldown is active (429)', async () => {
    const res = await request(app)
      .post('/api/auth/email/send')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('EMAIL_OTP_COOLDOWN');
  });

  it('requires auth to verify a channel (401 without a token)', async () => {
    const res = await request(app).post('/api/auth/email/verify').send({ code: devEmailCode });
    expect(res.status).toBe(401);
  });

  it('rejects a wrong email code with 401', async () => {
    const res = await request(app)
      .post('/api/auth/email/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: '000000' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('EMAIL_OTP_INVALID');
  });

  it('verifies the email with the emailed code', async () => {
    const res = await request(app)
      .post('/api/auth/email/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: devEmailCode });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);
  });

  it('verifies the mobile with the SMS code', async () => {
    const res = await request(app)
      .post('/api/auth/mobile/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: devMobileCode });
    expect(res.status).toBe(200);
    expect(res.body.user.mobileVerified).toBe(true);
  });

  it('reports "already verified" on a second email verification attempt', async () => {
    const res = await request(app)
      .post('/api/auth/email/send')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_VERIFIED');
  });
});
