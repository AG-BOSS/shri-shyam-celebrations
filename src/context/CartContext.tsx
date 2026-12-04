import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { Product, CartItem } from '../types';
import { useCustomerAuth } from './CustomerAuthContext';
import { fetchSavedCart, syncSavedCart } from '../services/customerService';

interface CartContextType {
  items: CartItem[];
  isOpen: boolean;
  totalItems: number;
  distinctCount: number;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: Product, quantity?: number) => void;
  addMultipleToCart: (products: Product[]) => void;
  /** Add several products with quantities at once (e.g. reorder). Does not
   *  open the cart or show the single-item toast; the caller confirms. */
  addItemsToCart: (entries: Array<{ product: Product; quantity: number }>) => void;
  updateQuantity: (productId: string, delta: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  feedbackProduct: { id: string; name: string; quantity: number } | null;
  dismissFeedback: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = 'shri_shyam_cart';
// Which customer's account the local cart belongs to. Prevents double-merging
// on reload and stops one customer seeing another's cart on a shared device.
const OWNER_KEY = 'shri_shyam_cart_owner';

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useCustomerAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [feedbackProduct, setFeedbackProduct] = useState<{ id: string; name: string; quantity: number } | null>(null);

  // Initialize cart from localStorage with safe fallback
  const [items, setItems] = useState<CartItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (item: any) =>
              item &&
              item.product &&
              typeof item.product.id === 'string' &&
              typeof item.quantity === 'number' &&
              item.quantity >= 1
          );
        }
      }
    } catch (err) {
      console.warn('Failed to parse cart from localStorage, starting empty:', err);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
    return [];
  });

  // Sync to localStorage whenever items change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (err) {
      console.warn('Failed to save cart to localStorage:', err);
    }
  }, [items]);

  // --- Customer account cart sync -------------------------------------------
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const prevUserIdRef = useRef<string | null>(null);
  const mergedForRef = useRef<string | null>(null);
  const [syncReadyFor, setSyncReadyFor] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    const userId = user?.id ?? null;

    if (!userId) {
      // Signed out: clear the local cart so the next person on this device
      // does not see it. The account cart stays saved in the database.
      if (prevUserIdRef.current) {
        setItems([]);
        try {
          localStorage.removeItem(OWNER_KEY);
        } catch {}
      }
      prevUserIdRef.current = null;
      mergedForRef.current = null;
      setSyncReadyFor(null);
      return;
    }

    if (mergedForRef.current === userId) return;
    mergedForRef.current = userId;
    prevUserIdRef.current = userId;
    let cancelled = false;

    (async () => {
      let owner: string | null = null;
      try {
        owner = localStorage.getItem(OWNER_KEY);
      } catch {}
      const saved = await fetchSavedCart(userId);
      if (cancelled) return;
      if (saved === null) {
        // Tables missing/unreachable: keep the local cart working as-is.
        console.warn('[cart] Saved cart unavailable; using local cart only.');
        return;
      }
      if (owner === userId) {
        // Same customer returning on this device: local cart already is
        // their account cart (possibly with unsynced edits) — keep it.
      } else if (owner) {
        // A different customer's cart was on this device: replace it.
        setItems(saved);
      } else {
        // Guest cart merging into the account cart (quantities add up).
        const merged = [...saved];
        for (const guestItem of itemsRef.current) {
          const idx = merged.findIndex((i) => i.product.id === guestItem.product.id);
          if (idx > -1) {
            merged[idx] = { ...merged[idx], quantity: merged[idx].quantity + guestItem.quantity };
          } else {
            merged.push(guestItem);
          }
        }
        setItems(merged);
      }
      try {
        localStorage.setItem(OWNER_KEY, userId);
      } catch {}
      setSyncReadyFor(userId);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  // Persist cart changes to the customer's account (debounced, fail-soft).
  useEffect(() => {
    const userId = user?.id;
    if (!userId || syncReadyFor !== userId) return;
    const timer = setTimeout(() => {
      void syncSavedCart(userId, items);
    }, 600);
    return () => clearTimeout(timer);
  }, [items, user, syncReadyFor]);

  // Auto-dismiss feedback toast after 2.5 seconds
  useEffect(() => {
    if (!feedbackProduct) return;
    const timer = setTimeout(() => {
      setFeedbackProduct(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [feedbackProduct]);

  const openCart = () => setIsOpen(true);
  const closeCart = () => setIsOpen(false);
  const dismissFeedback = () => setFeedbackProduct(null);

  const addToCart = (product: Product, quantity = 1) => {
    const qtyToAdd = Math.max(1, Math.floor(quantity));
    setItems((prev) => {
      const existingIndex = prev.findIndex((item) => item.product.id === product.id);
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + qtyToAdd
        };
        return updated;
      }
      return [...prev, { product, quantity: qtyToAdd }];
    });

    setFeedbackProduct({ id: product.id, name: product.name, quantity: qtyToAdd });
  };

  const addMultipleToCart = (products: Product[]) => {
    setItems((prev) => {
      let updated = [...prev];
      products.forEach((prod) => {
        const idx = updated.findIndex((item) => item.product.id === prod.id);
        if (idx > -1) {
          updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + 1 };
        } else {
          updated.push({ product: prod, quantity: 1 });
        }
      });
      return updated;
    });
    setIsOpen(true);
  };

  const addItemsToCart = (entries: Array<{ product: Product; quantity: number }>) => {
    setItems((prev) => {
      let updated = [...prev];
      entries.forEach(({ product, quantity }) => {
        const qtyToAdd = Math.max(1, Math.floor(quantity) || 1);
        const idx = updated.findIndex((item) => item.product.id === product.id);
        if (idx > -1) {
          updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + qtyToAdd };
        } else {
          updated.push({ product, quantity: qtyToAdd });
        }
      });
      return updated;
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.product.id === productId) {
          const newQty = item.quantity + delta;
          // Keep minimum quantity of 1 (remove is handled via removeItem)
          return newQty >= 1 ? { ...item, quantity: newQty } : item;
        }
        return item;
      })
    );
  };

  const setQuantity = (productId: string, quantity: number) => {
    const safeQty = Math.max(1, Math.floor(quantity));
    setItems((prev) =>
      prev.map((item) => {
        if (item.product.id === productId) {
          return { ...item, quantity: safeQty };
        }
        return item;
      })
    );
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setItems([]);
  };

  // Total quantity across all products (e.g. 5 balloons + 1 cake topper = 6)
  const totalItems = items.reduce((acc, item) => acc + (item.quantity || 1), 0);
  const distinctCount = items.length;

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        totalItems,
        distinctCount,
        openCart,
        closeCart,
        addToCart,
        addMultipleToCart,
        addItemsToCart,
        updateQuantity,
        setQuantity,
        removeItem,
        clearCart,
        feedbackProduct,
        dismissFeedback
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
