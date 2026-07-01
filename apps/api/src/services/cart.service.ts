import type { CartDto, CartLineDto } from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { env } from '../config/env';
import { CartModel, type CartDoc } from '../models/cart.model';
import { ProductVariantModel } from '../models/product-variant.model';
import { ProductModel } from '../models/product.model';
import { BrandModel } from '../models/brand.model';
import { computeTotals, type CouponLike } from './pricing.service';
import { couponToLike, validateCoupon } from './coupon.service';

const MAX_QTY = 10;

export async function getOrCreateCart(owner: string): Promise<CartDoc> {
  const existing = await CartModel.findOne({ owner });
  return existing ?? (await CartModel.create({ owner, items: [] }));
}

export async function addItem(owner: string, sku: string, qty: number): Promise<CartDoc> {
  const variant = await ProductVariantModel.findOne({ sku });
  if (!variant) throw new ApiError(404, 'VARIANT_NOT_FOUND', 'That option is unavailable');
  const cart = await getOrCreateCart(owner);
  const existing = cart.items.find((i) => i.sku === sku);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
  else cart.items.push({ sku, qty: Math.min(MAX_QTY, qty) });
  await cart.save();
  return cart;
}

export async function setQty(owner: string, sku: string, qty: number): Promise<CartDoc> {
  const cart = await getOrCreateCart(owner);
  if (qty <= 0) {
    cart.set(
      'items',
      cart.items.filter((i) => i.sku !== sku),
    );
  } else {
    const it = cart.items.find((i) => i.sku === sku);
    if (it) it.qty = Math.min(MAX_QTY, qty);
    else cart.items.push({ sku, qty: Math.min(MAX_QTY, qty) });
  }
  await cart.save();
  return cart;
}

export async function removeItem(owner: string, sku: string): Promise<CartDoc> {
  const cart = await getOrCreateCart(owner);
  cart.set(
    'items',
    cart.items.filter((i) => i.sku !== sku),
  );
  await cart.save();
  return cart;
}

export async function clearCart(owner: string): Promise<void> {
  await CartModel.updateOne({ owner }, { $set: { items: [] }, $unset: { couponCode: 1 } });
}

export async function mergeCarts(userOwner: string, guestOwner: string): Promise<void> {
  if (userOwner === guestOwner) return;
  const guest = await CartModel.findOne({ owner: guestOwner });
  if (!guest) return;
  if (guest.items.length > 0) {
    const user = await getOrCreateCart(userOwner);
    for (const gi of guest.items) {
      const ex = user.items.find((i) => i.sku === gi.sku);
      if (ex) ex.qty = Math.min(MAX_QTY, ex.qty + gi.qty);
      else user.items.push({ sku: gi.sku, qty: Math.min(MAX_QTY, gi.qty) });
    }
    await user.save();
  }
  await guest.deleteOne();
}

/** Resolve stored {sku,qty} items into full line DTOs (drops unknown SKUs). */
export async function resolveLines(cart: CartDoc): Promise<CartLineDto[]> {
  if (cart.items.length === 0) return [];
  const skus = cart.items.map((i) => i.sku);
  const variants = await ProductVariantModel.find({ sku: { $in: skus } }).lean();
  const vBySku = new Map(variants.map((v) => [v.sku, v]));
  const productIds = [...new Set(variants.map((v) => String(v.productId)))];
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  const pById = new Map(products.map((p) => [String(p._id), p]));
  const brandIds = [...new Set(products.map((p) => String(p.brandId)))];
  const brands = await BrandModel.find({ _id: { $in: brandIds } }).lean();
  const bById = new Map(brands.map((b) => [String(b._id), b]));

  const lines: CartLineDto[] = [];
  for (const item of cart.items) {
    const v = vBySku.get(item.sku);
    if (!v) continue;
    const p = pById.get(String(v.productId));
    if (!p) continue;
    const brand = bById.get(String(p.brandId));
    const qty = Math.min(MAX_QTY, item.qty);
    const image = p.images?.[0]?.url;
    lines.push({
      sku: v.sku,
      productSlug: p.slug,
      title: p.title,
      brand: brand?.name ?? '',
      color: v.color,
      ramGb: v.ramGb,
      storageGb: v.storageGb,
      unitPrice: v.price,
      mrp: v.mrp,
      qty,
      lineTotal: v.price * qty,
      inStock: v.stock > 0,
      maxQty: Math.min(MAX_QTY, v.stock),
      ...(image ? { image } : {}),
    });
  }
  return lines;
}

async function resolveCoupon(
  cart: CartDoc,
  subtotal: number,
  userId?: string,
): Promise<CouponLike | null> {
  if (!cart.couponCode) return null;
  try {
    const coupon = await validateCoupon(cart.couponCode, subtotal, userId);
    return couponToLike(coupon);
  } catch {
    // Coupon no longer valid for this cart — drop it silently.
    cart.couponCode = null;
    await cart.save().catch(() => undefined);
    return null;
  }
}

export async function buildCartDto(
  cart: CartDoc,
  userId?: string,
  deliveryState?: string,
): Promise<CartDto> {
  const lines = await resolveLines(cart);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const coupon = await resolveCoupon(cart, subtotal, userId);
  const totals = computeTotals({
    subtotal,
    coupon,
    deliveryState: deliveryState ?? env.STORE_STATE,
  });
  return { items: lines, totals, count: lines.reduce((s, l) => s + l.qty, 0) };
}

export async function applyCoupon(owner: string, code: string, userId?: string): Promise<CartDoc> {
  const cart = await getOrCreateCart(owner);
  const lines = await resolveLines(cart);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  await validateCoupon(code, subtotal, userId); // throws on invalid
  cart.couponCode = code.toUpperCase();
  await cart.save();
  return cart;
}

export async function removeCoupon(owner: string): Promise<CartDoc> {
  const cart = await getOrCreateCart(owner);
  cart.couponCode = null;
  await cart.save();
  return cart;
}
