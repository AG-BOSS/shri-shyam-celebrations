import React from 'react';
import { Link } from 'react-router-dom';
import { Store, Heart, ShoppingBag, User } from 'lucide-react';

interface MobileBottomBarProps {
  cartCount: number;
  onOpenCart: () => void;
}

const itemClass =
  'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-gray-200 hover:text-[#C99A3E] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#C99A3E] transition-colors';

/**
 * Fixed mobile navigation (hidden on md+). z-40 keeps it below the cart
 * drawer (z-50). Parent should add bottom padding to page content on mobile
 * so the bar does not cover the footer.
 */
export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({ cartCount, onOpenCart }) => (
  <nav
    aria-label="Mobile"
    className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-[#071A36]/95 backdrop-blur-md border-t border-[#C99A3E]/25 shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
  >
    <div className="grid grid-cols-4">
      <a href="#shop" className={itemClass} aria-label="Shop">
        <Store className="w-5 h-5" aria-hidden="true" />
        <span>Shop</span>
      </a>
      <Link to="/account" className={itemClass} aria-label="Wishlist">
        <Heart className="w-5 h-5" aria-hidden="true" />
        <span>Wishlist</span>
      </Link>
      <button
        type="button"
        onClick={onOpenCart}
        className={`${itemClass} relative`}
        aria-label={cartCount > 0 ? `Open cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Open cart'}
      >
        <span className="relative">
          <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C99A3E] text-[#071A36] text-[10px] font-bold flex items-center justify-center leading-none">
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          )}
        </span>
        <span>Cart</span>
      </button>
      <Link to="/account" className={itemClass} aria-label="Account">
        <User className="w-5 h-5" aria-hidden="true" />
        <span>Account</span>
      </Link>
    </div>
  </nav>
);

export default MobileBottomBar;
