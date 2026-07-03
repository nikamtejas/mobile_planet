import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { UserModel } from '../models/user.model';
import { CouponModel } from '../models/coupon.model';
import { signAccessToken } from '../services/token.service';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;
let adminToken = '';
let customerToken = '';

const SKU = 'JRNY-8-128';
const PRICE = 1500000; // ₹15,000 in paise
const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  `journey-phone,Journey Phone,A great phone,jbrand,new,true,"flagship",Black,8,128,2000000,${PRICE},10,${SKU}`,
].join('\n');

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000101', roles: ['admin'] });
  const customer = await UserModel.create({
    name: 'Journey Customer',
    mobile: '+919800000102',
    email: 'journey@example.com',
    roles: ['customer'],
  });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });

  // Seed a brand + product (via admin CSV import) and a 10%-off coupon.
  await request(app)
    .post('/api/admin/catalog/brands')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Journey Brand', slug: 'jbrand', country: 'India' });
  await request(app)
    .post('/api/admin/catalog/products/import')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'products.csv');
  await CouponModel.create({ code: 'SAVE10', type: 'percent', value: 10, minCartAmount: 0, active: true });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('customer journey: search → cart → coupon → checkout (COD) → order → admin paid', () => {
  let addressId = '';
  let orderId = '';

  it('lists the product in browse/search', async () => {
    const res = await request(app).get('/api/products?brand=jbrand');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].slug).toBe('journey-phone');
    expect(res.body.data[0].price).toBe(PRICE);
  });

  it('finds it via typeahead search', async () => {
    const res = await request(app).get('/api/search/typeahead?q=Journey');
    expect(res.status).toBe(200);
    expect(res.body.data[0].slug).toBe('journey-phone');
  });

  it('returns the product detail with its variant', async () => {
    const res = await request(app).get('/api/products/journey-phone');
    expect(res.status).toBe(200);
    expect(res.body.data.variants).toHaveLength(1);
    expect(res.body.data.variants[0].sku).toBe(SKU);
  });

  it('adds the variant to the cart', async () => {
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ sku: SKU, qty: 1 });
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.totals.subtotal).toBe(PRICE);
  });

  it('applies a coupon and reflects the discount in the cart', async () => {
    const res = await request(app)
      .post('/api/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'SAVE10' });
    expect(res.status).toBe(200);
    expect(res.body.totals.couponCode).toBe('SAVE10');
    expect(res.body.totals.discount).toBe(PRICE * 0.1); // 10% = 150000
  });

  it('rejects an unknown coupon', async () => {
    const res = await request(app)
      .post('/api/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'NOPE999' });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('saves a delivery address', async () => {
    const res = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        name: 'Journey Customer',
        phone: '9800000102',
        line1: '1 Test Road',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
      });
    expect(res.status).toBe(201);
    addressId = res.body.data.id;
    expect(addressId).toBeTruthy();
  });

  it('places a COD order with the coupon applied', async () => {
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ addressId, paymentMethod: 'cod' });
    expect(res.status).toBe(201);
    const order = res.body.data;
    orderId = order.id;
    expect(order.items).toHaveLength(1);
    expect(order.items[0].sku).toBe(SKU);
    expect(order.totals.discount).toBe(PRICE * 0.1);
    expect(order.totals.couponCode).toBe('SAVE10');
    expect(order.paymentMethod).toBe('cod');
    expect(order.paymentStatus).toBe('pending');
    expect(order.status).toBe('confirmed'); // COD auto-confirms
  });

  it('empties the cart after ordering', async () => {
    const res = await request(app).get('/api/cart').set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
  });

  it('decrements stock after fulfilment', async () => {
    const res = await request(app).get('/api/products/journey-phone');
    expect(res.body.data.variants[0].stock).toBe(9); // 10 - 1
  });

  it('lets the customer fetch the order (own) and list orders', async () => {
    const one = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(one.status).toBe(200);
    expect(one.body.data.orderNo).toBeTruthy();

    const list = await request(app).get('/api/orders').set('Authorization', `Bearer ${customerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
  });

  it('lets an admin mark the COD order paid', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/mark-paid`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.paymentStatus).toBe('paid');
  });

  it('blocks a customer from the admin orders API (RBAC)', async () => {
    const res = await request(app).get('/api/admin/orders').set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(403);
  });
});
