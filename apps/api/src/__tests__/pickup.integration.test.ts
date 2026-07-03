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
let nearStoreId = '';
let farStoreId = '';

const SKU = 'PICK-8-128';
const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  `pickup-phone,Pickup Phone,A phone,pbrand,new,true,"test",Black,8,128,2000000,1500000,10,${SKU}`,
].join('\n');

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000201', roles: ['admin'] });
  const customer = await UserModel.create({
    name: 'Pickup Customer',
    mobile: '+919800000202',
    roles: ['customer'],
  });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });

  // Catalog: brand + one product/variant.
  await request(app)
    .post('/api/admin/catalog/brands')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Pickup Brand', slug: 'pbrand' });
  await request(app)
    .post('/api/admin/catalog/products/import')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'products.csv');

  // Two stores: one in the customer's pincode (with stock), one far away (no stock).
  const near = await request(app)
    .post('/api/admin/stores')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'MP Pune', address: 'FC Road', city: 'Pune', state: 'Maharashtra', pincode: '411001', lat: 18.5, lng: 73.8 });
  nearStoreId = near.body.data.id;
  const far = await request(app)
    .post('/api/admin/stores')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'MP Bengaluru', address: '100 Ft Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9, lng: 77.6 });
  farStoreId = far.body.data.id;

  // Only the near store holds shelf stock (3 units).
  await request(app)
    .put(`/api/admin/stores/${nearStoreId}/stock`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ sku: SKU, stock: 3 });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('in-store pickup: finder → appointment → order → stock', () => {
  it('finds stores by pincode, ranked with the exact-pincode store first', async () => {
    const res = await request(app).get(`/api/stores/pickup?pincode=411001&skus=${SKU}`);
    expect(res.status).toBe(200);
    const { stores, slots } = res.body.data;
    expect(stores).toHaveLength(2);
    expect(stores[0].store.name).toBe('MP Pune'); // exact pincode ranks first
    expect(stores[0].available).toBe(true);
    expect(stores[1].store.name).toBe('MP Bengaluru');
    expect(stores[1].available).toBe(false);
    expect(stores[1].unavailableSkus).toContain(SKU);
    expect(slots.length).toBeGreaterThan(0); // appointment windows offered
  });

  it('rejects the finder without a valid pincode', async () => {
    const res = await request(app).get(`/api/stores/pickup?pincode=12&skus=${SKU}`);
    expect(res.status).toBe(422);
  });

  it('rejects an order with neither an address nor pickup details', async () => {
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ sku: SKU, qty: 1 });
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod' });
    expect(res.status).toBe(422);
  });

  it('rejects pickup at a store that has no shelf stock (409)', async () => {
    const slots = (await request(app).get(`/api/stores/pickup?pincode=411001&skus=${SKU}`)).body.data
      .slots as string[];
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod', pickup: { storeId: farStoreId, slot: slots[0] } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STORE_OUT_OF_STOCK');
  });

  it('places a pickup order with an appointment slot (no address needed)', async () => {
    const slots = (await request(app).get(`/api/stores/pickup?pincode=411001&skus=${SKU}`)).body.data
      .slots as string[];
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'cod', pickup: { storeId: nearStoreId, slot: slots[0] } });
    expect(res.status).toBe(201);
    const order = res.body.data;
    expect(order.fulfilment.mode).toBe('pickup');
    expect(order.fulfilment.storeName).toBe('MP Pune');
    expect(order.fulfilment.slot).toBe(slots[0]);
    // Billing address snapshots the store (intra-state GST for the store's state).
    expect(order.address.city).toBe('Pune');
    expect(order.address.pincode).toBe('411001');
    expect(order.status).toBe('confirmed'); // COD auto-confirms
  });

  it("decrements both the store's shelf stock and global stock", async () => {
    const stock = await request(app)
      .get(`/api/admin/stores/${nearStoreId}/stock`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stock.body.data.find((r: { sku: string }) => r.sku === SKU).stock).toBe(2); // 3 - 1

    const detail = await request(app).get('/api/products/pickup-phone');
    expect(detail.body.data.variants[0].stock).toBe(9); // 10 - 1
  });

  it('store finder reflects the reduced availability', async () => {
    const res = await request(app).get(`/api/stores/pickup?pincode=411001&skus=${SKU}`);
    expect(res.body.data.stores[0].available).toBe(true); // 2 units left
  });
});
