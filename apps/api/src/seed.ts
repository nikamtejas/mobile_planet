import 'dotenv/config';
import { connectDb, disconnectDb } from './db/mongoose';
import { env } from './config/env';
import { normalizeMobile } from './utils/mobile';
import { recomputeAggregates } from './services/catalog.service';
import { UserModel } from './models/user.model';
import { BrandModel } from './models/brand.model';
import { CategoryModel } from './models/category.model';
import { ProductModel } from './models/product.model';
import { ProductVariantModel } from './models/product-variant.model';
import { CouponModel } from './models/coupon.model';
import { BuybackPriceRuleModel } from './models/buyback-price-rule.model';
import { StoreLocationModel } from './models/store-location.model';
import { StoreStockModel } from './models/store-stock.model';
import { BannerModel } from './models/banner.model';
import { CmsSectionModel } from './models/cms-section.model';
import { buildRefurbChecklist } from './services/refurb-checklist';

const stores = [
  { name: 'Mobile Planet Koregaon Park', address: 'Lane 5, Koregaon Park', city: 'Pune', state: 'Maharashtra', pincode: '411001', lat: 18.5362, lng: 73.8939, phone: '+912041234567', hours: '10am–9pm' },
  { name: 'Mobile Planet Bandra', address: 'Linking Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', lat: 19.0607, lng: 72.8362, phone: '+912261234567', hours: '11am–9pm' },
  { name: 'Mobile Planet Indiranagar', address: '100 Feet Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', lat: 12.9719, lng: 77.6412, phone: '+918041234567', hours: '10am–9pm' },
  { name: 'Mobile Planet Connaught Place', address: 'Block A, Connaught Place', city: 'New Delhi', state: 'Delhi', pincode: '110001', lat: 28.6315, lng: 77.2167, phone: '+911141234567', hours: '10:30am–9pm' },
];

// Standard trade-in deduction schedule (percent of base, or flat paise).
const BUYBACK_DEDUCTIONS = [
  { questionKey: 'powersOn', optionValue: 'no', percent: 85 },
  { questionKey: 'screen', optionValue: 'minor', percent: 8 },
  { questionKey: 'screen', optionValue: 'cracked', percent: 35 },
  { questionKey: 'touch', optionValue: 'no', percent: 40 },
  { questionKey: 'battery', optionValue: '70to85', percent: 5 },
  { questionKey: 'battery', optionValue: 'lt70', percent: 12 },
  { questionKey: 'accessories', optionValue: 'no', amount: 50000 },
  { questionKey: 'billbox', optionValue: 'one', amount: 30000 },
  { questionKey: 'billbox', optionValue: 'none', amount: 60000 },
  { questionKey: 'faults', optionValue: 'camera', percent: 8 },
  { questionKey: 'faults', optionValue: 'speaker', percent: 6 },
  { questionKey: 'faults', optionValue: 'multiple', percent: 20 },
];

const coupons = [
  { code: 'WELCOME10', type: 'percent', value: 10, minCartAmount: 0, maxDiscount: 300000, active: true },
  { code: 'SAVE5', type: 'percent', value: 5, minCartAmount: 0, active: true },
  { code: 'FLAT2000', type: 'flat', value: 200000, minCartAmount: 3000000, active: true },
];

// Home hero banners (editable from the admin CMS).
const banners = [
  {
    title: 'New iPhone 15 — now with a real trade-in',
    subtitle: 'Instant buyback quote, adjusted right at checkout.',
    imageUrl: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=1600&q=70',
    ctaText: 'Shop flagships',
    ctaHref: '/search?category=flagship',
    order: 0,
    active: true,
  },
  {
    title: 'Certified refurbished, 40-point checked',
    subtitle: 'Up to 45% off with warranty you can trust.',
    imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=1600&q=70',
    ctaText: 'Explore refurbished',
    ctaHref: '/search?condition=refurbished',
    order: 1,
    active: true,
  },
];

// "Shop by" home sections — the single source of truth, editable in the CMS.
const cmsSections = [
  // price
  { group: 'price', title: 'Under ₹15,000', query: 'category=budget&sort=price_asc', order: 0, active: true },
  { group: 'price', title: '₹15,000 – ₹30,000', query: 'category=mid-range&sort=price_asc', order: 1, active: true },
  { group: 'price', title: '₹30,000 – ₹60,000', query: 'category=premium&sort=price_asc', order: 2, active: true },
  { group: 'price', title: 'Flagships ₹60,000+', query: 'category=flagship&sort=price_desc', order: 3, active: true },
  // use
  { group: 'use', title: 'Gaming', subtitle: '12GB+ RAM', query: 'ramGb=12&sort=rating', order: 0, active: true },
  { group: 'use', title: 'Camera & content', subtitle: 'Premium picks', query: 'category=premium&sort=rating', order: 1, active: true },
  { group: 'use', title: 'Everyday value', subtitle: 'Best all-rounders', query: 'category=mid-range&sort=discount', order: 2, active: true },
  { group: 'use', title: 'First 5G phone', subtitle: 'Budget 5G', query: 'category=budget&is5g=true&sort=price_asc', order: 3, active: true },
  // feature
  { group: 'feature', title: '5G ready', query: 'is5g=true&sort=price_asc', order: 0, active: true },
  { group: 'feature', title: 'Certified refurbished', query: 'condition=refurbished&sort=discount', order: 1, active: true },
  { group: 'feature', title: 'Biggest discounts', query: 'sort=discount', order: 2, active: true },
  { group: 'feature', title: 'Top rated', query: 'sort=rating', order: 3, active: true },
];

const brands = [
  { slug: 'apple', name: 'Apple', country: 'USA' },
  { slug: 'samsung', name: 'Samsung', country: 'South Korea' },
  { slug: 'xiaomi', name: 'Xiaomi', country: 'China' },
  { slug: 'realme', name: 'Realme', country: 'China' },
  { slug: 'oneplus', name: 'OnePlus', country: 'China' },
  { slug: 'oppo', name: 'Oppo', country: 'China' },
  { slug: 'vivo', name: 'Vivo', country: 'China' },
];

const categories = [
  { slug: 'budget', name: 'Budget' },
  { slug: 'mid-range', name: 'Mid-range' },
  { slug: 'premium', name: 'Premium' },
  { slug: 'flagship', name: 'Flagship' },
];

type Grade = 'A' | 'B' | 'C';
interface Variant {
  color: string;
  ram: number;
  storage: number;
  mrp: number; // rupees
  price: number; // rupees (price <= mrp)
  stock: number;
}
interface Phone {
  brand: string;
  slug: string;
  name: string;
  category: string;
  is5g: boolean;
  condition?: 'new' | 'refurbished';
  refurb?: { grade: Grade; warrantyDays: number; checkReport?: string };
  variants: Variant[];
}

// ~50 realistic Indian-market phones with genuine discounts (price < mrp).
const phones: Phone[] = [
  // Apple
  { brand: 'apple', slug: 'apple-iphone-15', name: 'Apple iPhone 15', category: 'flagship', is5g: true, variants: [{ color: 'Black', ram: 6, storage: 128, mrp: 79900, price: 72999, stock: 25 }, { color: 'Blue', ram: 6, storage: 256, mrp: 89900, price: 82999, stock: 14 }] },
  { brand: 'apple', slug: 'apple-iphone-15-pro', name: 'Apple iPhone 15 Pro', category: 'flagship', is5g: true, variants: [{ color: 'Natural Titanium', ram: 8, storage: 128, mrp: 134900, price: 128999, stock: 9 }] },
  { brand: 'apple', slug: 'apple-iphone-14', name: 'Apple iPhone 14', category: 'premium', is5g: true, variants: [{ color: 'Midnight', ram: 6, storage: 128, mrp: 69900, price: 56999, stock: 30 }] },
  { brand: 'apple', slug: 'apple-iphone-14-plus', name: 'Apple iPhone 14 Plus', category: 'premium', is5g: true, variants: [{ color: 'Starlight', ram: 6, storage: 128, mrp: 79900, price: 64999, stock: 12 }] },
  { brand: 'apple', slug: 'apple-iphone-13', name: 'Apple iPhone 13', category: 'premium', is5g: true, variants: [{ color: 'Pink', ram: 4, storage: 128, mrp: 59900, price: 47999, stock: 22 }] },
  { brand: 'apple', slug: 'apple-iphone-se-2022', name: 'Apple iPhone SE (2022)', category: 'mid-range', is5g: true, variants: [{ color: 'Midnight', ram: 4, storage: 64, mrp: 43900, price: 35999, stock: 18 }] },
  { brand: 'apple', slug: 'apple-iphone-12-refurb', name: 'Apple iPhone 12 (Refurbished)', category: 'premium', is5g: true, condition: 'refurbished', refurb: { grade: 'A', warrantyDays: 365, checkReport: '40-point check, battery health >= 85%' }, variants: [{ color: 'Black', ram: 4, storage: 128, mrp: 59900, price: 32999, stock: 8 }] },

  // Samsung
  { brand: 'samsung', slug: 'samsung-galaxy-s24-ultra', name: 'Samsung Galaxy S24 Ultra', category: 'flagship', is5g: true, variants: [{ color: 'Titanium Gray', ram: 12, storage: 256, mrp: 129999, price: 114999, stock: 10 }, { color: 'Titanium Black', ram: 12, storage: 512, mrp: 139999, price: 124999, stock: 6 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-s24', name: 'Samsung Galaxy S24', category: 'flagship', is5g: true, variants: [{ color: 'Onyx Black', ram: 8, storage: 256, mrp: 79999, price: 67999, stock: 15 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-z-flip5', name: 'Samsung Galaxy Z Flip5', category: 'flagship', is5g: true, variants: [{ color: 'Mint', ram: 8, storage: 256, mrp: 99999, price: 79999, stock: 5 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-s23-fe', name: 'Samsung Galaxy S23 FE', category: 'premium', is5g: true, variants: [{ color: 'Purple', ram: 8, storage: 128, mrp: 59999, price: 39999, stock: 20 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-a55-5g', name: 'Samsung Galaxy A55 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Awesome Iceblue', ram: 8, storage: 128, mrp: 39999, price: 33999, stock: 28 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-a35-5g', name: 'Samsung Galaxy A35 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Awesome Navy', ram: 8, storage: 128, mrp: 30999, price: 25999, stock: 26 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-m35-5g', name: 'Samsung Galaxy M35 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Thunder Gray', ram: 6, storage: 128, mrp: 23999, price: 18999, stock: 24 }] },
  { brand: 'samsung', slug: 'samsung-galaxy-a15-5g', name: 'Samsung Galaxy A15 5G', category: 'budget', is5g: true, variants: [{ color: 'Blue Black', ram: 6, storage: 128, mrp: 19499, price: 14999, stock: 40 }] },

  // Xiaomi
  { brand: 'xiaomi', slug: 'xiaomi-14', name: 'Xiaomi 14', category: 'flagship', is5g: true, variants: [{ color: 'Jade Green', ram: 12, storage: 256, mrp: 69999, price: 59999, stock: 11 }] },
  { brand: 'xiaomi', slug: 'xiaomi-13t-pro', name: 'Xiaomi 13T Pro', category: 'premium', is5g: true, variants: [{ color: 'Alpine Blue', ram: 12, storage: 256, mrp: 52999, price: 44999, stock: 13 }] },
  { brand: 'xiaomi', slug: 'redmi-note-13-pro-5g', name: 'Redmi Note 13 Pro 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Coral Purple', ram: 8, storage: 128, mrp: 25999, price: 21999, stock: 32 }, { color: 'Midnight Black', ram: 8, storage: 256, mrp: 27999, price: 23999, stock: 21 }] },
  { brand: 'xiaomi', slug: 'poco-x6-pro', name: 'POCO X6 Pro 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Spectre Black', ram: 8, storage: 256, mrp: 26999, price: 22999, stock: 19 }] },
  { brand: 'xiaomi', slug: 'redmi-note-13-5g', name: 'Redmi Note 13 5G', category: 'budget', is5g: true, variants: [{ color: 'Arctic White', ram: 6, storage: 128, mrp: 17999, price: 15499, stock: 35 }] },
  { brand: 'xiaomi', slug: 'redmi-12-5g', name: 'Redmi 12 5G', category: 'budget', is5g: true, variants: [{ color: 'Pastel Blue', ram: 4, storage: 128, mrp: 13999, price: 11499, stock: 44 }] },
  { brand: 'xiaomi', slug: 'poco-m6-pro', name: 'POCO M6 Pro', category: 'budget', is5g: false, variants: [{ color: 'Power Black', ram: 8, storage: 128, mrp: 13999, price: 10999, stock: 38 }] },
  { brand: 'xiaomi', slug: 'redmi-13c', name: 'Redmi 13C', category: 'budget', is5g: false, variants: [{ color: 'Stardust Black', ram: 4, storage: 128, mrp: 10999, price: 8499, stock: 50 }] },

  // Realme
  { brand: 'realme', slug: 'realme-gt-6', name: 'Realme GT 6', category: 'premium', is5g: true, variants: [{ color: 'Fluid Silver', ram: 8, storage: 256, mrp: 40999, price: 34999, stock: 14 }] },
  { brand: 'realme', slug: 'realme-12-pro-plus', name: 'Realme 12 Pro+ 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Submarine Blue', ram: 8, storage: 256, mrp: 29999, price: 25999, stock: 22 }] },
  { brand: 'realme', slug: 'realme-12-5g', name: 'Realme 12 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Twilight Purple', ram: 8, storage: 128, mrp: 20999, price: 17999, stock: 27 }] },
  { brand: 'realme', slug: 'realme-narzo-70-pro', name: 'Realme Narzo 70 Pro 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Glass Gold', ram: 8, storage: 128, mrp: 19999, price: 16999, stock: 29 }] },
  { brand: 'realme', slug: 'realme-p1-5g', name: 'Realme P1 5G', category: 'budget', is5g: true, variants: [{ color: 'Peacock Green', ram: 6, storage: 128, mrp: 15999, price: 13499, stock: 33 }] },
  { brand: 'realme', slug: 'realme-c67', name: 'Realme C67', category: 'budget', is5g: false, variants: [{ color: 'Sunny Oasis', ram: 6, storage: 128, mrp: 14999, price: 12499, stock: 41 }] },
  { brand: 'realme', slug: 'realme-narzo-n55', name: 'Realme Narzo N55', category: 'budget', is5g: false, variants: [{ color: 'Prime Black', ram: 4, storage: 64, mrp: 10999, price: 8999, stock: 47 }] },

  // OnePlus
  { brand: 'oneplus', slug: 'oneplus-12', name: 'OnePlus 12', category: 'flagship', is5g: true, variants: [{ color: 'Silky Black', ram: 12, storage: 256, mrp: 64999, price: 58999, stock: 16 }, { color: 'Flowy Emerald', ram: 16, storage: 512, mrp: 69999, price: 64999, stock: 8 }] },
  { brand: 'oneplus', slug: 'oneplus-12r', name: 'OnePlus 12R', category: 'premium', is5g: true, variants: [{ color: 'Cool Blue', ram: 8, storage: 128, mrp: 39999, price: 35999, stock: 23 }] },
  { brand: 'oneplus', slug: 'oneplus-nord-4', name: 'OnePlus Nord 4', category: 'premium', is5g: true, variants: [{ color: 'Mercurial Silver', ram: 8, storage: 256, mrp: 32999, price: 29999, stock: 20 }] },
  { brand: 'oneplus', slug: 'oneplus-nord-ce4', name: 'OnePlus Nord CE4', category: 'mid-range', is5g: true, variants: [{ color: 'Celadon Marble', ram: 8, storage: 128, mrp: 24999, price: 21999, stock: 31 }] },
  { brand: 'oneplus', slug: 'oneplus-nord-ce4-lite', name: 'OnePlus Nord CE4 Lite', category: 'budget', is5g: true, variants: [{ color: 'Super Silver', ram: 8, storage: 128, mrp: 19999, price: 16999, stock: 34 }] },
  { brand: 'oneplus', slug: 'oneplus-11r-refurb', name: 'OnePlus 11R (Refurbished)', category: 'premium', is5g: true, condition: 'refurbished', refurb: { grade: 'A', warrantyDays: 180, checkReport: 'Certified refurbished, like-new' }, variants: [{ color: 'Galactic Silver', ram: 8, storage: 128, mrp: 39999, price: 24999, stock: 7 }] },

  // Oppo
  { brand: 'oppo', slug: 'oppo-find-n3-flip', name: 'Oppo Find N3 Flip', category: 'flagship', is5g: true, variants: [{ color: 'Sleek Black', ram: 12, storage: 256, mrp: 94999, price: 84999, stock: 6 }] },
  { brand: 'oppo', slug: 'oppo-reno11-pro', name: 'Oppo Reno11 Pro 5G', category: 'premium', is5g: true, variants: [{ color: 'Pearl White', ram: 12, storage: 256, mrp: 39999, price: 33999, stock: 17 }] },
  { brand: 'oppo', slug: 'oppo-reno11', name: 'Oppo Reno11 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Wave Green', ram: 8, storage: 128, mrp: 29999, price: 25999, stock: 21 }] },
  { brand: 'oppo', slug: 'oppo-f25-pro', name: 'Oppo F25 Pro 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Lava Red', ram: 8, storage: 128, mrp: 23999, price: 20999, stock: 25 }] },
  { brand: 'oppo', slug: 'oppo-a3-pro', name: 'Oppo A3 Pro 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Moonlight Purple', ram: 8, storage: 128, mrp: 22999, price: 18999, stock: 23 }] },
  { brand: 'oppo', slug: 'oppo-a79-5g', name: 'Oppo A79 5G', category: 'budget', is5g: true, variants: [{ color: 'Mystery Black', ram: 8, storage: 128, mrp: 19999, price: 16499, stock: 30 }] },

  // Vivo
  { brand: 'vivo', slug: 'vivo-x100-pro', name: 'Vivo X100 Pro', category: 'flagship', is5g: true, variants: [{ color: 'Asteroid Black', ram: 16, storage: 512, mrp: 99999, price: 89999, stock: 7 }] },
  { brand: 'vivo', slug: 'vivo-x100', name: 'Vivo X100', category: 'flagship', is5g: true, variants: [{ color: 'Orange', ram: 12, storage: 256, mrp: 63999, price: 57999, stock: 12 }] },
  { brand: 'vivo', slug: 'vivo-v30-pro', name: 'Vivo V30 Pro', category: 'premium', is5g: true, variants: [{ color: 'Andaman Blue', ram: 12, storage: 256, mrp: 46999, price: 41999, stock: 15 }] },
  { brand: 'vivo', slug: 'vivo-v30', name: 'Vivo V30 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Peacock Green', ram: 8, storage: 128, mrp: 33999, price: 28999, stock: 18 }] },
  { brand: 'vivo', slug: 'vivo-t3-5g', name: 'Vivo T3 5G', category: 'mid-range', is5g: true, variants: [{ color: 'Cosmic Blue', ram: 8, storage: 128, mrp: 19999, price: 16499, stock: 28 }] },
  { brand: 'vivo', slug: 'vivo-y200-5g', name: 'Vivo Y200 5G', category: 'budget', is5g: true, variants: [{ color: 'Jungle Green', ram: 8, storage: 128, mrp: 21999, price: 17999, stock: 26 }] },
  { brand: 'vivo', slug: 'vivo-y28-5g', name: 'Vivo Y28 5G', category: 'budget', is5g: true, variants: [{ color: 'Crystal Purple', ram: 6, storage: 128, mrp: 16999, price: 13999, stock: 36 }] },
];

async function seed(): Promise<void> {
  await connectDb();

  for (const b of brands) {
    await BrandModel.findOneAndUpdate({ slug: b.slug }, { $set: b }, { upsert: true });
  }
  for (const c of categories) {
    await CategoryModel.findOneAndUpdate({ slug: c.slug }, { $set: c }, { upsert: true });
  }

  const brandBySlug = new Map((await BrandModel.find().lean()).map((b) => [b.slug, b._id]));
  const catBySlug = new Map((await CategoryModel.find().lean()).map((c) => [c.slug, c._id]));

  let variantCount = 0;
  let ruleCount = 0;
  for (const p of phones) {
    const set: Record<string, unknown> = {
      title: p.name,
      description: `${p.name} — ${p.is5g ? '5G ' : ''}smartphone available at Mobile Planet.`,
      brandId: brandBySlug.get(p.brand),
      categoryId: catBySlug.get(p.category),
      condition: p.condition ?? 'new',
      is5g: p.is5g,
      tags: [p.brand, p.category, p.is5g ? '5g' : '4g'],
      // Ratings accrue from real, moderated reviews only (no placeholders).
    };
    if (p.refurb) set.refurb = { ...p.refurb, checklist: buildRefurbChecklist(p.refurb.grade) };

    const product = await ProductModel.findOneAndUpdate(
      { slug: p.slug },
      { $set: set },
      { upsert: true, new: true },
    );
    if (!product) continue;

    for (const v of p.variants) {
      const sku = `${p.slug}-${v.ram}-${v.storage}`.toUpperCase();
      await ProductVariantModel.findOneAndUpdate(
        { sku },
        {
          $set: {
            productId: product._id,
            sku,
            color: v.color,
            ramGb: v.ram,
            storageGb: v.storage,
            mrp: v.mrp * 100, // rupees -> paise
            price: v.price * 100,
            stock: v.stock,
          },
        },
        { upsert: true, runValidators: true },
      );
      variantCount += 1;

      // Buyback price rule for this exact device (base ~55% of current price).
      await BuybackPriceRuleModel.findOneAndUpdate(
        { sku },
        {
          $set: {
            sku,
            productId: product._id,
            brandId: brandBySlug.get(p.brand),
            model: p.slug,
            variant: `${v.ram}GB / ${v.storage}GB · ${v.color}`,
            basePrice: Math.round(v.price * 100 * 0.55),
            deductionRules: BUYBACK_DEDUCTIONS,
            active: true,
          },
        },
        { upsert: true },
      );
      ruleCount += 1;
    }
    await recomputeAggregates(product._id);
  }

  for (const c of coupons) {
    await CouponModel.findOneAndUpdate({ code: c.code }, { $set: c }, { upsert: true });
  }
  for (const s of stores) {
    await StoreLocationModel.findOneAndUpdate({ name: s.name }, { $set: s }, { upsert: true });
  }

  // Per-store pickup stock: deterministic 0–3 units per store × variant so the
  // pickup finder shows realistic variety (some stores lack some phones).
  const storeDocs = await StoreLocationModel.find({}).lean();
  const allVariants = await ProductVariantModel.find({}, 'sku').lean();
  let storeStockRows = 0;
  for (const st of storeDocs) {
    for (const v of allVariants) {
      const hash = [...`${st.name}:${v.sku}`].reduce((a, c) => a + c.charCodeAt(0), 0);
      await StoreStockModel.findOneAndUpdate(
        { storeId: st._id, sku: v.sku },
        { $set: { stock: hash % 4 } },
        { upsert: true },
      );
      storeStockRows++;
    }
  }

  for (const b of banners) {
    await BannerModel.findOneAndUpdate({ title: b.title }, { $set: b }, { upsert: true });
  }
  for (const s of cmsSections) {
    await CmsSectionModel.findOneAndUpdate(
      { group: s.group, title: s.title },
      { $set: s },
      { upsert: true },
    );
  }

  const adminMobile = normalizeMobile(env.SEED_ADMIN_MOBILE);
  const admin = await UserModel.findOneAndUpdate(
    { mobile: adminMobile },
    { $set: { name: 'Mobile Planet Admin', roles: ['admin', 'customer'], mobileVerified: true } },
    { upsert: true, new: true },
  );

  // Two scoped staff accounts to demo the RBAC boundary.
  const catalogUser = await UserModel.findOneAndUpdate(
    { mobile: normalizeMobile('+919999900001') },
    { $set: { name: 'Catalog Manager', roles: ['catalog', 'customer'], mobileVerified: true } },
    { upsert: true, new: true },
  );
  const opsUser = await UserModel.findOneAndUpdate(
    { mobile: normalizeMobile('+919999900002') },
    { $set: { name: 'Ops Manager', roles: ['ops', 'customer'], mobileVerified: true } },
    { upsert: true, new: true },
  );

  console.log(`✓ Brands: ${brands.length}`);
  console.log(`✓ Categories: ${categories.length}`);
  console.log(`✓ Products: ${phones.length} (variants: ${variantCount})`);
  console.log(`✓ Buyback price rules: ${ruleCount}`);
  console.log(`✓ Coupons: ${coupons.map((c) => c.code).join(', ')}`);
  console.log(`✓ Stores: ${stores.length} (pickup stock rows: ${storeStockRows})`);
  console.log(`✓ Banners: ${banners.length}`);
  console.log(`✓ CMS sections: ${cmsSections.length}`);
  console.log(`✓ Admin: ${admin?.mobile ?? adminMobile}`);
  console.log(`✓ Catalog user: ${catalogUser?.mobile ?? '+919999900001'} (roles: catalog)`);
  console.log(`✓ Ops user: ${opsUser?.mobile ?? '+919999900002'} (roles: ops)`);

  await disconnectDb();
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
