import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { UserModel } from '../models/user.model';
import { OrderModel } from '../models/order.model';
import { signAccessToken } from '../services/token.service';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;
let adminToken = '';
let customerToken = '';
let addressId = '';

const SKU = 'DLVR-8-128';
const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  `delivery-phone,Delivery Phone,A phone,dbrand,new,true,"test",Black,8,128,2000000,1500000,20,${SKU}`,
].join('\n');

async function placeCodOrder(): Promise<string> {
  await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ sku: SKU, qty: 1 });
  const res = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'cod', addressId });
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

/** The customer's own view of the order (carries the delivery OTP). */
async function customerOrder(orderId: string) {
  const res = await request(app)
    .get(`/api/orders/${orderId}`)
    .set('Authorization', `Bearer ${customerToken}`);
  expect(res.status).toBe(200);
  return res.body.data;
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000401', roles: ['admin'] });
  const customer = await UserModel.create({
    name: 'Delivery Customer',
    mobile: '+919800000402',
    roles: ['customer'],
  });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });

  await request(app)
    .post('/api/admin/catalog/brands')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Delivery Brand', slug: 'dbrand' });
  await request(app)
    .post('/api/admin/catalog/products/import')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'products.csv');

  const address = await request(app)
    .post('/api/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      name: 'Delivery Customer',
      phone: '9800000402',
      line1: '2 Test Lane',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
    });
  addressId = address.body.data.id;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('shipment lifecycle: shipped → agent → OTP-verified delivery (COD)', () => {
  let orderId = '';
  let otp = '';

  it('promises a delivery date at checkout', async () => {
    orderId = await placeCodOrder();
    const order = await customerOrder(orderId);
    expect(order.promisedAt).toBeDefined();
    expect(new Date(order.promisedAt).getTime()).toBeGreaterThan(Date.now());
    expect(order.shipment).toBeUndefined();
  });

  it('moving the order to shipped auto-books the shipment with tracking + EDD', async () => {
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shipped' });
    expect(res.status).toBe(200);
    const sh = res.body.data.shipment;
    expect(sh).toBeDefined();
    expect(sh.trackingId).toMatch(/^SH-/);
    expect(sh.status).toBe('booked');
    expect(sh.expectedAt).toBeDefined();
    expect(sh.events).toHaveLength(1);
    // Admin responses never carry the handover OTP.
    expect(sh.otp).toBeUndefined();
  });

  it('the customer sees the delivery OTP; admin does not', async () => {
    const order = await customerOrder(orderId);
    expect(order.shipment.otp).toMatch(/^\d{4}$/);
    otp = order.shipment.otp;
  });

  it('tracks agent assignment and out-for-delivery with a location', async () => {
    await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ agentName: 'Ravi Kumar', agentPhone: '+919800000499' });
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'out_for_delivery', location: 'Koregaon Park hub' });
    expect(res.status).toBe(200);
    const sh = res.body.data.shipment;
    expect(sh.status).toBe('out_for_delivery');
    expect(sh.agentName).toBe('Ravi Kumar');
    expect(sh.lastLocation).toBe('Koregaon Park hub');
  });

  it('cannot move the shipment backwards (409)', async () => {
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'picked_up' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('rejects delivery with a wrong OTP (409)', async () => {
    const wrong = otp === '0000' ? '1111' : '0000';
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered', otp: wrong });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BAD_DELIVERY_OTP');
  });

  it('a failed attempt is logged and the shipment can re-attempt', async () => {
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'failed', note: 'Customer unavailable' });
    expect(res.status).toBe(200);
    expect(res.body.data.shipment.status).toBe('failed');
    expect(res.body.data.shipment.attempts).toBe(1);

    const retry = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'out_for_delivery' });
    expect(retry.status).toBe(200);
    expect(retry.body.data.shipment.status).toBe('out_for_delivery');
  });

  it('the right OTP delivers the order and settles COD at the doorstep', async () => {
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered', otp });
    expect(res.status).toBe(200);
    const order = res.body.data;
    expect(order.shipment.status).toBe('delivered');
    expect(order.shipment.deliveredAt).toBeDefined();
    expect(order.status).toBe('delivered');
    expect(order.paymentStatus).toBe('paid');
  });

  it('a delivered shipment cannot move again (409)', async () => {
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'failed' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SHIPMENT_DELIVERED');
  });
});

describe('edge cases', () => {
  it('orders with no shipment reject shipment updates (409)', async () => {
    const orderId = await placeCodOrder();
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'picked_up' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_SHIPMENT');
  });

  it('ops marking delivered from the dropdown closes the shipment trail too', async () => {
    const orderId = await placeCodOrder();
    await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shipped' });
    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered' });
    expect(res.status).toBe(200);
    expect(res.body.data.shipment.status).toBe('delivered');
    expect(res.body.data.paymentStatus).toBe('paid');
  });

  it('store-pickup orders never get a forward shipment', async () => {
    // Seed a pickup-mode order directly — the pickup checkout flow needs
    // store shelf stock, which is out of scope for this suite.
    const customer = await UserModel.findOne({ mobile: '+919800000402' });
    const order = await OrderModel.create({
      orderNo: 'MP-TEST-PICKUP1',
      userId: customer!._id,
      items: [
        {
          sku: SKU,
          productSlug: 'delivery-phone',
          title: 'Delivery Phone',
          brand: 'Delivery Brand',
          color: 'Black',
          ramGb: 8,
          storageGb: 128,
          unitPrice: 1500000,
          qty: 1,
          lineTotal: 1500000,
        },
      ],
      address: {
        name: 'Delivery Customer',
        phone: '9800000402',
        line1: 'MP Pune Store',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
      },
      fulfilment: { mode: 'pickup', storeName: 'MP Pune' },
      totals: {
        subtotal: 1500000,
        total: 1500000,
        taxableValue: 1271186,
        gst: 228814,
        gstRate: 18,
      },
      paymentMethod: 'cod',
      status: 'confirmed',
      timeline: [{ status: 'confirmed', at: new Date() }],
    });

    const res = await request(app)
      .patch(`/api/admin/orders/${String(order._id)}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shipped' });
    expect(res.status).toBe(200);
    expect(res.body.data.shipment).toBeUndefined();
  });
});
