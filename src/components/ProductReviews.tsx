import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, LogIn, Star } from 'lucide-react';
import type { Product, ProductReview } from '../types';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { fetchApprovedReviews, submitReview } from '../services/reviewService';
import { StarRating } from './StarRating';

const inputClass =
  'w-full bg-[#071A36] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-[#F8F3E8]/80 mb-1.5';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Customer reviews section on the product page: average rating, approved
 * review list, and a write-a-review form for logged-in customers.
 * Submissions are moderated — they appear only after the owner approves
 * them in Admin → Reviews. Before the top-bundle migration runs the list
 * is simply empty and submissions explain reviews are not switched on yet.
 */
export const ProductReviews: React.FC<{ product: Product }> = ({ product }) => {
  const { user, displayName, loading: authLoading } = useCustomerAuth();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [name, setName] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchApprovedReviews(product.id).then(({ reviews: loaded }) => {
      if (!cancelled) {
        setReviews(loaded);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  useEffect(() => {
    if (displayName) setName((prev) => prev || displayName);
  }, [displayName]);

  const average =
    reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (rating < 1) {
      setFormMsg({ ok: false, text: 'Please tap the stars to give a rating.' });
      return;
    }
    if (!reviewText.trim()) {
      setFormMsg({ ok: false, text: 'Please write a few words about this product.' });
      return;
    }
    setSubmitting(true);
    setFormMsg(null);
    const result = await submitReview({
      product,
      userId: user.id,
      customerName: name,
      rating,
      review: reviewText
    });
    setSubmitting(false);
    if (result.success) {
      setFormMsg({
        ok: true,
        text: 'Thank you! Your review has been submitted and will appear here after approval.'
      });
      setRating(0);
      setReviewText('');
    } else {
      setFormMsg({ ok: false, text: result.error ?? 'Could not submit your review.' });
    }
  };

  return (
    <section aria-label="Customer reviews" className="mt-14">
      <h2 className="font-serif-display text-2xl font-bold text-white mb-4">Customer reviews</h2>

      {loading ? (
        <p className="text-sm text-gray-400 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading reviews&hellip;
        </p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-gray-400">
          No reviews yet for this product. Bought it? Be the first to share how it was.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <span className="text-3xl font-extrabold text-[#C99A3E]">{average.toFixed(1)}</span>
            <StarRating value={average} starClassName="w-5 h-5" />
            <span className="text-sm text-gray-400">
              {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
            </span>
          </div>
          <ul className="space-y-4">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="bg-[#0B2545]/60 border border-white/10 rounded-2xl p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-bold text-white">{review.customer_name}</span>
                  <span className="text-[11px] text-gray-500">{formatDate(review.created_at)}</span>
                </div>
                <StarRating value={review.rating} starClassName="w-3.5 h-3.5" className="mb-2" />
                <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">
                  {review.review}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Write a review */}
      <div className="mt-8 bg-[#0B2545]/60 border border-[#C99A3E]/25 rounded-3xl p-5 sm:p-6">
        <h3 className="font-serif-display text-lg font-bold text-white mb-3">Write a review</h3>
        {authLoading ? (
          <p className="text-sm text-gray-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Checking your login&hellip;
          </p>
        ) : !user ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-sm text-gray-300 flex-1">
              Log in to review this product — it helps other customers choose.
            </p>
            <Link
              to="/login"
              state={{ from: `/product/${encodeURIComponent(product.id)}` }}
              className="inline-flex items-center justify-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-sm px-5 py-3 rounded-xl transition-colors shrink-0"
            >
              <LogIn className="w-4 h-4" /> Log in to review
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {formMsg && (
              <div
                role="status"
                className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                  formMsg.ok
                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/60 border-red-500/40 text-red-200'
                }`}
              >
                {formMsg.ok && <Check className="w-4 h-4 shrink-0" />}
                <span>{formMsg.text}</span>
              </div>
            )}
            <div>
              <span className={labelClass}>Your rating</span>
              <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (hoverRating || rating) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} star${star === 1 ? '' : 's'}`}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C99A3E]"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          active ? 'fill-[#C99A3E] text-[#C99A3E]' : 'text-gray-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="review-name" className={labelClass}>
                  Your name
                </label>
                <input
                  id="review-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="review-text" className={labelClass}>
                Your review
              </label>
              <textarea
                id="review-text"
                rows={3}
                maxLength={1000}
                placeholder="How was the quality? Did it make the celebration special?"
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit review
            </button>
            <p className="text-[11px] text-gray-500">
              Reviews appear on this page after the shop approves them.
            </p>
          </form>
        )}
      </div>
    </section>
  );
};
