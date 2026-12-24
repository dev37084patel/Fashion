import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Minus,
  PackageCheck,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import type { Address, OrderRecord, Product } from '../types/store.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard, ProductVisual } from '../components/ProductCard.tsx';
import { authFetch } from '../lib/firebase.ts';

const FREE_SHIPPING_THRESHOLD = 4999;
const CHECKOUT_DRAFT_KEY = 'kala_checkout_draft_v2';

type PaymentMethodId = 'upi_direct' | 'bank_transfer' | 'cod' | 'stripe' | 'razorpay';

interface PaymentMethodConfig {
  id: PaymentMethodId;
  label: string;
  description: string;
  available: boolean;
  instant: boolean;
}

interface PaymentConfigResponse {
  onlinePaymentEnabled: boolean;
  currency: string;
  stripeConfigured: boolean;
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  upiConfigured: boolean;
  merchantUpiId: string | null;
  merchantName: string;
  methods: PaymentMethodConfig[];
}

interface CheckoutDraft {
  idempotencyKey: string;
  paymentMethod: PaymentMethodId;
  shippingAddress: {
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

export function WishlistPage() {
  const { wishlistIds, account } = useStore();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (account) {
      authFetch('/api/wishlist')
        .then((r) => r.json())
        .then((d) => {
          if (active) setItems(d.items ?? []);
        })
        .finally(() => active && setLoading(false));
    } else {
      fetch('/api/products?limit=48')
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          const all = (d.products ?? []) as Product[];
          setItems(all.filter((p) => wishlistIds.includes(p.id)));
        })
        .finally(() => active && setLoading(false));
    }
    return () => {
      active = false;
    };
  }, [account, wishlistIds]);

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200 flex items-end justify-between">
        <div>
          <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Saved Edit</p>
          <h1 className="font-display text-4xl md:text-5xl font-normal">Wishlist</h1>
        </div>
        <span className="text-xs text-neutral-500 tabular-nums">{items.length} saved</span>
      </div>

      {loading ? (
        <div className="py-16 text-sm text-neutral-500">Loading saved pieces...</div>
      ) : items.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <p className="font-display text-3xl text-neutral-900">Your wishlist is empty</p>
          <p className="text-sm text-neutral-500">Save favorite tailoring and accessories while browsing collections.</p>
          <Link to="/shop" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
            Explore Collections
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

export function CartPage() {
  const { cart, updateCartQuantity, removeCartItem, applyCoupon, account, formatPrice, country, countryCode } = useStore();
  const [couponInput, setCouponInput] = useState(cart.coupon?.code ?? '');
  const [couponError, setCouponError] = useState('');
  const navigate = useNavigate();

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    const res = await applyCoupon(couponInput.trim());
    if (!res.ok) setCouponError(res.error ?? 'Could not apply coupon.');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200 flex items-end justify-between">
        <h1 className="font-display text-4xl md:text-5xl font-normal">Shopping Bag</h1>
        <span className="text-xs text-neutral-500 tabular-nums">{cart.itemCount} items</span>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <ShoppingBag className="h-10 w-10 mx-auto text-neutral-300" strokeWidth={1.2} />
          <p className="font-display text-3xl text-neutral-900">Your bag is currently empty</p>
          <p className="text-sm text-neutral-500">Complimentary express shipping across India on orders above {formatPrice(FREE_SHIPPING_THRESHOLD)}.</p>
          <Link to="/shop" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-8 divide-y divide-neutral-200">
            {cart.items.map((item) => (
              <div key={item.id} className="py-6 first:pt-0 flex gap-5">
                <Link to={`/products/${item.slug}`} className="w-24 sm:w-28 aspect-[3/4] shrink-0 overflow-hidden bg-neutral-100">
                  <ProductVisual
                    src={item.image?.url}
                    alt={item.name}
                    focalPosition={item.image?.focalPosition}
                    imageFilter={item.image?.imageFilter}
                  />
                </Link>
                <div className="flex-1 flex flex-col justify-between gap-3">
                  <div className="flex justify-between gap-4">
                    <div>
                      <p className="text-[11px] text-neutral-500">{item.brand}</p>
                      <Link to={`/products/${item.slug}`} className="text-sm font-medium text-neutral-950 hover:underline">
                        {item.name}
                      </Link>
                      <p className="text-xs text-neutral-500 mt-1">
                        Size: {item.size} · Color: {item.color}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatPrice(item.lineTotalInr)}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center border border-neutral-300">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                        className="p-2 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-4 text-xs font-medium tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                        className="p-2 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.id)}
                      className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:col-span-4 p-6 bg-neutral-50 border border-neutral-200 space-y-5">
            <h2 className="font-display text-2xl font-normal">Order Summary</h2>

            <div className="space-y-2 pb-4 border-b border-neutral-200">
              <div className="flex items-center gap-2 text-xs text-neutral-700">
                <Truck className="h-3.5 w-3.5 shrink-0 text-neutral-950" strokeWidth={1.6} />
                {cart.subtotalInr >= FREE_SHIPPING_THRESHOLD ? (
                  <span>You unlocked <strong>complimentary express shipping</strong>.</span>
                ) : (
                  <span className="tabular-nums">
                    Add <strong>{formatPrice(FREE_SHIPPING_THRESHOLD - cart.subtotalInr)}</strong> for free express shipping.
                  </span>
                )}
              </div>
              <div className="h-1 w-full bg-neutral-200 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 transition-all duration-300"
                  style={{ width: `${Math.min(100, (cart.subtotalInr / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
                />
              </div>
            </div>

            <form onSubmit={handleCoupon} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon code (e.g. KALA15)"
                  className="flex-1 px-3 py-2 border border-neutral-300 bg-white text-xs uppercase outline-none focus:border-neutral-950"
                />
                <button type="submit" className="px-4 py-2 bg-neutral-950 text-white text-xs font-medium cursor-pointer">
                  Apply
                </button>
              </div>
              {couponError && <p className="text-xs text-red-700">{couponError}</p>}
              {cart.coupon && (
                <div className="flex items-center justify-between text-xs text-neutral-700">
                  <span>Applied: <strong>{cart.coupon.code}</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      setCouponInput('');
                      applyCoupon('');
                    }}
                    className="underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
              {!account && (
                <p className="text-[11px] text-neutral-500">Sign in to apply coupon codes and complete checkout.</p>
              )}
            </form>

            <dl className="space-y-2.5 text-sm pt-3 border-t border-neutral-200 tabular-nums">
              <div className="flex justify-between">
                <dt className="text-neutral-600">Subtotal</dt>
                <dd>{formatPrice(cart.subtotalInr)}</dd>
              </div>
              {cart.discountInr > 0 && (
                <div className="flex justify-between">
                  <dt className="text-neutral-600">Discount</dt>
                  <dd>−{formatPrice(cart.discountInr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-neutral-600">Express Shipping</dt>
                <dd>{cart.shippingInr === 0 ? 'Complimentary' : formatPrice(cart.shippingInr)}</dd>
              </div>
              <div className="flex justify-between pt-3 border-t border-neutral-300 font-semibold text-base">
                <dt>Total ({country.currency})</dt>
                <dd>{formatPrice(cart.totalInr)}</dd>
              </div>
              {countryCode !== 'IN' && (
                <p className="text-[11px] text-neutral-500 text-right">
                  Settlement amount: {formatInr(cart.totalInr)} INR
                </p>
              )}
            </dl>

            <button
              type="button"
              onClick={() => navigate(account ? '/checkout' : '/login?next=%2Fcheckout')}
              className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 cursor-pointer"
            >
              {account ? 'Proceed to Checkout' : 'Sign In to Checkout'}
            </button>
            <Link to="/offers" className="block text-center text-xs text-neutral-600 underline underline-offset-4">
              View available offers & coupons
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

function methodIcon(id: PaymentMethodId) {
  switch (id) {
    case 'upi_direct':
      return <QrCode className="h-4 w-4 shrink-0" strokeWidth={1.6} />;
    case 'bank_transfer':
      return <Building2 className="h-4 w-4 shrink-0" strokeWidth={1.6} />;
    case 'cod':
      return <PackageCheck className="h-4 w-4 shrink-0" strokeWidth={1.6} />;
    default:
      return <CreditCard className="h-4 w-4 shrink-0" strokeWidth={1.6} />;
  }
}

export function CheckoutPage() {
  const { cart, account, profile, authLoading, country, countryCode, formatPrice } = useStore();
  const navigate = useNavigate();
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [config, setConfig] = useState<PaymentConfigResponse | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('upi_direct');

  const [recipientName, setRecipientName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d: PaymentConfigResponse) => setConfig(d))
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!account) return;
    authFetch('/api/addresses')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.addresses ?? []) as Address[];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) ?? list[0];
        if (def) {
          setRecipientName(def.recipientName);
          setPhone(def.phone);
          setLine1(def.line1);
          setLine2(def.line2 ?? '');
          setCity(def.city);
          setState(def.state);
          setPostalCode(def.postalCode);
        }
      });
  }, [account]);

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  }

  if (!account) {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign in to continue</h1>
        <p className="text-sm text-neutral-600">Sign in with Google, Password, or Email OTP to complete checkout.</p>
        <Link to="/login?next=%2Fcheckout" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Sign In
        </Link>
      </div>
    );
  }

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.items.length === 0) {
      setError('Your bag is empty.');
      return;
    }
    const draft: CheckoutDraft = {
      idempotencyKey: `kala-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      paymentMethod: selectedMethod,
      shippingAddress: {
        recipientName: recipientName.trim(),
        phone: phone.trim(),
        line1: line1.trim(),
        line2: line2.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        country: country.name,
      },
    };
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
    navigate('/payment');
  };

  const methods = config?.methods ?? [
    { id: 'upi_direct', label: 'Direct UPI / QR Transfer', description: 'Pay via GPay, PhonePe, or Paytm and submit UTR.', available: true, instant: false },
    { id: 'bank_transfer', label: 'Bank Transfer (NEFT / IMPS)', description: 'Transfer directly and submit reference number.', available: true, instant: false },
    { id: 'cod', label: 'Cash on Delivery (COD)', description: 'Pay cash or UPI on doorstep delivery.', available: true, instant: true },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <h1 className="font-display text-4xl md:text-5xl font-normal pb-8 border-b border-neutral-200">
        Checkout
      </h1>
      <form onSubmit={handleContinue} className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-7 space-y-8">
          {error && <p className="p-3 border border-neutral-900 text-xs">{error}</p>}

          {savedAddresses.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-700">Saved Addresses</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setRecipientName(addr.recipientName);
                      setPhone(addr.phone);
                      setLine1(addr.line1);
                      setLine2(addr.line2 ?? '');
                      setCity(addr.city);
                      setState(addr.state);
                      setPostalCode(addr.postalCode);
                    }}
                    className="p-3 text-left border border-neutral-300 hover:border-neutral-950 text-xs cursor-pointer"
                  >
                    <p className="font-semibold">{addr.label} · {addr.recipientName}</p>
                    <p className="text-neutral-600 mt-1">{addr.line1}, {addr.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h2 className="font-display text-2xl font-normal">Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input required placeholder="Recipient full name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input required placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input required placeholder="Street address / House No." value={line1} onChange={(e) => setLine1(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input placeholder="Apartment, landmark (optional)" value={line2} onChange={(e) => setLine2(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input required placeholder="State / Province" value={state} onChange={(e) => setState(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input required placeholder="Postal / PIN code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
              <input readOnly value={country.name} className="px-3.5 py-2.5 border border-neutral-200 bg-neutral-50 text-sm text-neutral-600 outline-none" />
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-2xl font-normal">Payment Method</h2>
            <div className="divide-y divide-neutral-200 border border-neutral-300">
              {methods.map((m) => {
                const active = selectedMethod === m.id;
                return (
                  <label
                    key={m.id}
                    className={`flex items-start gap-3.5 p-4 transition-colors ${
                      m.available ? 'cursor-pointer hover:bg-neutral-50' : 'opacity-60 bg-neutral-50 cursor-not-allowed'
                    } ${active ? 'bg-neutral-50' : ''}`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={m.id}
                      disabled={!m.available}
                      checked={active}
                      onChange={() => setSelectedMethod(m.id)}
                      className="mt-1 accent-neutral-950"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2 text-sm font-medium text-neutral-950">
                        {methodIcon(m.id)}
                        <span>{m.label}</span>
                        {!m.available && (
                          <span className="text-[11px] font-normal text-neutral-500">· Requires API key</span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-600 leading-relaxed">{m.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-5 p-6 bg-neutral-50 border border-neutral-200 space-y-5 h-fit">
          <h2 className="font-display text-2xl font-normal">Summary</h2>
          <div className="divide-y divide-neutral-200 max-h-64 overflow-y-auto">
            {cart.items.map((item) => (
              <div key={item.id} className="py-3 flex justify-between text-xs gap-3">
                <span>
                  {item.name} × {item.quantity} ({item.size})
                </span>
                <span className="tabular-nums font-medium shrink-0">{formatPrice(item.lineTotalInr)}</span>
              </div>
            ))}
          </div>
          <dl className="space-y-2 text-sm pt-3 border-t border-neutral-200 tabular-nums">
            <div className="flex justify-between"><dt className="text-neutral-600">Subtotal</dt><dd>{formatPrice(cart.subtotalInr)}</dd></div>
            {cart.discountInr > 0 && (
              <div className="flex justify-between"><dt className="text-neutral-600">Discount</dt><dd>−{formatPrice(cart.discountInr)}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-neutral-600">Shipping</dt><dd>{cart.shippingInr === 0 ? 'Free' : formatPrice(cart.shippingInr)}</dd></div>
            <div className="flex justify-between pt-3 border-t border-neutral-300 font-semibold text-base">
              <dt>Order Total ({country.currency})</dt>
              <dd>{formatPrice(cart.totalInr)}</dd>
            </div>
            {countryCode !== 'IN' && (
              <p className="text-[11px] text-neutral-500 text-right">
                Settled at {formatInr(cart.totalInr)} INR
              </p>
            )}
          </dl>
          <button type="submit" className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide cursor-pointer">
            Continue to Payment
          </button>
        </aside>
      </form>
    </div>
  );
}

export function PaymentPage() {
  const { orderNumber: routeOrderNumber } = useParams<{ orderNumber?: string }>();
  const [searchParams] = useSearchParams();
  const { cart, account, authLoading, refreshCart, showToast, formatPrice, country, countryCode } = useStore();
  const navigate = useNavigate();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [config, setConfig] = useState<PaymentConfigResponse | null>(null);
  const [referenceInput, setReferenceInput] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(searchParams.get('cancelled') ? 'Payment was cancelled before completion. You can retry or switch to UPI/Bank/COD.' : '');
  const [upiInfo, setUpiInfo] = useState<{ upiId: string | null; merchantName: string; amountInr: number; note: string } | null>(null);

  let draft: CheckoutDraft | null = null;
  if (!routeOrderNumber) {
    try {
      const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
      if (raw) draft = JSON.parse(raw) as CheckoutDraft;
    } catch {
      draft = null;
    }
  }

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d: PaymentConfigResponse) => setConfig(d))
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!routeOrderNumber || !account) return;
    authFetch(`/api/orders/${routeOrderNumber}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.order) setOrder(d.order as OrderRecord);
      });
  }, [routeOrderNumber, account]);

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  }

  if (!account) {
    const nextTarget = routeOrderNumber ? `/payment/${routeOrderNumber}` : '/payment';
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign in required</h1>
        <Link
          to={`/login?next=${encodeURIComponent(nextTarget)}`}
          className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (!routeOrderNumber && !draft && !order) {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Complete checkout first</h1>
        <Link to="/checkout" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Return to Checkout
        </Link>
      </div>
    );
  }

  const activeMethod: PaymentMethodId = (order?.paymentMethod as PaymentMethodId) || draft?.paymentMethod || 'upi_direct';
  const totalInr = order?.totalInr ?? cart.totalInr;

  const launchRazorpayCheckout = (rzp: { keyId: string; razorpayOrderId: string; amountPaise: number; currency: string }, orderNum: string) => {
    const existingScript = document.getElementById('razorpay-sdk');
    const openWidget = () => {
      const w = window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } };
      if (!w.Razorpay) {
        setError('Unable to load Razorpay checkout SDK. Please choose Direct UPI or Bank Transfer.');
        setProcessing(false);
        return;
      }
      const instance = new w.Razorpay({
        key: rzp.keyId,
        amount: rzp.amountPaise,
        currency: rzp.currency,
        name: config?.merchantName || 'KALA Fashion House',
        description: `Order ${orderNum}`,
        order_id: rzp.razorpayOrderId,
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verifyRes = await authFetch('/api/payments/verify-razorpay', {
            method: 'POST',
            body: JSON.stringify({
              orderNumber: orderNum,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            }),
          });
          if (verifyRes.ok) {
            showToast('Payment verified via Razorpay.', 'success');
            navigate(`/order-success/${orderNum}`);
          } else {
            const d = await verifyRes.json().catch(() => ({}));
            setError(d.error ?? 'Razorpay signature verification failed.');
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => setProcessing(false),
        },
        theme: { color: '#0a0a0a' },
      });
      instance.open();
    };

    if (existingScript) {
      openWidget();
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-sdk';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = openWidget;
    script.onerror = () => {
      setError('Could not reach Razorpay checkout script.');
      setProcessing(false);
    };
    document.body.appendChild(script);
  };

  const handlePlaceOrder = async () => {
    if (!draft) return;
    setError('');
    setProcessing(true);
    try {
      const res = await authFetch('/api/orders/create', {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not initialize order.');

      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      await refreshCart();

      const createdOrder = data.order as OrderRecord;
      if (draft.paymentMethod === 'cod') {
        showToast('Order confirmed with Cash on Delivery.', 'success');
        navigate(`/order-success/${createdOrder.orderNumber}`);
        return;
      }

      if (draft.paymentMethod === 'stripe' && data.stripeCheckoutUrl) {
        window.location.assign(data.stripeCheckoutUrl as string);
        return;
      }

      if (draft.paymentMethod === 'razorpay' && data.razorpayOrder) {
        setOrder(createdOrder);
        launchRazorpayCheckout(data.razorpayOrder, createdOrder.orderNumber);
        return;
      }

      setOrder(createdOrder);
      if (data.upiDetails) setUpiInfo(data.upiDetails);
      showToast(`Order ${createdOrder.orderNumber} created. Submit your payment reference below.`, 'neutral');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start payment.');
    } finally {
      if (draft.paymentMethod !== 'razorpay') setProcessing(false);
    }
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setError('');
    setProcessing(true);
    try {
      const res = await authFetch('/api/payments/submit-reference', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: order.orderNumber,
          referenceNumber: referenceInput.trim(),
          method: activeMethod === 'bank_transfer' ? 'bank_transfer' : 'upi_direct',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not submit payment reference.');
      showToast('Reference received and queued for verification.', 'success');
      navigate(`/order-success/${order.orderNumber}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-10 py-14 md:py-20 space-y-8">
      <div className="pb-6 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">
          Server-Verified Payment Gateway
        </p>
        <h1 className="font-display text-4xl font-normal">
          {order ? `Complete Payment · ${order.orderNumber}` : 'Review & Pay'}
        </h1>
      </div>

      {error && <p className="p-4 border border-neutral-900 bg-neutral-100 text-xs text-neutral-950">{error}</p>}

      <div className="p-6 bg-neutral-50 border border-neutral-200 space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <span className="text-neutral-600">Selected Method</span>
          <span className="font-medium text-xs uppercase tracking-wide">{activeMethod.replace(/_/g, ' ')}</span>
        </div>
        {(order?.shippingAddress || draft?.shippingAddress) && (
          <div className="flex justify-between gap-4">
            <span className="text-neutral-600">Delivering to</span>
            <span className="text-right text-xs max-w-xs">
              {(order?.shippingAddress ?? draft!.shippingAddress).recipientName},{' '}
              {(order?.shippingAddress ?? draft!.shippingAddress).city}
            </span>
          </div>
        )}
        <div className="flex justify-between pt-3 border-t border-neutral-300 text-base font-semibold tabular-nums">
          <span>Amount Due ({country.currency})</span>
          <span>{formatPrice(totalInr)}</span>
        </div>
        {countryCode !== 'IN' && (
          <p className="text-[11px] text-neutral-500 text-right tabular-nums">
            Settlement base amount: {formatInr(totalInr)} INR
          </p>
        )}
      </div>

      {!order && draft && (
        <button
          type="button"
          onClick={handlePlaceOrder}
          disabled={processing || cart.items.length === 0}
          className="w-full py-4 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
        >
          {processing
            ? 'Initializing...'
            : activeMethod === 'cod'
              ? `Confirm COD Order (${formatInr(totalInr)})`
              : activeMethod === 'stripe'
                ? `Continue to Stripe Checkout (${formatInr(totalInr)})`
                : activeMethod === 'razorpay'
                  ? `Pay via Razorpay (${formatInr(totalInr)})`
                  : `Create Order & Show Payment Details (${formatInr(totalInr)})`}
        </button>
      )}

      {order && (activeMethod === 'upi_direct' || activeMethod === 'bank_transfer') && (
        <form onSubmit={handleSubmitReference} className="p-6 border border-neutral-300 space-y-5">
          {activeMethod === 'upi_direct' ? (
            <div className="space-y-1.5 text-sm">
              <p className="font-semibold text-neutral-950">Direct UPI Transfer Instructions</p>
              <p className="text-xs text-neutral-600">
                Merchant UPI ID:{' '}
                <strong className="font-mono text-neutral-950">
                  {upiInfo?.upiId || config?.merchantUpiId || 'Configure MERCHANT_UPI_ID in Secrets'}
                </strong>
              </p>
              <p className="text-xs text-neutral-600">
                Beneficiary: <strong>{upiInfo?.merchantName || config?.merchantName || 'KALA Fashion House'}</strong> · Reference note:{' '}
                <strong className="font-mono">{order.orderNumber}</strong>
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 text-sm">
              <p className="font-semibold text-neutral-950">Bank Transfer (NEFT / IMPS)</p>
              <p className="text-xs text-neutral-600">
                Transfer <strong>{formatInr(order.totalInr)}</strong> using order reference{' '}
                <strong className="font-mono text-neutral-950">{order.orderNumber}</strong>, then enter your bank transaction reference below for manual verification.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs text-neutral-600 mb-1.5">
              12-Digit UTR / Transaction Reference Number
            </label>
            <input
              required
              minLength={6}
              maxLength={64}
              value={referenceInput}
              onChange={(e) => setReferenceInput(e.target.value)}
              placeholder="e.g. 435892104921"
              className="w-full px-3.5 py-2.5 border border-neutral-300 font-mono text-sm outline-none focus:border-neutral-950"
            />
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide cursor-pointer disabled:opacity-50"
          >
            {processing ? 'Submitting...' : 'Submit Reference for Verification'}
          </button>
          <p className="text-[11px] text-neutral-500">
            Your order stays in pending verification until an administrator confirms receipt against the settlement ledger.
          </p>
        </form>
      )}

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <Link to="/checkout" className="underline underline-offset-4 hover:text-neutral-950">
          ← Edit delivery or method
        </Link>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          No raw card data stored by KALA.
        </span>
      </div>
    </div>
  );
}

export const OrderReviewPage = PaymentPage;

export function OrderSuccessPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [searchParams] = useSearchParams();
  const { formatPrice } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  useEffect(() => {
    if (!orderNumber) return;
    const sessionId = searchParams.get('session_id');
    const loadOrder = () =>
      authFetch(`/api/orders/${orderNumber}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setOrder(d.order));

    if (sessionId) {
      setVerifying(true);
      authFetch('/api/payments/verify-stripe', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, sessionId }),
      })
        .then(async (r) => {
          const d = await r.json().catch(() => ({}));
          if (!r.ok) setVerifyMsg(d.error ?? 'Could not confirm Stripe payment yet.');
        })
        .finally(() => {
          setVerifying(false);
          loadOrder();
        });
    } else {
      loadOrder();
    }
  }, [orderNumber, searchParams]);

  const paymentStatus = order?.payment?.status ?? '';
  const isPendingVerification = paymentStatus === 'pending_verification';
  const isConfirmed = order?.status === 'confirmed' || paymentStatus === 'captured' || paymentStatus === 'cod_pending';

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-10 py-20 text-center space-y-6">
      {isPendingVerification ? (
        <Clock className="h-12 w-12 mx-auto text-neutral-950" strokeWidth={1.3} />
      ) : (
        <CheckCircle2 className="h-12 w-12 mx-auto text-neutral-950" strokeWidth={1.3} />
      )}
      <h1 className="font-display text-4xl md:text-5xl font-normal">
        {verifying
          ? 'Verifying Payment...'
          : isPendingVerification
            ? 'Payment Reference Received'
            : isConfirmed
              ? 'Order Confirmed'
              : 'Order Created'}
      </h1>
      <p className="text-sm text-neutral-600">
        {isPendingVerification
          ? `Reference ${order?.orderNumber} is queued for manual verification. We will notify you once confirmed.`
          : verifyMsg
            ? verifyMsg
            : `Order ${orderNumber} has been saved in your account.`}
      </p>
      {order && (
        <div className="text-left p-6 bg-neutral-50 border border-neutral-200 space-y-3 text-sm mt-6">
          <div className="flex justify-between"><span className="text-neutral-500">Order Status</span><span className="uppercase text-xs font-medium">{order.status.replace(/_/g, ' ')}</span></div>
          <div className="flex justify-between"><span className="text-neutral-500">Payment Mode</span><span className="uppercase text-xs font-medium">{order.paymentMethod.replace(/_/g, ' ')}</span></div>
          <div className="flex justify-between"><span className="text-neutral-500">Payment Status</span><span className="uppercase text-xs font-medium">{(order.payment?.status ?? 'pending').replace(/_/g, ' ')}</span></div>
          {order.payment?.gatewayPaymentId && (
            <div className="flex justify-between"><span className="text-neutral-500">Reference ID</span><span className="font-mono text-xs">{order.payment.gatewayPaymentId}</span></div>
          )}
          <div className="flex justify-between"><span className="text-neutral-500">Tracking Number</span><span className="font-mono text-xs">{order.trackingNumber}</span></div>
          <div className="flex justify-between pt-3 border-t border-neutral-200 font-semibold tabular-nums"><span>Total</span><span>{formatPrice(order.totalInr)}</span></div>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3 pt-4">
        <Link to={`/track-order/${orderNumber}`} className="px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Track Shipment
        </Link>
        <Link to="/orders" className="px-6 py-3 border border-neutral-950 text-xs font-medium">
          View Category-Wise Orders
        </Link>
      </div>
    </div>
  );
}
