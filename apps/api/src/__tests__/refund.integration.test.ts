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
let storeId = '';
let addressId = '';

const SKU = 'RFND-8-128';
const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  `refund-phone,Refund Phone,A phone,rbrand,new,true,"test",Black,8,128,2000000,1500000,20,${SKU}`,
].join('\n');

/** COD checkout: add one unit to the cart and place the order (auto-confirms). */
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

/** Deliver a COD order — which also settles the cash (paymentStatus paid). */
async function markDelivered(orderId: string): Promise<void> {
  const res = await request(app)
    .patch(`/api/admin/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'delivered' });
  expect(res.status).toBe(200);
  expect(res.body.data.paymentStatus).toBe('paid');
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000301', roles: ['admin'] });
  const customer = await UserModel.create({
    name: 'Refund Customer',
    mobile: '+919800000302',
    roles: ['customer'],
  });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });

  await request(app)
    .post('/api/admin/catalog/brands')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Refund Brand', slug: 'rbrand' });
  await request(app)
    .post('/api/admin/catalog/products/import')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'products.csv');

  const store = await request(app)
    .post('/api/admin/stores')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'MP Mumbai', address: 'Linking Road', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', lat: 19.06, lng: 72.83 });
  storeId = store.body.data.id;

  const address = await request(app)
    .post('/api/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ name: 'Refund Customer', phone: '9800000302', line1: '1 Test Lane', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' });
  addressId = address.body.data.id;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('return → store drop-off → receive → refund lifecycle (COD)', () => {
  let orderId = '';
  let refundId = '';
  let slot = '';

  it('offers drop-off options: stores + appointment slots', async () => {
    const res = await request(app).get('/api/stores/dropoff-options');
    expect(res.status).toBe(200);
    expect(res.body.data.stores.length).toBeGreaterThan(0);
    expect(res.body.data.slots.length).toBeGreaterThan(0);
    slot = res.body.data.slots[0];
  });

  it('rejects a drop-off return without a store and slot (422)', async () => {
    orderId = await placeCodOrder();
    await markDelivered(orderId);
    const res = await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Battery drains fast', method: 'dropoff' });
    expect(res.status).toBe(422);
  });

  it('books a store drop-off return for a refund', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Battery drains fast', method: 'dropoff', storeId, slot });
    expect(res.status).toBe(201);
    const rr = res.body.data.returnRequest;
    expect(rr.status).toBe('requested');
    expect(rr.method).toBe('dropoff');
    expect(rr.storeName).toBe('MP Mumbai');
    expect(rr.dropSlot).toBe(slot);
  });

  it('blocks a duplicate return request (409)', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Battery drains fast' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RETURN_EXISTS');
  });

  it('appears in the ops refund queue under "requested"', async () => {
    const res = await request(app)
      .get('/api/admin/orders/refunds?stage=requested')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.some((o: { id: string }) => o.id === orderId)).toBe(true);
    expect(res.body.summary.pendingReturns).toBeGreaterThanOrEqual(1);
  });

  it('approval alone moves it to awaiting item — no money moves yet', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve' });
    expect(res.status).toBe(200);
    expect(res.body.data.returnRequest.status).toBe('approved');
    expect(res.body.data.refunds).toBeUndefined();
    expect(res.body.data.paymentStatus).toBe('paid');

    const queue = await request(app)
      .get('/api/admin/orders/refunds?stage=awaiting_item')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(queue.body.data.some((o: { id: string }) => o.id === orderId)).toBe(true);
  });

  it('receiving the item initiates the refund (manual payout for COD)', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return/received`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const order = res.body.data;
    expect(order.returnRequest.status).toBe('received');
    expect(order.returnRequest.receivedAt).toBeDefined();
    expect(order.refunds).toHaveLength(1);
    const rec = order.refunds[0];
    expect(rec.gateway).toBe('manual');
    expect(rec.status).toBe('initiated');
    expect(rec.amount).toBe(order.totals.total);
    expect(rec.expectedBy).toBeDefined();
    expect(order.refund.status).toBe('full');
    expect(order.paymentStatus).toBe('refunded');
    refundId = rec.refundId;
  });

  it('customer sees the tracked refund on their order', async () => {
    const res = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.refunds[0].status).toBe('initiated');
  });

  it('ops completes the manual payout (idempotence guarded)', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/refunds/${refundId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.refunds[0].status).toBe('completed');
    expect(res.body.data.refunds[0].completedAt).toBeDefined();

    const again = await request(app)
      .post(`/api/admin/orders/${orderId}/refunds/${refundId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(again.status).toBe(409);
  });

  it('cannot mark an already-received return received again (409)', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return/received`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RETURN_NOT_APPROVED');
  });
});

describe('exchange returns issue store credit on receipt', () => {
  it('approve → receive issues the coupon and closes the money trail', async () => {
    const orderId = await placeCodOrder();
    await markDelivered(orderId);
    await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'exchange', reason: 'Want a bigger screen', method: 'pickup' });
    await request(app)
      .post(`/api/admin/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve' });

    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return/received`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const order = res.body.data;
    expect(order.returnRequest.creditCouponCode).toMatch(/^RB-/);
    expect(order.refunds[0].gateway).toBe('store_credit');
    expect(order.refunds[0].status).toBe('completed');
    expect(order.paymentStatus).toBe('refunded');
  });
});

describe('cancellation auto-refund', () => {
  it('cancelling a paid order initiates a full refund automatically', async () => {
    const orderId = await placeCodOrder();
    await request(app)
      .post(`/api/admin/orders/${orderId}/mark-paid`)
      .set('Authorization', `Bearer ${adminToken}`);

    const res = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'cancelled' });
    expect(res.status).toBe(200);
    const order = res.body.data;
    expect(order.status).toBe('cancelled');
    expect(order.refund.status).toBe('full');
    expect(order.refunds[0].reason).toBe('Order cancelled');
    expect(order.paymentStatus).toBe('refunded');
  });
});

describe('return pickup tracking (courier agent)', () => {
  let orderId = '';

  it('approving a pickup return auto-books the reverse pickup', async () => {
    orderId = await placeCodOrder();
    await markDelivered(orderId);
    await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Speaker crackles', method: 'pickup' });

    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve' });
    expect(res.status).toBe(200);
    const pickup = res.body.data.returnRequest.pickup;
    expect(pickup.carrier).toBe('internal');
    expect(pickup.trackingId).toMatch(/^PU-/);
    expect(pickup.status).toBe('scheduled');
    expect(pickup.expectedAt).toBeDefined();
    expect(pickup.events).toHaveLength(1);
  });

  it('ops assigns an agent, then marks it out for pickup with a location', async () => {
    const assign = await request(app)
      .patch(`/api/admin/orders/${orderId}/return/pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'agent_assigned', agentName: 'Ramesh Kumar', agentPhone: '9820012345' });
    expect(assign.status).toBe(200);
    expect(assign.body.data.returnRequest.pickup.agentName).toBe('Ramesh Kumar');

    const out = await request(app)
      .patch(`/api/admin/orders/${orderId}/return/pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'out_for_pickup', location: 'Andheri West' });
    expect(out.status).toBe(200);
    const p = out.body.data.returnRequest.pickup;
    expect(p.status).toBe('out_for_pickup');
    expect(p.lastLocation).toBe('Andheri West');
    expect(p.events).toHaveLength(3); // scheduled → agent_assigned → out_for_pickup
  });

  it('customer sees the live pickup state on their order', async () => {
    const res = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    const p = res.body.data.returnRequest.pickup;
    expect(p.status).toBe('out_for_pickup');
    expect(p.agentName).toBe('Ramesh Kumar');
    expect(p.lastLocation).toBe('Andheri West');
  });

  it('picked up locks the pickup; receiving then releases the refund', async () => {
    const picked = await request(app)
      .patch(`/api/admin/orders/${orderId}/return/pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'picked_up' });
    expect(picked.status).toBe(200);

    const locked = await request(app)
      .patch(`/api/admin/orders/${orderId}/return/pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'out_for_pickup', location: 'anywhere' });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('PICKUP_CLOSED');

    const received = await request(app)
      .post(`/api/admin/orders/${orderId}/return/received`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(received.status).toBe(200);
    expect(received.body.data.refunds[0].status).toBe('initiated');
  });

  it('drop-off returns have no pickup to update (409)', async () => {
    const dropId = await placeCodOrder();
    await markDelivered(dropId);
    const slots = (await request(app).get('/api/stores/dropoff-options')).body.data.slots as string[];
    await request(app)
      .post(`/api/orders/${dropId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Camera blurry', method: 'dropoff', storeId, slot: slots[0] });

    const res = await request(app)
      .patch(`/api/admin/orders/${dropId}/return/pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'picked_up' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_PICKUP');
  });
});

describe('catalog store availability (per-SKU shelf stock)', () => {
  it('lists a SKU across all stores and feeds the pickup finder', async () => {
    const before = await request(app)
      .get(`/api/admin/stores/stock?sku=${SKU}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(before.status).toBe(200);
    expect(before.body.data).toHaveLength(1); // one store seeded
    expect(before.body.data[0].stock).toBe(0);

    await request(app)
      .put(`/api/admin/stores/${storeId}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sku: SKU, stock: 4 });

    const after = await request(app)
      .get(`/api/admin/stores/stock?sku=${SKU}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(after.body.data[0].store.name).toBe('MP Mumbai');
    expect(after.body.data[0].stock).toBe(4);

    // The customer-facing store-pickup finder now shows it available there.
    const finder = await request(app).get(`/api/stores/pickup?pincode=400050&skus=${SKU}`);
    expect(finder.body.data.stores[0].store.name).toBe('MP Mumbai');
    expect(finder.body.data.stores[0].available).toBe(true);
  });
});

describe('direct admin refunds', () => {
  it('supports partial refunds and enforces the refundable balance', async () => {
    const orderId = await placeCodOrder();
    await markDelivered(orderId);

    const partial = await request(app)
      .post(`/api/admin/orders/${orderId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 100000, reason: 'Goodwill for late delivery' });
    expect(partial.status).toBe(200);
    expect(partial.body.data.refund.status).toBe('partial');
    expect(partial.body.data.refunds[0].status).toBe('initiated');

    const tooMuch = await request(app)
      .post(`/api/admin/orders/${orderId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 99999999 });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.error.code).toBe('INVALID_REFUND_AMOUNT');
  });
});

describe('COD refund pays out via RazorpayX once the customer adds UPI/bank details', () => {
  let orderId = '';
  let payoutRefundId = '';

  it('rejects payout details on an order with no refund pending (409)', async () => {
    orderId = await placeCodOrder();
    await markDelivered(orderId);
    const res = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ mode: 'upi', upiId: 'refund.customer@okbank' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_PAYOUT_PENDING');
  });

  it('validates the destination (bad UPI id / bad IFSC → 422)', async () => {
    await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'refund', reason: 'Speaker crackles at volume', method: 'pickup' });
    await request(app)
      .post(`/api/admin/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve' });

    const badUpi = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ mode: 'upi', upiId: 'not a upi id' });
    expect(badUpi.status).toBe(422);

    const badIfsc = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        mode: 'bank',
        accountHolder: 'Refund Customer',
        accountNumber: '123456789012',
        ifsc: 'BADIFSC',
      });
    expect(badIfsc.status).toBe(422);
  });

  it('masks the bank account for the customer, full for admin', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        mode: 'bank',
        accountHolder: 'Refund Customer',
        accountNumber: '123456789012',
        ifsc: 'HDFC0001234',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.refundDestination.accountNumber).toBe('••••9012');
    expect(res.body.data.refundDestination.ifsc).toBe('HDFC0001234');

    const adminView = await request(app)
      .get(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminView.body.data.refundDestination.accountNumber).toBe('123456789012');
  });

  it('lets the customer switch to UPI while no payout has left', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ mode: 'upi', upiId: 'refund.customer@okbank' });
    expect(res.status).toBe(200);
    expect(res.body.data.refundDestination.mode).toBe('upi');
    expect(res.body.data.refundDestination.upiId).toBe('refund.customer@okbank');
  });

  it('receiving the item pays out through RazorpayX (not manual)', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/return/received`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const rec = res.body.data.refunds[0];
    expect(rec.gateway).toBe('razorpayx');
    expect(rec.status).toBe('processing');
    expect(rec.refundId).toMatch(/^pout_test_/);
    expect(res.body.data.paymentStatus).toBe('refunded');
    payoutRefundId = rec.refundId;
  });

  it('blocks changing the destination once the payout is in flight (409)', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/refund-destination`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ mode: 'upi', upiId: 'other@okbank' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PAYOUT_IN_FLIGHT');
  });

  it('payouts cannot be completed manually — only via "Check status" (409)', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/refunds/${payoutRefundId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('GATEWAY_REFUND');
  });

  it('"Check status" completes the payout from the gateway state', async () => {
    const res = await request(app)
      .post(`/api/admin/orders/${orderId}/refunds/${payoutRefundId}/sync`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.refunds[0].status).toBe('completed');
    expect(res.body.data.refunds[0].completedAt).toBeDefined();
  });
});
