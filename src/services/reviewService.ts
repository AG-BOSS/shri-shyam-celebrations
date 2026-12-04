import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';
import type { Product, ProductReview, ReviewSummary } from '../types';

/**
 * Customer product reviews (product_reviews table, created by
 * supabase/migrations/20261204030000_top_bundle.sql).
 *
 * Moderation model: a logged-in customer submits a review with
 * approved = false; it becomes public only after the owner approves it in
 * Admin → Reviews. RLS enforces this: the public can read approved reviews
 * only, customers can insert only their own unapproved reviews, and only
 * admins can read everything / approve / delete.
 *
 * Everything fails soft before the migration runs: product pages show no
 * reviews and the admin page shows a "run the migration" note.
 */

const warn = (where: string, message: string) => console.warn(`[reviews] ${where}: ${message}`);

export interface ReviewsResult {
  reviews: ProductReview[];
  tableMissing?: boolean;
  error?: string;
}

/** Approved reviews for one product, newest first (public). */
export async function fetchApprovedReviews(productId: string): Promise<ReviewsResult> {
  if (!isSupabaseConfigured()) return { reviews: [] };
  try {
    const { data, error } = await supabase
      .from('product_reviews')
      .select('*')
      .eq('product_id', productId)
      .eq('approved', true)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      warn('fetchApprovedReviews', error.message);
      return { reviews: [], tableMissing: isMissingTableError(error), error: error.message };
    }
    return { reviews: data ?? [] };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchApprovedReviews', message);
    return { reviews: [], error: message };
  }
}

// --- Rating summaries for product cards -------------------------------------
// One shared fetch of every approved review's (product_id, rating),
// aggregated client-side and cached for the page session, so rendering
// 100+ product cards never causes N+1 queries.
let summariesPromise: Promise<Map<string, ReviewSummary>> | null = null;

export function fetchReviewSummaries(): Promise<Map<string, ReviewSummary>> {
  if (!summariesPromise) {
    summariesPromise = (async () => {
      const summaries = new Map<string, ReviewSummary>();
      if (!isSupabaseConfigured()) return summaries;
      try {
        const { data, error } = await supabase
          .from('product_reviews')
          .select('product_id, rating')
          .eq('approved', true)
          .limit(5000);
        if (error) {
          warn('fetchReviewSummaries', error.message);
          return summaries;
        }
        const totals = new Map<string, { sum: number; count: number }>();
        for (const row of data ?? []) {
          const entry = totals.get(row.product_id) ?? { sum: 0, count: 0 };
          entry.sum += row.rating;
          entry.count += 1;
          totals.set(row.product_id, entry);
        }
        for (const [productId, { sum, count }] of totals) {
          summaries.set(productId, { average: sum / count, count });
        }
        return summaries;
      } catch (err) {
        warn('fetchReviewSummaries', err instanceof Error ? err.message : 'unknown error');
        return summaries;
      }
    })();
  }
  return summariesPromise;
}

/** Submit a review as the logged-in customer; it stays hidden until approved. */
export async function submitReview(input: {
  product: Product;
  userId: string;
  customerName: string;
  rating: number;
  review: string;
}): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Reviews are not set up yet. Please try again later.' };
  }
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  try {
    const { error } = await supabase.from('product_reviews').insert({
      product_id: input.product.id,
      product_name: input.product.name,
      user_id: input.userId,
      customer_name: input.customerName.trim() || 'Customer',
      rating,
      review: input.review.trim(),
      approved: false
    });
    if (error) {
      warn('submitReview', error.message);
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: isMissingTableError(error)
          ? 'Reviews are not switched on yet. Please try again later.'
          : error.message
      };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('submitReview', message);
    return { success: false, error: message };
  }
}

// --- Admin moderation --------------------------------------------------------

/** All reviews (pending + approved), newest first. Admin RLS required. */
export async function fetchAllReviews(): Promise<ReviewsResult> {
  if (!isSupabaseConfigured()) return { reviews: [], error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('product_reviews')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) {
      warn('fetchAllReviews', error.message);
      return { reviews: [], tableMissing: isMissingTableError(error), error: error.message };
    }
    return { reviews: data ?? [] };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchAllReviews', message);
    return { reviews: [], error: message };
  }
}

export async function setReviewApproved(
  reviewId: string,
  approved: boolean
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('product_reviews')
      .update({ approved })
      .eq('id', reviewId)
      .select('id');
    if (error) {
      warn('setReviewApproved', error.message);
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error:
          'Review was not updated. Check that your account is an admin and the top-bundle migration has been run.'
      };
    }
    summariesPromise = null; // card ratings should reflect the change
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('setReviewApproved', message);
    return { success: false, error: message };
  }
}

export async function deleteReview(
  reviewId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('product_reviews')
      .delete()
      .eq('id', reviewId)
      .select('id');
    if (error) {
      warn('deleteReview', error.message);
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error:
          'Review was not deleted. Check that your account is an admin and the top-bundle migration has been run.'
      };
    }
    summariesPromise = null;
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('deleteReview', message);
    return { success: false, error: message };
  }
}
