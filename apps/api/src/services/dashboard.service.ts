import type { DashboardDto } from '@mobile-planet/types';
import { OrderModel } from '../models/order.model';
import { BuybackRequestModel } from '../models/buyback-request.model';
import { ProductVariantModel } from '../models/product-variant.model';
import { ProductModel } from '../models/product.model';
import { ReviewModel } from '../models/review.model';

const LOW_STOCK_THRESHOLD = 5;
const SALES_WINDOW_DAYS = 14;
const TZ = 'Asia/Kolkata';

/**
 * Orders that count as revenue: settled online payments plus COD orders that
 * are moving through fulfilment (COD stays paymentStatus=pending until cash is
 * collected, so filtering on 'paid' alone hides the entire COD business).
 * Cancelled and refunded orders never match either branch.
 */
const REVENUE_MATCH = {
  $or: [
    { paymentStatus: 'paid' },
    {
      paymentMethod: 'cod',
      paymentStatus: 'pending',
      status: { $in: ['confirmed', 'packed', 'shipped', 'delivered'] },
    },
  ],
};

/** Order revenue net of partial refunds (fully refunded orders never match). */
const NET_REVENUE = { $subtract: ['$totals.total', { $ifNull: ['$refundAmount', 0] }] };

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }); // YYYY-MM-DD

function dayKey(d: Date): string {
  return dayFormat.format(d);
}

/** Aggregate the numbers the admin dashboard needs in a handful of queries. */
export async function getDashboard(): Promise<DashboardDto> {
  const since = new Date(Date.now() - SALES_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const [salesRows, topRows, buybackRows, lowVariants, totalsRow, pendingReviews] =
    await Promise.all([
      // Sales over time: revenue orders in the window, grouped by day (IST).
      OrderModel.aggregate<{ _id: string; orders: number; revenue: number }>([
        { $match: { ...REVENUE_MATCH, createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } },
            orders: { $sum: 1 },
            revenue: { $sum: NET_REVENUE },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      // Top products by units sold, from revenue orders.
      OrderModel.aggregate<{ _id: string; title: string; qty: number; revenue: number }>([
        { $match: REVENUE_MATCH },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productSlug',
            title: { $first: '$items.title' },
            qty: { $sum: '$items.qty' },
            revenue: { $sum: '$items.lineTotal' },
          },
        },
        { $sort: { qty: -1 } },
        { $limit: 5 },
      ]),
      // Buyback volume + value by status.
      BuybackRequestModel.aggregate<{ _id: string; count: number; value: number }>([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            value: { $sum: { $ifNull: ['$revisedQuote.amount', '$quote.finalQuote'] } },
          },
        },
      ]),
      // Low-stock variants.
      ProductVariantModel.find({ stock: { $lte: LOW_STOCK_THRESHOLD } })
        .sort({ stock: 1 })
        .limit(20)
        .lean(),
      OrderModel.aggregate<{ _id: null; orders: number; revenue: number }>([
        { $match: REVENUE_MATCH },
        { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: NET_REVENUE } } },
      ]),
      ReviewModel.countDocuments({ status: 'pending' }),
    ]);

  // Fill any missing days in the window with zeroes so the chart is continuous.
  const salesMap = new Map(salesRows.map((r) => [r._id, r]));
  const salesByDay: DashboardDto['salesByDay'] = [];
  for (let i = SALES_WINDOW_DAYS - 1; i >= 0; i--) {
    const key = dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000));
    const row = salesMap.get(key);
    salesByDay.push({ date: key, orders: row?.orders ?? 0, revenue: row?.revenue ?? 0 });
  }

  const byStatus: Record<string, number> = {};
  let buybackTotal = 0;
  let buybackValue = 0;
  for (const r of buybackRows) {
    byStatus[r._id] = r.count;
    buybackTotal += r.count;
    if (r._id === 'paid' || r._id === 'adjusted') buybackValue += r.value;
  }

  // Resolve product titles for low-stock variants.
  const productIds = [...new Set(lowVariants.map((v) => String(v.productId)))];
  const products = await ProductModel.find({ _id: { $in: productIds } })
    .select('title')
    .lean();
  const titleById = new Map(products.map((p) => [String(p._id), p.title]));

  const totals = totalsRow[0] ?? { orders: 0, revenue: 0 };

  return {
    salesByDay,
    topProducts: topRows.map((r) => ({
      slug: r._id,
      title: r.title,
      qty: r.qty,
      revenue: r.revenue,
    })),
    buyback: { total: buybackTotal, byStatus, value: buybackValue },
    lowStock: lowVariants.map((v) => ({
      sku: v.sku,
      title: titleById.get(String(v.productId)) ?? v.sku,
      stock: v.stock ?? 0,
    })),
    totals: { orders: totals.orders, revenue: totals.revenue, pendingReviews },
  };
}
