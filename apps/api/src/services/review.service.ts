import type { Types } from 'mongoose';
import type {
  ReviewDto,
  ReviewEligibilityDto,
  ReviewInput,
  ReviewStatus,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { ReviewModel, type ReviewDoc } from '../models/review.model';
import { ProductModel } from '../models/product.model';
import { OrderModel } from '../models/order.model';
import { UserModel } from '../models/user.model';

const FULFILLED = ['confirmed', 'packed', 'shipped', 'delivered'];

function maskAuthor(name?: string | null, mobile?: string | null): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    const first = parts[0] ?? '';
    const lastInitial = parts.length > 1 ? `${parts[parts.length - 1]?.[0] ?? ''}.` : '';
    return `${first} ${lastInitial}`.trim();
  }
  if (mobile) return `${mobile.slice(0, 3)}•••••${mobile.slice(-2)}`;
  return 'Verified buyer';
}

function toReviewDto(review: ReviewDoc): ReviewDto {
  return {
    id: String(review._id),
    rating: review.rating,
    body: review.body,
    author: review.author,
    status: review.status as ReviewStatus,
    productSlug: review.productSlug,
    createdAt: (review.createdAt ?? new Date()).toISOString(),
    ...(review.title ? { title: review.title } : {}),
  };
}

/** Has the user bought (fulfilled) this product, and not yet reviewed it? */
export async function getEligibility(userId: string, slug: string): Promise<ReviewEligibilityDto> {
  const product = await ProductModel.findOne({ slug }).lean();
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  const existing = await ReviewModel.findOne({ userId, productId: product._id }).lean();
  if (existing) {
    return { canReview: false, alreadyReviewed: true, reason: 'You have already reviewed this product' };
  }
  const order = await OrderModel.findOne({
    userId,
    'items.productSlug': slug,
    status: { $in: FULFILLED },
  }).lean();
  if (!order) {
    return {
      canReview: false,
      alreadyReviewed: false,
      reason: 'Only customers with a fulfilled order for this product can review it',
    };
  }
  return { canReview: true, alreadyReviewed: false };
}

export async function createReview(
  userId: string,
  slug: string,
  input: ReviewInput,
): Promise<ReviewDto> {
  const product = await ProductModel.findOne({ slug });
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const existing = await ReviewModel.findOne({ userId, productId: product._id });
  if (existing) throw new ApiError(409, 'ALREADY_REVIEWED', 'You have already reviewed this product');

  const order = await OrderModel.findOne({
    userId,
    'items.productSlug': slug,
    status: { $in: FULFILLED },
  });
  if (!order) {
    throw new ApiError(
      403,
      'NOT_VERIFIED_BUYER',
      'Only customers with a fulfilled order for this product can review it',
    );
  }

  const user = await UserModel.findById(userId).lean();
  const review = await ReviewModel.create({
    userId,
    productId: product._id,
    productSlug: slug,
    orderId: order._id,
    rating: input.rating,
    body: input.body,
    author: maskAuthor(user?.name, user?.mobile),
    status: 'pending',
    ...(input.title ? { title: input.title } : {}),
  });
  return toReviewDto(review);
}

/** Public: approved reviews for a product. */
export async function listApproved(slug: string): Promise<ReviewDto[]> {
  const reviews = await ReviewModel.find({ productSlug: slug, status: 'approved' })
    .sort({ createdAt: -1 })
    .limit(100);
  return reviews.map(toReviewDto);
}

export async function adminList(status?: string): Promise<ReviewDto[]> {
  const filter = status ? { status } : {};
  const reviews = await ReviewModel.find(filter).sort({ createdAt: -1 }).limit(200);
  return reviews.map(toReviewDto);
}

export async function moderate(id: string, status: 'approved' | 'rejected'): Promise<ReviewDto> {
  const review = await ReviewModel.findByIdAndUpdate(id, { $set: { status } }, { new: true });
  if (!review) throw new ApiError(404, 'REVIEW_NOT_FOUND', 'Review not found');
  await recomputeProductRating(review.productId);
  return toReviewDto(review);
}

/** Recompute ratingAvg/ratingCount from APPROVED reviews only. */
export async function recomputeProductRating(productId: Types.ObjectId): Promise<void> {
  const stats = await ReviewModel.aggregate<{ avg: number; count: number }>([
    { $match: { productId, status: 'approved' } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const avg = stats[0]?.avg ?? 0;
  const count = stats[0]?.count ?? 0;
  await ProductModel.findByIdAndUpdate(productId, {
    ratingAvg: Math.round(avg * 10) / 10,
    ratingCount: count,
  });
}
