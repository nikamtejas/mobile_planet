import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { UserModel } from '../models/user.model';
import { signAccessToken } from '../services/token.service';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;
let adminToken = '';
let customerToken = '';
let addressId = '';
let buybackId = '';

const NEW_SKU = 'BBNEW-8-128';
const OLD_SKU = 'BBOLD-8-128';
const OLD_VALUE = 500000; // ₹5,000 trade-in base price

const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  `bb-new-phone,BB New Phone,A phone,bbbrand,new,true,"test",Black,8,128,2000000,1500000,10,${NEW_SKU}`,
].join('\n');

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000401', roles: ['admin'] });
  const customer = await UserModel.create({
    name: 'Trade-in Customer',
    mobile: '+919800000402',
    roles: ['customer'],
  });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });

  // Catalog: the phone being bought.
  await request(app)
    .post('/api/admin/catalog/brands')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'BB Brand', slug: 'bbbrand' });
  await request(app)
    .post('/api/admin/catalog/products/import')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'products.csv');

  // Trade-in pricing for the customer's old phone.
  const detail = await request(app).get('/api/products/bb-new-phone');
  await request(app)
    .post('/api/admin/buyback/price-rules')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      sku: OLD_SKU,
      productId: detail.body.data.id,
      brandId: detail.body.data.brandRef.id,
      model: 'BB Old Phone',
      variant: '8/128',
      basePrice: OLD_VALUE,
      deductionRules: [],
      active: true,
    });

  const addr = await request(app)
    .post('/api/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      name: 'Trade-in Customer',
      phone: '+919800000402',
      line1: 'Flat 1, Lane 2',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
    });
  addressId = addr.body.data.id;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

const addToCart = () =>
  request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ sku: NEW_SKU, qty: 1 });

describe('trade-in credit: inspect first, deduct later', () => {
  it('creates an adjust-mode trade-in request (scheduled, not yet inspected)', async () => {
    const res = await request(app)
      .post('/api/buyback/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        sku: OLD_SKU,
        answers: {},
        payout: { mode: 'adjust' },
        fulfilment: { mode: 'dropoff', slot: 'Sat, 11 Jul · 11:00 AM' },
      });
    expect(res.status).toBe(201);
    buybackId = res.body.data.id;
    expect(res.body.data.status).toBe('scheduled'); // slot booked at creation
  });

  it('lists it at checkout as pending (visible, not yet money)', async () => {
    const res = await request(app)
      .get('/api/buyback/requests/applicable')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('scheduled');
  });

  it('refuses to deduct the credit before the device is inspected', async () => {
    await addToCart();
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod', addressId, buybackRequestId: buybackId });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BUYBACK_NOT_INSPECTED');
  });

  it('unlocks the credit once ops marks the device inspected', async () => {
    const upd = await request(app)
      .patch(`/api/admin/buyback/requests/${buybackId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'inspected' });
    expect(upd.status).toBe(200);

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod', addressId, buybackRequestId: buybackId });
    expect(res.status).toBe(201);
    expect(res.body.data.totals.buybackAdjustment).toBe(OLD_VALUE);
    expect(res.body.data.totals.total).toBeLessThan(1500000 + 1500000 * 0.2); // credit applied

    // The trade-in is consumed: marked adjusted and tied to the order.
    const bb = await request(app)
      .get(`/api/buyback/requests/${buybackId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(bb.body.data.status).toBe('adjusted');
    expect(bb.body.data.appliedToOrderId).toBeTruthy();
  });

  it('cannot be applied twice', async () => {
    await addToCart();
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod', addressId, buybackRequestId: buybackId });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BUYBACK_ALREADY_USED');
  });
});
