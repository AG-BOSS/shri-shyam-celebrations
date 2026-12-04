import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Clock, RefreshCw, Star, Trash2, X } from 'lucide-react';
import type { ProductReview } from '../../types';
import { fetchAllReviews, setReviewApproved, deleteReview } from '../../services/reviewService';
import { StarRating } from '../../components/StarRating';

type Filter = 'pending' | 'approved' | 'all';

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * Review moderation. Customer reviews are submitted unapproved and only
 * become public here: Approve publishes, Reject deletes the review
 * permanently, and an approved review can be unpublished or deleted.
 */
export const AdminReviews: React.FC = () => {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableMissing, setTableMissing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('pending');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await fetchAllReviews();
    setReviews(result.reviews);
    setTableMissing(Boolean(result.tableMissing));
    setError(result.tableMissing ? null : (result.error ?? null));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingCount = useMemo(() => reviews.filter((r) => !r.approved).length, [reviews]);
  const approvedCount = reviews.length - pendingCount;

  const visible = useMemo(
    () =>
      filter === 'all'
        ? reviews
        : reviews.filter((r) => (filter === 'approved' ? r.approved : !r.approved)),
    [reviews, filter]
  );

  const handleApprove = async (review: ProductReview, approved: boolean) => {
    setUpdatingId(review.id);
    setActionError(null);
    const result = await setReviewApproved(review.id, approved);
    setUpdatingId(null);
    if (result.success) {
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, approved } : r)));
    } else {
      setActionError(result.error ?? 'Could not update the review.');
    }
  };

  const handleDelete = async (review: ProductReview, verb: 'Reject' | 'Delete') => {
    const confirmed = window.confirm(
      `${verb} this review by ${review.customer_name} for "${review.product_name}"? This permanently deletes it.`
    );
    if (!confirmed) return;
    setUpdatingId(review.id);
    setActionError(null);
    const result = await deleteReview(review.id);
    setUpdatingId(null);
    if (result.success) {
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
    } else {
      setActionError(result.error ?? 'Could not delete the review.');
    }
  };

  const filterButton = (value: Filter, label: string, count: number) => (
    <button
      key={value}
      onClick={() => setFilter(value)}
      aria-pressed={filter === value}
      className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${
        filter === value
          ? 'bg-[#C99A3E] text-[#071A36] border-[#C99A3E]'
          : 'bg-[#0A2540] text-white/70 border-white/10 hover:border-[#C99A3E]/50 hover:text-white'
      }`}
    >
      {label} ({count})
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-2xl font-bold text-white flex items-center gap-2">
            <Star className="w-6 h-6 text-[#C99A3E]" /> Customer Reviews
          </h1>
          <p className="text-sm text-white/60 mt-1">
            Reviews appear on product pages only after you approve them here.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 text-xs font-bold bg-[#0A2540] border border-white/10 hover:border-[#C99A3E]/50 text-white px-4 py-2.5 rounded-full transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {tableMissing && (
        <div className="bg-amber-500/10 border border-amber-500/40 text-amber-200 rounded-2xl p-4 text-sm leading-relaxed">
          Reviews are not switched on yet. Run{' '}
          <code className="font-mono text-xs bg-black/30 px-1.5 py-0.5 rounded">
            supabase/migrations/20261204030000_top_bundle.sql
          </code>{' '}
          in the Supabase SQL Editor (see FIXES_SETUP.md), then refresh this page.
        </div>
      )}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/40 text-rose-200 rounded-2xl p-4 text-sm">
          Could not load reviews: {error}
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="bg-rose-500/10 border border-rose-500/40 text-rose-200 rounded-2xl p-4 text-sm"
        >
          {actionError}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {filterButton('pending', 'Pending approval', pendingCount)}
        {filterButton('approved', 'Approved', approvedCount)}
        {filterButton('all', 'All', reviews.length)}
      </div>

      {loading ? (
        <p className="text-sm text-white/60">Loading reviews&hellip;</p>
      ) : visible.length === 0 ? (
        <div className="bg-[#071A36] border border-white/10 rounded-3xl p-8 text-center text-sm text-white/60">
          {filter === 'pending'
            ? 'No reviews waiting for approval. New customer reviews will appear here.'
            : filter === 'approved'
              ? 'No approved reviews yet.'
              : 'No reviews yet. Customers can review products from the product page after logging in.'}
        </div>
      ) : (
        <ul className="space-y-4">
          {visible.map((review) => (
            <li
              key={review.id}
              className="bg-[#071A36] border border-white/10 rounded-3xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    to={`/product/${encodeURIComponent(review.product_id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-white hover:text-[#C99A3E] transition-colors"
                  >
                    {review.product_name}
                  </Link>
                  <p className="text-xs text-white/50 mt-0.5">
                    by {review.customer_name} • {formatDateTime(review.created_at)}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border ${
                    review.approved
                      ? 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {review.approved ? (
                    <>
                      <Check className="w-3 h-3" /> Approved
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3" /> Pending
                    </>
                  )}
                </span>
              </div>

              <StarRating value={review.rating} starClassName="w-4 h-4" />
              <p className="text-sm text-white/80 leading-relaxed whitespace-pre-line">
                {review.review}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {!review.approved ? (
                  <>
                    <button
                      onClick={() => void handleApprove(review, true)}
                      disabled={updatingId === review.id}
                      className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#277A45] hover:bg-[#2f8f52] disabled:opacity-50 text-white px-4 py-2.5 rounded-full transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => void handleDelete(review, 'Reject')}
                      disabled={updatingId === review.id}
                      className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 text-rose-300 border border-rose-500/40 px-4 py-2.5 rounded-full transition-colors"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => void handleApprove(review, false)}
                    disabled={updatingId === review.id}
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#0A2540] hover:border-[#C99A3E]/60 disabled:opacity-50 text-white border border-white/15 px-4 py-2.5 rounded-full transition-colors"
                  >
                    <Clock className="w-3.5 h-3.5" /> Unpublish
                  </button>
                )}
                <button
                  onClick={() => void handleDelete(review, 'Delete')}
                  disabled={updatingId === review.id}
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-transparent hover:bg-rose-500/10 disabled:opacity-50 text-rose-300 border border-rose-500/30 px-4 py-2.5 rounded-full transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminReviews;
