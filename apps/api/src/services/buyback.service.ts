import {
  BUYBACK_QUESTIONS,
  type BuybackAdminUpdate,
  type BuybackAnswers,
  type BuybackModelDto,
  type BuybackPriceRuleDto,
  type BuybackQuoteDto,
  type BuybackRequestDto,
  type BuybackRequestInput,
  type BuybackStatus,
  type BuybackVariantDto,
  type FulfilmentMode,
  type PayoutMode,
  type RefurbishIntakeInput,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { escapeRegex } from '../utils/localize';
import { BuybackPriceRuleModel, type BuybackPriceRuleDoc } from '../models/buyback-price-rule.model';
import { BuybackRequestModel, type BuybackRequestDoc } from '../models/buyback-request.model';
import { BrandModel } from '../models/brand.model';
import { ProductModel } from '../models/product.model';
import { ProductVariantModel } from '../models/product-variant.model';
import { AddressModel } from '../models/address.model';
import { recomputeAggregates } from './catalog.service';
import { buildRefurbChecklist, REFURB_CHECK_COUNT } from './refurb-checklist';
import { notifyUserEmail } from './notification.service';

const QUOTE_TTL_MS = 48 * 60 * 60 * 1000;

interface ComputedQuote {
  base: number;
  deductions: { label: string; amount: number }[];
  finalQuote: number;
  expiresAt: Date;
}

/** Instant-quote engine: basePrice minus matching deductions from the questionnaire. */
export function computeQuote(rule: BuybackPriceRuleDoc, answers: BuybackAnswers): ComputedQuote {
  const base = rule.basePrice;
  const deductions: { label: string; amount: number }[] = [];

  for (const q of BUYBACK_QUESTIONS) {
    const value = answers[q.key];
    if (!value) continue;
    const dr = rule.deductionRules.find((d) => d.questionKey === q.key && d.optionValue === value);
    if (!dr) continue;
    const amount =
      dr.amount != null ? dr.amount : dr.percent != null ? Math.round((base * dr.percent) / 100) : 0;
    if (amount > 0) {
      const opt = q.options.find((o) => o.value === value);
      deductions.push({ label: `${q.label} — ${opt?.label ?? value}`, amount });
    }
  }

  const finalQuote = Math.max(0, base - deductions.reduce((s, d) => s + d.amount, 0));
  return { base, deductions, finalQuote, expiresAt: new Date(Date.now() + QUOTE_TTL_MS) };
}

/* ------------------------------ Device pickers ------------------------------ */

export async function getModels(brandSlug: string, q?: string): Promise<BuybackModelDto[]> {
  const brand = await BrandModel.findOne({ slug: brandSlug }).lean();
  if (!brand) return [];
  const rules = await BuybackPriceRuleModel.find({ brandId: brand._id, active: true }).lean();
  const productIds = [...new Set(rules.map((r) => String(r.productId)))];
  let products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    products = products.filter((p) => rx.test(p.title));
  }
  return products.map((p) => ({
    productId: String(p._id),
    model: p.title,
    slug: p.slug,
    brand: brand.name,
  }));
}

export async function getVariants(modelSlug: string): Promise<BuybackVariantDto[]> {
  const product = await ProductModel.findOne({ slug: modelSlug }).lean();
  if (!product) return [];
  const rules = await BuybackPriceRuleModel.find({ productId: product._id, active: true }).lean();
  return rules.map((r) => ({ sku: r.sku, variant: r.variant, base: r.basePrice }));
}

/* ------------------------------ Quote + request ------------------------------ */

async function ruleBySku(sku: string): Promise<BuybackPriceRuleDoc> {
  const rule = await BuybackPriceRuleModel.findOne({ sku, active: true });
  if (!rule) throw new ApiError(404, 'BUYBACK_RULE_NOT_FOUND', 'We do not buy back this device yet');
  return rule;
}

async function toQuoteDto(rule: BuybackPriceRuleDoc, quote: ComputedQuote): Promise<BuybackQuoteDto> {
  const [brand, product] = await Promise.all([
    BrandModel.findById(rule.brandId).lean(),
    ProductModel.findById(rule.productId).lean(),
  ]);
  return {
    sku: rule.sku,
    brand: brand?.name ?? '',
    model: product?.title ?? rule.model,
    variant: rule.variant,
    base: quote.base,
    deductions: quote.deductions,
    finalQuote: quote.finalQuote,
    expiresAt: quote.expiresAt.toISOString(),
  };
}

export async function previewQuote(sku: string, answers: BuybackAnswers): Promise<BuybackQuoteDto> {
  const rule = await ruleBySku(sku);
  return toQuoteDto(rule, computeQuote(rule, answers));
}

export async function createRequest(
  userId: string,
  input: BuybackRequestInput,
): Promise<BuybackRequestDto> {
  const rule = await ruleBySku(input.sku);
  const quote = computeQuote(rule, input.answers);
  const [brand, product] = await Promise.all([
    BrandModel.findById(rule.brandId).lean(),
    ProductModel.findById(rule.productId).lean(),
  ]);

  let address: Record<string, unknown> | undefined;
  if (input.fulfilment.mode === 'pickup' && input.fulfilment.addressId) {
    const a = await AddressModel.findOne({ _id: input.fulfilment.addressId, userId }).lean();
    if (a) {
      address = {
        name: a.name,
        phone: a.phone,
        line1: a.line1,
        line2: a.line2,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
      };
    }
  }

  const now = new Date();
  const req = await BuybackRequestModel.create({
    userId,
    device: {
      brandId: rule.brandId,
      productId: rule.productId,
      brand: brand?.name ?? '',
      model: product?.title ?? rule.model,
      variant: rule.variant,
      sku: rule.sku,
    },
    answers: Object.entries(input.answers).map(([key, value]) => ({ key, value })),
    quote,
    fulfilment: {
      mode: input.fulfilment.mode,
      slot: input.fulfilment.slot,
      ...(address ? { address } : {}),
    },
    payout: { mode: input.payout.mode },
    status: 'scheduled',
    timeline: [
      { status: 'quoted', at: now },
      { status: 'scheduled', at: now },
    ],
  });
  emailBuybackStatus(req);
  return toRequestDto(req);
}

export async function listRequests(userId: string): Promise<BuybackRequestDto[]> {
  const reqs = await BuybackRequestModel.find({ userId }).sort({ createdAt: -1 });
  return reqs.map(toRequestDto);
}

export async function getRequest(userId: string, id: string): Promise<BuybackRequestDoc> {
  const req = await BuybackRequestModel.findOne({ _id: id, userId });
  if (!req) throw new ApiError(404, 'BUYBACK_NOT_FOUND', 'Trade-in request not found');
  return req;
}

/** User accepts/declines an admin-revised quote. */
export async function respondToRevision(
  userId: string,
  id: string,
  accept: boolean,
): Promise<BuybackRequestDto> {
  const req = await getRequest(userId, id);
  if (req.status !== 'revised') {
    throw new ApiError(400, 'BUYBACK_NOT_REVISED', 'There is no revised quote to respond to');
  }
  req.status = accept ? 'accepted' : 'rejected';
  req.timeline.push({ status: req.status, at: new Date() });
  await req.save();
  emailBuybackStatus(req);
  return toRequestDto(req);
}

/* ------------------------------ Checkout integration ------------------------------ */

function effectiveAmount(req: BuybackRequestDoc): number {
  return req.revisedQuote?.amount ?? req.quote.finalQuote;
}

const STATUS_MESSAGES: Record<string, string> = {
  quoted: 'We received your trade-in request.',
  scheduled: 'Your trade-in pickup / drop-off is scheduled.',
  inspected: 'Your device has been inspected.',
  revised: 'We updated the price after inspection. Please review and Accept or Decline it.',
  accepted: 'You accepted the trade-in offer.',
  rejected: 'The trade-in offer was declined.',
  paid: 'Your trade-in payout has been processed.',
  adjusted: 'Your trade-in credit was applied to your order.',
  cancelled: 'Your trade-in request was cancelled.',
};

/** Fire-and-forget email to the customer whenever a trade-in's status changes. */
function emailBuybackStatus(req: BuybackRequestDoc): void {
  const status = req.status as string;
  const device = `${req.device?.model ?? 'your device'}${req.device?.variant ? ` (${req.device.variant})` : ''}`;
  const amount = Math.round(effectiveAmount(req) / 100);
  const lines = [
    'Hi,',
    '',
    `Update on your Mobile Planet trade-in for ${device}:`,
    `• Status: ${status.toUpperCase()}`,
    `• Current offer: ₹${amount}`,
    '',
    STATUS_MESSAGES[status] ?? 'Your trade-in status has been updated.',
  ];
  if (status === 'revised') {
    lines.push('', 'Open Account → Buyback to Accept or Decline the revised price.');
  }
  lines.push('', 'View your trade-ins: /account/buyback', '', '— Mobile Planet');
  void notifyUserEmail(String(req.userId), `Trade-in ${status}: ${device}`, lines.join('\n'));
}

/** Validate a trade-in for applying at checkout; returns the credit amount (paise). */
export async function getApplicableBuyback(
  userId: string,
  requestId: string,
): Promise<{ request: BuybackRequestDoc; amount: number }> {
  const req = await getRequest(userId, requestId);
  if (!req.payout || req.payout.mode !== 'adjust') {
    throw new ApiError(400, 'BUYBACK_NOT_ADJUST', 'This trade-in is set for cash payout');
  }
  if (req.appliedToOrderId) {
    throw new ApiError(400, 'BUYBACK_ALREADY_USED', 'This trade-in is already applied to an order');
  }
  if (req.status === 'revised') {
    throw new ApiError(
      400,
      'BUYBACK_AWAITING_RESPONSE',
      'Please accept or decline the revised price before using this trade-in',
    );
  }
  // A quote alone is not money yet: the credit unlocks only after we have the
  // device in hand and it passed inspection ('inspected'/'accepted').
  if (['quoted', 'scheduled'].includes(req.status)) {
    throw new ApiError(
      400,
      'BUYBACK_NOT_INSPECTED',
      'This trade-in can be applied after your old phone is collected and inspected',
    );
  }
  if (['rejected', 'cancelled', 'paid', 'adjusted'].includes(req.status)) {
    throw new ApiError(400, 'BUYBACK_NOT_ELIGIBLE', 'This trade-in cannot be applied');
  }
  return { request: req, amount: effectiveAmount(req) };
}

export async function markBuybackAdjusted(
  req: BuybackRequestDoc,
  orderId: string,
): Promise<void> {
  req.set('appliedToOrderId', orderId);
  req.status = 'adjusted';
  req.timeline.push({ status: 'adjusted', at: new Date() });
  await req.save();
}

/** Adjust-mode trade-ins for the checkout picker: 'inspected'/'accepted' are
 *  usable (device verified, value locked); 'quoted'/'scheduled'/'revised' are
 *  returned too so checkout can show why they are not usable yet. */
export async function listApplicable(userId: string): Promise<BuybackRequestDto[]> {
  const reqs = await BuybackRequestModel.find({
    userId,
    'payout.mode': 'adjust',
    appliedToOrderId: { $exists: false },
    status: { $in: ['quoted', 'scheduled', 'revised', 'inspected', 'accepted'] },
  }).sort({ createdAt: -1 });
  return reqs.map(toRequestDto);
}

/* ------------------------------ Admin ------------------------------ */

export async function adminListRequests(status?: string): Promise<BuybackRequestDto[]> {
  const filter = status ? { status } : {};
  const reqs = await BuybackRequestModel.find(filter).sort({ createdAt: -1 }).limit(200);
  return reqs.map(toRequestDto);
}

export async function adminUpdateStatus(
  id: string,
  update: BuybackAdminUpdate,
): Promise<BuybackRequestDto> {
  const req = await BuybackRequestModel.findById(id);
  if (!req) throw new ApiError(404, 'BUYBACK_NOT_FOUND', 'Trade-in request not found');
  // A revised price can be set at any stage (typically after inspection / on
  // acceptance); it replaces the shown quote. 'revised' status still requires one.
  if (update.revisedQuote != null) {
    req.revisedQuote = {
      amount: update.revisedQuote,
      at: new Date(),
      ...(update.note ? { note: update.note } : {}),
    };
  } else if (update.status === 'revised') {
    throw new ApiError(400, 'REVISED_QUOTE_REQUIRED', 'A revised amount is required');
  }
  req.status = update.status;
  req.timeline.push({
    status: update.status,
    at: new Date(),
    ...(update.note ? { note: update.note } : {}),
  });
  await req.save();
  emailBuybackStatus(req);
  return toRequestDto(req);
}

/** Admin intake: turn an inspected/accepted buyback device into refurbished stock. */
export async function refurbishFromRequest(
  requestId: string,
  input: RefurbishIntakeInput,
): Promise<{ productId: string; slug: string }> {
  const req = await BuybackRequestModel.findById(requestId);
  if (!req) throw new ApiError(404, 'BUYBACK_NOT_FOUND', 'Trade-in request not found');
  if (!['inspected', 'accepted', 'adjusted', 'paid'].includes(req.status)) {
    throw new ApiError(400, 'NOT_INTAKE_READY', 'Device must be inspected/accepted before refurbishing');
  }
  if (req.refurbishedProductId) {
    throw new ApiError(400, 'ALREADY_REFURBISHED', 'This device is already refurbished stock');
  }
  const device = req.device!;

  const origVariant = await ProductVariantModel.findOne({ sku: device.sku }).lean();
  const origProduct = origVariant
    ? await ProductModel.findById(origVariant.productId).lean()
    : device.productId
      ? await ProductModel.findById(device.productId).lean()
      : null;

  const brandId = device.brandId ?? origProduct?.brandId;
  if (!brandId) throw new ApiError(400, 'BRAND_MISSING', 'Cannot resolve brand for this device');

  const slug = `${device.sku.toLowerCase()}-refurb-${Date.now().toString(36)}`;
  const salePrice = input.salePrice;
  const mrp = input.mrp ?? origVariant?.mrp ?? salePrice;

  const product = await ProductModel.create({
    title: `${device.model} (Refurbished · Grade ${input.grade})`,
    description: `Certified refurbished ${device.model}. ${REFURB_CHECK_COUNT}-point inspection, ${input.warrantyDays}-day warranty.`,
    slug,
    brandId,
    categoryId: origProduct?.categoryId,
    condition: 'refurbished',
    refurb: {
      grade: input.grade,
      warrantyDays: input.warrantyDays,
      checkReport: `${REFURB_CHECK_COUNT}-point inspection`,
      checklist: buildRefurbChecklist(input.grade),
    },
    tags: ['refurbished', device.brand.toLowerCase()],
    is5g: origProduct?.is5g ?? false,
    images: [],
  });

  await ProductVariantModel.create({
    productId: product._id,
    sku: `${slug}-v`.toUpperCase(),
    color: origVariant?.color ?? 'As inspected',
    ramGb: origVariant?.ramGb ?? 6,
    storageGb: origVariant?.storageGb ?? 128,
    mrp,
    price: salePrice,
    stock: input.stock,
  });
  await recomputeAggregates(product._id);

  req.set('refurbishedProductId', product._id);
  req.timeline.push({ status: req.status, at: new Date(), note: `Refurbished as ${slug}` });
  await req.save();

  return { productId: String(product._id), slug: product.slug };
}

/* ------------------------------ Price rules (admin) ------------------------------ */

async function toRuleDto(rule: BuybackPriceRuleDoc, brandName: string): Promise<BuybackPriceRuleDto> {
  return {
    id: String(rule._id),
    sku: rule.sku,
    brand: brandName,
    model: rule.model,
    variant: rule.variant,
    basePrice: rule.basePrice,
    deductionRules: rule.deductionRules.map((d) => ({
      questionKey: d.questionKey,
      optionValue: d.optionValue,
      ...(d.amount != null ? { amount: d.amount } : {}),
      ...(d.percent != null ? { percent: d.percent } : {}),
    })),
    active: rule.active ?? true,
  };
}

export async function listRules(): Promise<BuybackPriceRuleDto[]> {
  const rules = await BuybackPriceRuleModel.find().sort({ model: 1 }).limit(500);
  const brands = await BrandModel.find().lean();
  const brandName = new Map(brands.map((b) => [String(b._id), b.name]));
  return Promise.all(rules.map((r) => toRuleDto(r, brandName.get(String(r.brandId)) ?? '')));
}

export async function createRule(input: object): Promise<BuybackPriceRuleDoc> {
  return BuybackPriceRuleModel.create(input);
}
export async function updateRule(id: string, input: object): Promise<BuybackPriceRuleDoc> {
  const rule = await BuybackPriceRuleModel.findByIdAndUpdate(id, { $set: input }, { new: true });
  if (!rule) throw new ApiError(404, 'RULE_NOT_FOUND', 'Price rule not found');
  return rule;
}
export async function deleteRule(id: string): Promise<void> {
  const rule = await BuybackPriceRuleModel.findByIdAndDelete(id);
  if (!rule) throw new ApiError(404, 'RULE_NOT_FOUND', 'Price rule not found');
}

/* ------------------------------ DTO ------------------------------ */

export function toRequestDto(req: BuybackRequestDoc): BuybackRequestDto {
  const answers: BuybackAnswers = {};
  for (const a of req.answers) answers[a.key] = a.value;

  const device = req.device!;
  const fulfilment = req.fulfilment!;
  const payout = req.payout!;
  const q = req.quote!;
  const addr = fulfilment.address;

  return {
    id: String(req._id),
    device: {
      brand: device.brand,
      model: device.model,
      variant: device.variant,
      sku: device.sku,
    },
    answers,
    quote: {
      sku: device.sku,
      brand: device.brand,
      model: device.model,
      variant: device.variant,
      base: q.base,
      deductions: q.deductions.map((d) => ({ label: d.label, amount: d.amount })),
      finalQuote: q.finalQuote,
      expiresAt: q.expiresAt.toISOString(),
    },
    fulfilment: {
      mode: fulfilment.mode as FulfilmentMode,
      slot: fulfilment.slot,
      ...(addr
        ? {
            address: {
              id: '',
              name: addr.name ?? '',
              phone: addr.phone ?? '',
              line1: addr.line1 ?? '',
              city: addr.city ?? '',
              state: addr.state ?? '',
              pincode: addr.pincode ?? '',
              isDefault: false,
              ...(addr.line2 ? { line2: addr.line2 } : {}),
            },
          }
        : {}),
    },
    payout: { mode: payout.mode as PayoutMode },
    status: req.status as BuybackStatus,
    timeline: req.timeline.map((t) => ({
      status: t.status as BuybackStatus,
      at: (t.at ?? new Date()).toISOString(),
      ...(t.note ? { note: t.note } : {}),
    })),
    createdAt: (req.createdAt ?? new Date()).toISOString(),
    ...(req.revisedQuote
      ? {
          revisedQuote: {
            amount: req.revisedQuote.amount,
            at: (req.revisedQuote.at ?? new Date()).toISOString(),
            ...(req.revisedQuote.note ? { note: req.revisedQuote.note } : {}),
          },
        }
      : {}),
    ...(req.appliedToOrderId ? { appliedToOrderId: String(req.appliedToOrderId) } : {}),
  };
}
