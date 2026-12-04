import React from 'react';
import { Star } from 'lucide-react';

/**
 * Read-only star display for an average rating (e.g. 4.3 → 4 full stars
 * plus a partially-filled fifth). The partial fill is a clipped overlay so
 * the average is shown honestly rather than rounded to whole stars.
 */
export const StarRating: React.FC<{
  value: number;
  className?: string;
  starClassName?: string;
}> = ({ value, className = '', starClassName = 'w-4 h-4' }) => {
  const clamped = Math.min(5, Math.max(0, value));
  return (
    <span
      className={`relative inline-flex shrink-0 ${className}`}
      role="img"
      aria-label={`Rated ${clamped.toFixed(1)} out of 5 stars`}
    >
      <span className="flex gap-0.5 text-gray-600">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={starClassName} />
        ))}
      </span>
      <span
        className="absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${(clamped / 5) * 100}%` }}
        aria-hidden="true"
      >
        <span className="flex gap-0.5 text-[#C99A3E]">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className={`${starClassName} fill-[#C99A3E] shrink-0`} />
          ))}
        </span>
      </span>
    </span>
  );
};
