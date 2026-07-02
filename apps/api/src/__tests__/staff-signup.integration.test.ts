import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { UserModel } from '../models/user.model';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

const KEY = 'test_setup_key_123456'; // matches vitest.integration.config.ts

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

describe('staff signup via setup secret key', () => {
  const body = {
    secretKey: KEY,
    name: 'New Admin',
    email: 'newadmin@example.com',
    mobile: '9811112222',
    password: 'secret123',
    role: 'admin' as const,
  };

  it('rejects a wrong secret key with 401', async () => {
    const res = await request(app)
      .post('/api/auth/staff-signup')
      .send({ ...body, secretKey: 'wrong-key' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('BAD_SETUP_KEY');
  });

  it('rejects an invalid role with 422', async () => {
    const res = await request(app)
      .post('/api/auth/staff-signup')
      .send({ ...body, role: 'customer' });
    expect(res.status).toBe(422);
  });

  it('creates an admin with the correct key (pre-verified)', async () => {
    const res = await request(app).post('/api/auth/staff-signup').send(body);
    expect(res.status).toBe(201);
    expect(res.body.user.roles).toContain('admin');
    expect(res.body.user.mobileVerified).toBe(true);
    expect(res.body.user.emailVerified).toBe(true);
  });

  it('the new admin can log in with password and use an admin API', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: body.email, password: body.password });
    expect(login.status).toBe(200);

    const admin = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(admin.status).toBe(200);
  });

  it('adds a role to an existing account without touching its password', async () => {
    await UserModel.create({
      name: 'Existing Customer',
      mobile: '+919833334444',
      roles: ['customer'],
    });
    const res = await request(app)
      .post('/api/auth/staff-signup')
      .send({ ...body, email: 'other@example.com', mobile: '9833334444', role: 'ops' });
    expect(res.status).toBe(201);
    expect(res.body.user.roles).toEqual(expect.arrayContaining(['customer', 'ops']));

    const doc = await UserModel.findOne({ mobile: '+919833334444' }).lean();
    expect(doc?.passwordHash).toBeUndefined(); // password not set/overwritten
  });
});
