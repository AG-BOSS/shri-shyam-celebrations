import type { Product } from '../types';

/**
 * "Share on WhatsApp" helpers. Sharing uses https://wa.me/?text=... (no
 * phone number), which opens WhatsApp's contact picker so the customer can
 * forward the product to family/friends — this is different from the
 * enquiry buttons, which message the shop number directly.
 *
 * The shared link is always the absolute live product-page URL, even when
 * the site is being previewed on localhost, so shared links always work.
 */

export const SITE_ORIGIN = 'https://shri-shyam-celebrations-g2jm.vercel.app';

export const productPageUrl = (product: Pick<Product, 'id'>): string =>
  `${SITE_ORIGIN}/product/${encodeURIComponent(product.id)}`;

export const productPriceLabel = (product: Product): string =>
  product.numericPrice > 0 && !/price on request/i.test(product.price)
    ? `₹${product.numericPrice.toLocaleString('en-IN')}`
    : 'Price on Request';

export const productShareText = (product: Product): string =>
  [
    `Check this out at Shri Shyam Celebrations: ${product.name}`,
    `Price: ${productPriceLabel(product)}${product.unit ? ` (${product.unit})` : ''}`,
    productPageUrl(product)
  ].join('\n');

export const whatsappShareUrl = (product: Product): string =>
  `https://wa.me/?text=${encodeURIComponent(productShareText(product))}`;

/** Opens WhatsApp's share/contact picker with the product prefilled. */
export const shareProductOnWhatsApp = (product: Product): void => {
  window.open(whatsappShareUrl(product), '_blank', 'noopener,noreferrer');
};

/**
 * Copy-link fallback for customers who would rather paste the link
 * somewhere else. Returns false when the clipboard is unavailable
 * (older browser / non-secure context) so callers can say so honestly.
 */
export const copyProductLink = async (product: Product): Promise<boolean> => {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(productPageUrl(product));
    return true;
  } catch {
    return false;
  }
};
