import fs from 'node:fs';
import path from 'node:path';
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

// The shipped sample files in <repo>/csv — importing them is part of the test,
// so the samples can never drift out of sync with the import schema.
const SAMPLES = path.resolve(__dirname, '../../../../csv');

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
  app = createApp();

  const admin = await UserModel.create({ mobile: '+919800000401', roles: ['admin'] });
  adminToken = signAccessToken({ sub: admin.id, roles: ['admin'] });

  // Brands + categories the samples reference.
  for (const b of [
    { name: 'Samsung', slug: 'samsung' },
    { name: 'Xiaomi', slug: 'xiaomi' },
    { name: 'OnePlus', slug: 'oneplus' },
    { name: 'Apple', slug: 'apple' },
  ]) {
    await request(app)
      .post('/api/admin/catalog/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(b);
  }
  for (const c of [
    { name: 'Mid-range', slug: 'mid-range' },
    { name: 'Premium', slug: 'premium' },
    { name: 'Flagship', slug: 'flagship' },
  ]) {
    await request(app)
      .post('/api/admin/catalog/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(c);
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('bulk import: shipped sample files (CSV + Excel) with specifications', () => {
  it('imports csv/products-sample.csv with zero failed rows', async () => {
    const res = await request(app)
      .post('/api/admin/catalog/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', path.join(SAMPLES, 'products-sample.csv'));
    expect(res.status).toBe(200);
    expect(res.body.data.failedRows).toBe(0);
    expect(res.body.data.importedProducts).toBe(3);
    expect(res.body.data.importedVariants).toBe(8);
  });

  it('lands the spec columns on the product detail (PDP/compare data)', async () => {
    const res = await request(app).get('/api/products/redmi-note-13-pro');
    expect(res.status).toBe(200);
    const specs = res.body.data.specs;
    expect(specs.processor).toBe('Snapdragon 7s Gen 2');
    expect(specs.batteryMah).toBe(5100);
    expect(specs.chargingW).toBe(67);
    expect(specs.refreshRateHz).toBe(120);
    expect(specs.rearCamera).toBe('200MP + 8MP + 2MP');
    expect(specs.expandableStorage).toBe(true);
    expect(specs.nfc).toBe(true);
  });

  it('imports csv/refurb-products-sample.csv with grade, warranty and check report', async () => {
    const res = await request(app)
      .post('/api/admin/catalog/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', path.join(SAMPLES, 'refurb-products-sample.csv'));
    expect(res.status).toBe(200);
    expect(res.body.data.failedRows).toBe(0);
    expect(res.body.data.importedProducts).toBe(2);
    expect(res.body.data.importedVariants).toBe(4);

    const detail = await request(app).get('/api/products/refurb-iphone-13');
    expect(detail.body.data.condition).toBe('refurbished');
    expect(detail.body.data.refurb.grade).toBe('A');
    expect(detail.body.data.refurb.warrantyDays).toBe(365);
    expect(detail.body.data.refurb.checkReport).toContain('battery health 92%');
    expect(detail.body.data.specs.processor).toBe('Apple A15 Bionic');
    expect(detail.body.data.specs.os).toBe('iOS 17');
  });

  it('imports csv/products-sample.xlsx through the Excel path (idempotent upsert)', async () => {
    const buffer = fs.readFileSync(path.join(SAMPLES, 'products-sample.xlsx'));
    const res = await request(app)
      .post('/api/admin/catalog/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', buffer, 'products-sample.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.data.failedRows).toBe(0);
    expect(res.body.data.importedProducts).toBe(3);
    expect(res.body.data.importedVariants).toBe(8);

    // Same slugs/SKUs as the CSV → updated in place, not duplicated.
    const list = await request(app).get('/api/products?limit=50');
    const slugs = (list.body.data as { slug: string }[]).map((p) => p.slug);
    expect(slugs.filter((s) => s === 'samsung-galaxy-s24')).toHaveLength(1);

    // Specs survive the Excel round-trip (numbers, booleans, unicode ×).
    const detail = await request(app).get('/api/products/samsung-galaxy-s24');
    expect(detail.body.data.specs.processor).toBe('Exynos 2400');
    expect(detail.body.data.specs.batteryMah).toBe(4000);
    expect(detail.body.data.specs.displaySizeInch).toBe(6.2);
    expect(detail.body.data.specs.resolution).toBe('1080 × 2340');
    expect(detail.body.data.specs.expandableStorage).toBe(false);
  });

  it('rejects a garbage Excel file with a clear error', async () => {
    const res = await request(app)
      .post('/api/admin/catalog/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('not a real workbook'), 'broken.xlsx');
    expect([200, 422]).toContain(res.status);
    // Either the parser rejects it (422) or it yields zero usable rows.
    if (res.status === 200) {
      expect(res.body.data.importedProducts).toBe(0);
    } else {
      expect(res.body.error.code).toBe('EXCEL_PARSE_ERROR');
    }
  });
});
