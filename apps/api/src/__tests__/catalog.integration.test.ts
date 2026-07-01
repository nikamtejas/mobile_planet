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

const csv = [
  'slug,title,description,brandSlug,condition,is5g,tags,color,ramGb,storageGb,mrp,price,stock,sku',
  'csv-phone-1,CSV Phone One,Imported phone,testbrand,new,true,"csv,test",Black,8,128,2000000,1500000,10,CSVP1-8-128',
  'csv-phone-1,CSV Phone One,Imported phone,testbrand,new,true,"csv,test",Blue,8,256,2200000,1700000,5,CSVP1-8-256',
  'csv-bad,CSV Bad,Bad row,testbrand,new,true,,Red,8,128,1000000,1500000,3,CSVBAD-8-128', // price > mrp
].join('\n');

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000001', roles: ['admin'] });
  const customer = await UserModel.create({ mobile: '+919800000002', roles: ['customer'] });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });
  customerToken = signAccessToken({ sub: customer.id, roles: ['customer'] });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('catalog admin + public', () => {
  it('RBAC: customer cannot create a brand (403); admin can (201)', async () => {
    const denied = await request(app)
      .post('/api/admin/catalog/brands')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Test Brand', slug: 'testbrand' });
    expect(denied.status).toBe(403);

    const created = await request(app)
      .post('/api/admin/catalog/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Test Brand', slug: 'testbrand', country: 'India' });
    expect(created.status).toBe(201);
  });

  it('CSV import returns a row error report (207 partial)', async () => {
    const res = await request(app)
      .post('/api/admin/catalog/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csv), 'products.csv');

    expect(res.status).toBe(207);
    expect(res.body.data.importedProducts).toBe(1);
    expect(res.body.data.importedVariants).toBe(2);
    expect(res.body.data.failedRows).toBe(1);
    expect(res.body.data.errors[0].row).toBe(4); // the price > mrp row
  });

  it('imported product appears in the public list with aggregated from-price', async () => {
    const res = await request(app).get('/api/products?brand=testbrand');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(1);
    const card = res.body.data[0];
    expect(card.slug).toBe('csv-phone-1');
    expect(card.price).toBe(1500000); // min variant price
    expect(card.discountPct).toBe(25); // (2000000-1500000)/2000000
  });

  it('product detail returns variants + ram/storage options', async () => {
    const res = await request(app).get('/api/products/csv-phone-1');
    expect(res.status).toBe(200);
    expect(res.body.data.variants).toHaveLength(2);
    expect(res.body.data.storageOptions).toEqual([128, 256]);
  });

  it('422 on invalid list query', async () => {
    const res = await request(app).get('/api/products?limit=9999');
    expect(res.status).toBe(422);
  });

  it('typeahead finds the imported product', async () => {
    const res = await request(app).get('/api/search/typeahead?q=CSV Phone');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].slug).toBe('csv-phone-1');
  });
});
