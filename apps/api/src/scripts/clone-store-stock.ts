import 'dotenv/config';
import { connectDb, disconnectDb } from '../db/mongoose';
import { StoreLocationModel } from '../models/store-location.model';
import { cloneStoreStock } from '../services/store.service';

/**
 * Ops helper: copy every pickup-stock row from one store to another, so a
 * newly opened store starts with the same shelf inventory instead of being
 * keyed in SKU by SKU. Existing rows at the target are overwritten.
 *
 *   pnpm --filter @mobile-planet/api clone-store-stock "Koregaon Park" "Mobile Planet Kolhapur"
 *   pnpm --filter @mobile-planet/api clone-store-stock <storeId> <storeId>
 */
async function findStore(idOrName: string) {
  if (/^[0-9a-f]{24}$/i.test(idOrName)) return StoreLocationModel.findById(idOrName);
  const exact = await StoreLocationModel.findOne({ name: idOrName });
  if (exact) return exact;
  const matches = await StoreLocationModel.find({ name: new RegExp(idOrName, 'i') });
  if (matches.length > 1) {
    console.error(
      `"${idOrName}" matches ${matches.length} stores: ${matches.map((m) => m.name).join(', ')} — be more specific or use the id.`,
    );
    process.exit(1);
  }
  return matches[0] ?? null;
}

async function main(): Promise<void> {
  const [from, to] = process.argv.slice(2);
  if (!from || !to) {
    console.error('Usage: clone-store-stock <from store id|name> <to store id|name>');
    process.exit(1);
  }

  await connectDb();
  try {
    const source = await findStore(from);
    if (!source) {
      console.error(`Source store "${from}" not found`);
      process.exit(1);
    }
    const target = await findStore(to);
    if (!target) {
      console.error(`Target store "${to}" not found`);
      process.exit(1);
    }
    const result = await cloneStoreStock(String(source._id), String(target._id));
    console.log(
      `✓ Copied ${result.copied} stock rows (${result.inStock} SKUs in stock) from "${source.name}" to "${target.name}"`,
    );
  } finally {
    await disconnectDb();
  }
}

main().catch((err) => {
  console.error('clone-store-stock failed:', err);
  process.exit(1);
});
