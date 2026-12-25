import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, getOtpSessionToken, hasActiveSession, logOut, subscribeOtpSession } from '../lib/firebase.ts';
import { formatPriceForCountry, getCountryByCode, type CountryCurrency } from '../lib/format.ts';
import type { CartState, Product, UserAccount, UserProfile } from '../types/store.ts';

interface Toast {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

interface GuestCartItem {
  id: number;
  product: Product;
  size: string;
  color: string;
  quantity: number;
}

interface StoreContextValue {
  firebaseUser: FirebaseUser | null;
  account: UserAccount | null;
  profile: UserProfile | null;
  authLoading: boolean;
  cart: CartState;
  wishlistIds: number[];
  toasts: Toast[];
  showToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
  dismissToast: (id: number) => void;
  refreshAccount: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  addToCart: (product: Product, size: string, color: string, quantity?: number) => Promise<void>;
  updateCartQuantity: (itemId: number, quantity: number) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<{ ok: boolean; error?: string }>;
  toggleWishlist: (product: Product) => Promise<void>;
  signOutUser: () => Promise<void>;
  countryCode: string;
  country: CountryCurrency;
  setCountryCode: (code: string) => void;
  formatPrice: (amountInr: number) => string;
}

const EMPTY_CART: CartState = {
  items: [],
  coupon: null,
  subtotalInr: 0,
  discountInr: 0,
  shippingInr: 0,
  totalInr: 0,
  itemCount: 0,
};

const GUEST_CART_KEY = 'kala_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'kala_guest_wishlist_v1';
const COUNTRY_STORAGE_KEY = 'kala_country_v1';

const StoreContext = createContext<StoreContextValue | null>(null);

function computeGuestCart(list: GuestCartItem[]): CartState {
  const items = list.map((g) => {
    const unit = g.product.discountPriceInr ?? g.product.priceInr;
    return {
      id: g.id,
      productId: g.product.id,
      slug: g.product.slug,
      name: g.product.name,
      brand: g.product.brand,
      size: g.size,
      color: g.color,
      quantity: g.quantity,
      unitPriceInr: unit,
      originalPriceInr: g.product.priceInr,
      lineTotalInr: unit * g.quantity,
      stockQuantity: g.product.stockQuantity,
      image: g.product.primaryImage,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotalInr, 0);
  const shipping = subtotal === 0 || subtotal >= 4999 ? 0 : 199;
  const itemCount = items.reduce((s, i) => s + i.quantity, 0);
  return {
    items,
    coupon: null,
    subtotalInr: subtotal,
    discountInr: 0,
    shippingInr: shipping,
    totalInr: subtotal + shipping,
    itemCount,
  };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [countryCode, setCountryCodeState] = useState<string>(() => {
    try {
      return localStorage.getItem(COUNTRY_STORAGE_KEY) || 'IN';
    } catch {
      return 'IN';
    }
  });

  const country = getCountryByCode(countryCode);

  const setCountryCode = useCallback((code: string) => {
    const valid = getCountryByCode(code);
    setCountryCodeState(valid.code);
    try {
      localStorage.setItem(COUNTRY_STORAGE_KEY, valid.code);
    } catch {
      // ignore storage errors
    }
  }, []);

  const formatPrice = useCallback(
    (amountInr: number) => formatPriceForCountry(amountInr, countryCode),
    [countryCode],
  );

  const showToast = useCallback((message: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const readGuestCart = (): GuestCartItem[] => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      return raw ? (JSON.parse(raw) as GuestCartItem[]) : [];
    } catch {
      return [];
    }
  };

  const writeGuestCart = (items: GuestCartItem[]) => {
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
    setCart(computeGuestCart(items));
  };

  const refreshAccount = useCallback(async () => {
    if (!hasActiveSession()) {
      setAccount(null);
      setProfile(null);
      return;
    }
    try {
      const res = await authFetch('/api/me');
      if (res.ok) {
        const data = (await res.json()) as { user: UserAccount; profile: UserProfile };
        setAccount(data.user);
        setProfile(data.profile);
      }
    } catch {
      // keep silent
    }
  }, []);

  const refreshCart = useCallback(async () => {
    if (!hasActiveSession()) {
      setCart(computeGuestCart(readGuestCart()));
      return;
    }
    try {
      const res = await authFetch('/api/cart');
      if (res.ok) {
        setCart((await res.json()) as CartState);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!hasActiveSession()) {
      try {
        const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
        setWishlistIds(raw ? (JSON.parse(raw) as number[]) : []);
      } catch {
        setWishlistIds([]);
      }
      return;
    }
    try {
      const res = await authFetch('/api/wishlist');
      if (res.ok) {
        const data = (await res.json()) as { items: Product[] };
        setWishlistIds(data.items.map((i) => i.id));
      }
    } catch {
      // ignore
    }
  }, []);

  const hydrateAuthenticatedSession = useCallback(async () => {
    const guestItems = readGuestCart();
    if (guestItems.length > 0) {
      for (const g of guestItems) {
        try {
          await authFetch('/api/cart/items', {
            method: 'POST',
            body: JSON.stringify({
              productId: g.product.id,
              size: g.size,
              color: g.color,
              quantity: g.quantity,
            }),
          });
        } catch {
          // skip individual item error
        }
      }
      try {
        localStorage.removeItem(GUEST_CART_KEY);
      } catch {
        // ignore
      }
    }
    await Promise.all([refreshAccount(), refreshCart(), refreshWishlist()]);
  }, [refreshAccount, refreshCart, refreshWishlist]);

  const clearAuthenticatedState = useCallback(() => {
    setAccount(null);
    setProfile(null);
    setCart(computeGuestCart(readGuestCart()));
    try {
      const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
      setWishlistIds(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      setWishlistIds([]);
    }
  }, []);

  useEffect(() => {
    const unsubscribeAuth = auth
      ? onAuthStateChanged(auth, async (user) => {
          setFirebaseUser(user);
          if (user || getOtpSessionToken()) {
            await hydrateAuthenticatedSession();
          } else {
            clearAuthenticatedState();
          }
          setAuthLoading(false);
        })
      : (() => {
          if (getOtpSessionToken()) {
            hydrateAuthenticatedSession().finally(() => setAuthLoading(false));
          } else {
            clearAuthenticatedState();
            setAuthLoading(false);
          }
          return () => {};
        })();

    const unsubscribeOtp = subscribeOtpSession(async (token) => {
      if (token) {
        await hydrateAuthenticatedSession();
      } else if (!auth?.currentUser) {
        clearAuthenticatedState();
      }
      setAuthLoading(false);
    });

    return () => {
      unsubscribeAuth();
      unsubscribeOtp();
    };
  }, [hydrateAuthenticatedSession, clearAuthenticatedState]);

  const addToCart = useCallback(
    async (product: Product, size: string, color: string, quantity = 1) => {
      if (hasActiveSession()) {
        const res = await authFetch('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product.id, size, color, quantity }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          showToast(data.error ?? 'Could not add item to bag.', 'error');
          return;
        }
        setCart((await res.json()) as CartState);
        showToast(`${product.name} added to bag`, 'success');
        return;
      }
      const list = readGuestCart();
      const idx = list.findIndex((i) => i.product.id === product.id && i.size === size && i.color === color);
      if (idx >= 0) {
        list[idx].quantity = Math.min(10, list[idx].quantity + quantity);
      } else {
        list.push({ id: Date.now() + Math.floor(Math.random() * 999), product, size, color, quantity });
      }
      writeGuestCart(list);
      showToast(`${product.name} added to bag`, 'success');
    },
    [showToast],
  );

  const updateCartQuantity = useCallback(
    async (itemId: number, quantity: number) => {
      if (hasActiveSession()) {
        const res = await authFetch(`/api/cart/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        if (res.ok) {
          setCart((await res.json()) as CartState);
        }
        return;
      }
      const list = readGuestCart()
        .map((i) => (i.id === itemId ? { ...i, quantity } : i))
        .filter((i) => i.quantity > 0);
      writeGuestCart(list);
    },
    [],
  );

  const removeCartItem = useCallback(async (itemId: number) => {
    if (hasActiveSession()) {
      const res = await authFetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
      if (res.ok) {
        setCart((await res.json()) as CartState);
      }
      return;
    }
    const list = readGuestCart().filter((i) => i.id !== itemId);
    writeGuestCart(list);
  }, []);

  const applyCoupon = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      if (!hasActiveSession()) {
        return { ok: false, error: 'Sign in to apply coupon codes to your order.' };
      }
      const res = await authFetch('/api/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Could not apply coupon.' };
      }
      setCart(data as CartState);
      showToast(code ? `Coupon ${code.toUpperCase()} applied` : 'Coupon removed', 'success');
      return { ok: true };
    },
    [showToast],
  );

  const toggleWishlist = useCallback(
    async (product: Product) => {
      if (hasActiveSession()) {
        const res = await authFetch(`/api/wishlist/${product.id}`, { method: 'POST' });
        if (res.ok) {
          const data = (await res.json()) as { saved: boolean };
          setWishlistIds((prev) =>
            data.saved ? Array.from(new Set([...prev, product.id])) : prev.filter((id) => id !== product.id),
          );
          showToast(data.saved ? 'Saved to wishlist' : 'Removed from wishlist', 'neutral');
        }
        return;
      }
      setWishlistIds((prev) => {
        const exists = prev.includes(product.id);
        const next = exists ? prev.filter((id) => id !== product.id) : [...prev, product.id];
        try {
          localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'neutral');
        return next;
      });
    },
    [showToast],
  );

  const signOutUser = useCallback(async () => {
    await logOut();
    setAccount(null);
    setProfile(null);
    showToast('Signed out successfully', 'neutral');
  }, [showToast]);

  return (
    <StoreContext.Provider
      value={{
        firebaseUser,
        account,
        profile,
        authLoading,
        cart,
        wishlistIds,
        toasts,
        showToast,
        dismissToast,
        refreshAccount,
        refreshCart,
        refreshWishlist,
        addToCart,
        updateCartQuantity,
        removeCartItem,
        applyCoupon,
        toggleWishlist,
        signOutUser,
        countryCode,
        country,
        setCountryCode,
        formatPrice,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
