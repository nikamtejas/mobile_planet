import 'dotenv/config';
import { connectDb, disconnectDb } from './db/mongoose';
import { env } from './config/env';
import { normalizeMobile } from './utils/mobile';
import { UserModel } from './models/user.model';
import { ProductModel } from './models/product.model';

const products = [
  {
    slug: 'samsung-galaxy-a15-new',
    title: { en: 'Samsung Galaxy A15', mr: 'सॅमसंग गॅलक्सी A15' },
    description: {
      en: 'Brand-new Galaxy A15 with a 90Hz AMOLED display and 5000mAh battery.',
      mr: '90Hz AMOLED डिस्प्ले आणि 5000mAh बॅटरीसह अगदी नवीन Galaxy A15.',
    },
    brand: 'Samsung',
    condition: 'new',
    price: { amount: 1499900, currency: 'INR' },
    mrp: { amount: 1699900, currency: 'INR' },
    inStock: true,
    ratingAvg: 4.3,
    ratingCount: 128,
    images: [],
  },
  {
    slug: 'apple-iphone-12-refurb-a',
    title: { en: 'Apple iPhone 12 (Refurbished)', mr: 'अ‍ॅपल आयफोन 12 (रिफर्बिश्ड)' },
    description: {
      en: 'Certified refurbished, Grade A. 12-month warranty, like-new condition.',
      mr: 'प्रमाणित रिफर्बिश्ड, ग्रेड A. 12 महिने वॉरंटी, नव्यासारखी स्थिती.',
    },
    brand: 'Apple',
    condition: 'refurbished',
    refurbGrade: 'A',
    price: { amount: 3499900, currency: 'INR' },
    mrp: { amount: 5999900, currency: 'INR' },
    inStock: true,
    ratingAvg: 4.6,
    ratingCount: 54,
    images: [],
  },
  {
    slug: 'redmi-note-11-exchange',
    title: { en: 'Redmi Note 11 (Exchange offer)', mr: 'रेडमी नोट 11 (एक्सचेंज ऑफर)' },
    description: {
      en: 'Trade in your old phone and upgrade. Instant quote, free pickup.',
      mr: 'तुमचा जुना फोन एक्सचेंज करा आणि अपग्रेड करा. त्वरित किंमत, मोफत पिकअप.',
    },
    brand: 'Xiaomi',
    condition: 'buyback',
    price: { amount: 0, currency: 'INR' },
    inStock: true,
    ratingAvg: 0,
    ratingCount: 0,
    images: [],
  },
];

async function seed(): Promise<void> {
  await connectDb();

  const adminMobile = normalizeMobile(env.SEED_ADMIN_MOBILE);
  const admin = await UserModel.findOneAndUpdate(
    { mobile: adminMobile },
    {
      $set: { name: 'Mobile Planet Admin', roles: ['admin', 'customer'], mobileVerified: true },
    },
    { upsert: true, new: true },
  );
  console.log(`✓ Admin user: ${admin?.mobile ?? adminMobile} (roles: ${admin?.roles.join(', ')})`);

  for (const product of products) {
    await ProductModel.findOneAndUpdate({ slug: product.slug }, { $set: product }, { upsert: true });
  }
  console.log(`✓ Seeded ${products.length} products`);

  await disconnectDb();
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
