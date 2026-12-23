import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
} from 'lucide-react';
import type { Address, OrderRecord, Product } from '../types/store.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard, ProductVisual } from '../components/ProductCard.tsx';
import { authFetch } from '../lib/firebase.ts';

type PaymentMethodId = 'upi_direct' | 'bank_transfer' | 'cod' | 'stripe';

interface PaymentConfig {
  methods: Array<{ id: PaymentMethodId; label: string; enabled: boolean; instant: boolean }>;
  stripeConfigured: boolean;
  upiId: string;
  merchantName: string;
  bankDetails: {
    accountName: string;
    bankName: string;
    accountNumber: string;
    ifsc: string;
  };
  currency: string;
}

interface CreatedOrderPayload {
  order: OrderRecord;
  stripeCheckoutUrl: string | null;
  stripeConfigured: boolean;
  upiLink: string;
  upiId: string;
  merchantName: string;
  bankDetails?: PaymentConfig['bankDetails'];
}

const FREE_SHIPPING_THRESHOLD = 4999;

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
  const { cart, updateCartQuantity, removeCartItem, applyCoupon, account } = useStore();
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
          <p className="text-sm text-neutral-500">Complimentary express shipping across India on orders above ₹4,999.</p>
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
                    <p className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatInr(item.lineTotalInr)}</p>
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

            {/* Free Shipping Progress Bar */}
            <div className="space-y-2 pb-4 border-b border-neutral-200">
              <div className="flex items-center gap-2 text-xs text-neutral-700">
                <Truck className="h-3.5 w-3.5 shrink-0 text-neutral-950" strokeWidth={1.6} />
                {cart.subtotalInr >= FREE_SHIPPING_THRESHOLD ? (
                  <span>You unlocked <strong>complimentary express shipping</strong>.</span>
                ) : (
                  <span className="tabular-nums">
                    Add <strong>{formatInr(FREE_SHIPPING_THRESHOLD - cart.subtotalInr)}</strong> for free express shipping.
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
                <dd>{formatInr(cart.subtotalInr)}</dd>
              </div>
              {cart.discountInr > 0 && (
                <div className="flex justify-between">
                  <dt className="text-neutral-600">Discount</dt>
                  <dd>−{formatInr(cart.discountInr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-neutral-600">Express Shipping</dt>
                <dd>{cart.shippingInr === 0 ? 'Complimentary' : formatInr(cart.shippingInr)}</dd>
              </div>
              <div className="flex justify-between pt-3 border-t border-neutral-300 font-semibold text-base">
                <dt>Total (INR)</dt>
                <dd>{formatInr(cart.totalInr)}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => navigate(account ? '/checkout' : '/login')}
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

const CHECKOUT_DRAFT_KEY = 'kala_checkout_draft_v1';

export function CheckoutPage() {
  const { cart, account, profile } = useStore();
  const navigate = useNavigate();
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentConfig | null>(null);
  const [recipientName, setRecipientName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('upi_direct');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then(setGatewayConfig)
      .catch(() => {});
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

  if (!account) {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign in to continue</h1>
        <p className="text-sm text-neutral-600">Authentication secures your delivery address, order history, and payment verification.</p>
        <Link to="/login" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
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
    const draft = {
      idempotencyKey: `kala-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      paymentMethod,
      shippingAddress: {
        recipientName: recipientName.trim(),
        phone: phone.trim(),
        line1: line1.trim(),
        line2: line2.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        country: 'India',
      },
    };
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
    navigate('/payment');
  };

  const methodOptions: Array<{
    id: PaymentMethodId;
    label: string;
    detail: string;
    icon: React.ReactNode;
    note?: string;
  }> = [
    {
      id: 'upi_direct',
      label: 'Direct UPI / QR Transfer',
      detail: 'Pay via GPay, PhonePe, or Paytm and submit UTR reference.',
      icon: <Smartphone className="h-4 w-4 shrink-0" strokeWidth={1.6} />,
    },
    {
      id: 'bank_transfer',
      label: 'Bank Transfer (NEFT / IMPS)',
      detail: 'Transfer directly to our HDFC atelier account with reference ID.',
      icon: <Landmark className="h-4 w-4 shrink-0" strokeWidth={1.6} />,
    },
    {
      id: 'cod',
      label: 'Cash on Delivery (COD)',
      detail: 'Instant confirmation — pay in INR upon doorstep delivery.',
      icon: <Banknote className="h-4 w-4 shrink-0" strokeWidth={1.6} />,
    },
    {
      id: 'stripe',
      label: 'Stripe Cards & Wallets',
      detail: 'International & domestic card checkout via Stripe Checkout.',
      icon: <CreditCard className="h-4 w-4 shrink-0" strokeWidth={1.6} />,
      note: gatewayConfig && !gatewayConfig.stripeConfigured ? 'Requires STRIPE_SECRET_KEY on server' : undefined,
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <h1 className="font-display text-4xl md:text-5xl font-normal pb-8 border-b border-neutral-200">
        Checkout
      </h1>
      <form onSubmit={handleContinue} className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-7 space-y-6">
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

          <h2 className="font-display text-2xl font-normal">Delivery Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Recipient full name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input required placeholder="Phone number (+91)" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input required placeholder="Street address / House No." value={line1} onChange={(e) => setLine1(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input placeholder="Apartment, landmark (optional)" value={line2} onChange={(e) => setLine2(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input required placeholder="State" value={state} onChange={(e) => setState(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
            <input required placeholder="PIN code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950" />
          </div>

          <h2 className="font-display text-2xl font-normal pt-4">Payment Method</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {methodOptions.map((m) => {
              const selected = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`p-4 text-left border transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'border-neutral-300 text-neutral-900 hover:border-neutral-950 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {m.icon}
                    <span>{m.label}</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${selected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                    {m.detail}
                  </p>
                  {m.note && (
                    <p className={`text-[10px] font-mono ${selected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                      {m.note}
                    </p>
                  )}
                </button>
              );
            })}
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
                <span className="tabular-nums font-medium shrink-0">{formatInr(item.lineTotalInr)}</span>
              </div>
            ))}
          </div>
          <dl className="space-y-2 text-sm pt-3 border-t border-neutral-200 tabular-nums">
            <div className="flex justify-between"><dt className="text-neutral-600">Subtotal</dt><dd>{formatInr(cart.subtotalInr)}</dd></div>
            {cart.discountInr > 0 && (
              <div className="flex justify-between"><dt className="text-neutral-600">Discount</dt><dd>−{formatInr(cart.discountInr)}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-neutral-600">Shipping</dt><dd>{cart.shippingInr === 0 ? 'Free' : formatInr(cart.shippingInr)}</dd></div>
            <div className="flex justify-between pt-3 border-t border-neutral-300 font-semibold text-base"><dt>Payable Amount</dt><dd>{formatInr(cart.totalInr)}</dd></div>
          </dl>
          <button type="submit" className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide cursor-pointer">
            Continue to Payment
          </button>
        </aside>
      </form>
    </div>
  );
}

const METHOD_LABELS: Record<string, string> = {
  upi_direct: 'Direct UPI / QR Transfer',
  bank_transfer: 'Bank Transfer (NEFT / IMPS)',
  cod: 'Cash on Delivery (COD)',
  stripe: 'Stripe Cards & Wallets',
};

export function PaymentPage() {
  const { cart, account, refreshCart, showToast } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [gatewayInfo, setGatewayInfo] = useState<PaymentConfig | null>(null);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderPayload | null>(null);
  const [referenceId, setReferenceId] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const stripeSessionId = searchParams.get('stripe_session_id');
  const stripeOrderNumber = searchParams.get('order');

  let draft: {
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
  } | null = null;

  try {
    const draftRaw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (draftRaw) draft = JSON.parse(draftRaw);
  } catch {
    draft = null;
  }

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then(setGatewayInfo)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!stripeSessionId || !stripeOrderNumber || !account) return;
    let active = true;
    setProcessing(true);
    setError('');
    authFetch('/api/payments/verify-stripe', {
      method: 'POST',
      body: JSON.stringify({ sessionId: stripeSessionId, orderNumber: stripeOrderNumber }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.verified) {
          setError(data.error ?? 'Could not verify Stripe payment session.');
          setProcessing(false);
          return;
        }
        sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        await refreshCart();
        showToast('Stripe payment verified.', 'success');
        navigate(`/order-success/${stripeOrderNumber}`);
      })
      .catch(() => {
        if (active) {
          setError('Network error while verifying Stripe payment.');
          setProcessing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [stripeSessionId, stripeOrderNumber, account, navigate, refreshCart, showToast]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      showToast('Copy unavailable in this browser.', 'error');
    }
  };

  if (stripeSessionId && stripeOrderNumber) {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Verifying Stripe Payment</h1>
        {error ? (
          <>
            <p className="p-4 border border-red-800 bg-neutral-50 text-xs text-red-900">{error}</p>
            <Link to="/orders" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
              Check My Orders
            </Link>
          </>
        ) : (
          <p className="text-sm text-neutral-600">Confirming transaction server-side for {stripeOrderNumber}...</p>
        )}
      </div>
    );
  }

  if (!account || !draft) {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Complete checkout first</h1>
        <Link to="/checkout" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Return to Checkout
        </Link>
      </div>
    );
  }

  const handleInitiateOrder = async () => {
    setError('');
    setProcessing(true);
    try {
      const createRes = await authFetch('/api/orders/create', {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      const created = (await createRes.json()) as CreatedOrderPayload & { error?: string };
      if (!createRes.ok) throw new Error(created.error ?? 'Order creation failed.');

      if (draft.paymentMethod === 'cod') {
        sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        await refreshCart();
        showToast('Order confirmed via Cash on Delivery.', 'success');
        navigate(`/order-success/${created.order.orderNumber}`);
        return;
      }

      if (draft.paymentMethod === 'stripe') {
        if (!created.stripeCheckoutUrl) {
          throw new Error('Stripe Checkout session URL was not returned. Check STRIPE_SECRET_KEY or choose another method.');
        }
        window.location.href = created.stripeCheckoutUrl;
        return;
      }

      // For Direct UPI / QR and Bank Transfer, show payment instructions + UTR submission form
      setCreatedOrder(created);
      showToast(`Order ${created.order.orderNumber} reserved. Complete transfer and enter UTR.`, 'neutral');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate payment.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    setError('');
    setProcessing(true);
    try {
      const res = await authFetch('/api/payments/submit-reference', {
        method: 'POST',
        body: JSON.stringify({
          orderId: createdOrder.order.id,
          referenceId: referenceId.trim(),
          payerNote: payerNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not submit payment reference.');
      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      await refreshCart();
      showToast('Payment reference submitted for verification.', 'success');
      navigate(`/order-success/${data.orderNumber}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit reference.');
    } finally {
      setProcessing(false);
    }
  };

  const bankDetails = createdOrder?.bankDetails ?? gatewayInfo?.bankDetails;
  const displayTotal = createdOrder?.order.totalInr ?? cart.totalInr;

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-10 py-14 md:py-20 space-y-8">
      <div className="pb-6 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">
          Multi-Method INR Checkout
        </p>
        <h1 className="font-display text-4xl font-normal">Complete Your Order</h1>
      </div>

      <div className="p-6 bg-neutral-50 border border-neutral-200 space-y-3 text-sm">
        <div className="flex justify-between">
          <span className="text-neutral-600">Delivering to</span>
          <span className="font-medium text-right">{draft.shippingAddress.recipientName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">Address</span>
          <span className="text-right max-w-xs">{draft.shippingAddress.line1}, {draft.shippingAddress.city} — {draft.shippingAddress.postalCode}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">Selected Method</span>
          <span className="font-medium text-xs">{METHOD_LABELS[draft.paymentMethod] ?? draft.paymentMethod}</span>
        </div>
        {createdOrder && (
          <div className="flex justify-between">
            <span className="text-neutral-600">Order Reference</span>
            <span className="font-mono text-xs">{createdOrder.order.orderNumber}</span>
          </div>
        )}
        <div className="flex justify-between pt-3 border-t border-neutral-300 text-base font-semibold tabular-nums">
          <span>Server-Calculated Total</span>
          <span>{formatInr(displayTotal)}</span>
        </div>
      </div>

      {draft.paymentMethod === 'stripe' && gatewayInfo && !gatewayInfo.stripeConfigured && (
        <div className="p-4 border border-neutral-900 bg-neutral-50 text-xs text-neutral-800 space-y-1.5">
          <p className="font-semibold">Stripe Key Not Configured</p>
          <p>
            No fake payments are issued. Configure <code>STRIPE_SECRET_KEY</code> in Settings &gt; Secrets to launch Stripe Checkout, or{' '}
            <Link to="/checkout" className="underline">return to checkout</Link> to pay via UPI / QR, Bank Transfer, or Cash on Delivery.
          </p>
        </div>
      )}

      {error && <p className="p-4 border border-red-800 bg-neutral-50 text-xs text-red-900">{error}</p>}

      {!createdOrder ? (
        <button
          type="button"
          onClick={handleInitiateOrder}
          disabled={processing || (draft.paymentMethod === 'stripe' && gatewayInfo !== null && !gatewayInfo.stripeConfigured)}
          className="w-full py-4 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
        >
          {processing
            ? 'Processing...'
            : draft.paymentMethod === 'cod'
              ? `Confirm Cash on Delivery (${formatInr(displayTotal)})`
              : draft.paymentMethod === 'stripe'
                ? `Continue to Stripe Checkout (${formatInr(displayTotal)})`
                : draft.paymentMethod === 'upi_direct'
                  ? `Reserve Order & View UPI Details (${formatInr(displayTotal)})`
                  : `Reserve Order & View Bank Details (${formatInr(displayTotal)})`}
        </button>
      ) : (
        <div className="space-y-6 border border-neutral-950 p-6 bg-white">
          {draft.paymentMethod === 'upi_direct' ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-normal">Step 1: Transfer via UPI</h2>
                <p className="text-xs text-neutral-600 mt-1">
                  Send exactly <strong>{formatInr(displayTotal)}</strong> to our UPI ID with note <strong>{createdOrder.order.orderNumber}</strong>.
                </p>
              </div>
              <div className="p-4 bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-neutral-500 uppercase tracking-wide">UPI ID · {createdOrder.merchantName}</p>
                  <p className="font-mono text-sm font-medium mt-0.5">{createdOrder.upiId}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('upi', createdOrder.upiId)}
                  className="px-3 py-2 border border-neutral-300 text-xs font-medium inline-flex items-center gap-1.5 hover:border-neutral-950 cursor-pointer whitespace-nowrap"
                >
                  {copiedField === 'upi' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === 'upi' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <a
                href={createdOrder.upiLink}
                className="w-full py-3 border border-neutral-950 text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-neutral-50 transition-colors"
              >
                Open UPI App (GPay / PhonePe / Paytm)
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-normal">Step 1: NEFT / IMPS Bank Transfer</h2>
                <p className="text-xs text-neutral-600 mt-1">
                  Transfer <strong>{formatInr(displayTotal)}</strong> with remark <strong>{createdOrder.order.orderNumber}</strong>.
                </p>
              </div>
              {bankDetails && (
                <dl className="p-4 bg-neutral-50 border border-neutral-200 space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-neutral-500">Account Name</dt>
                    <dd className="font-medium text-right">{bankDetails.accountName}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-neutral-500">Bank</dt>
                    <dd className="font-medium text-right">{bankDetails.bankName}</dd>
                  </div>
                  <div className="flex justify-between items-center gap-3">
                    <dt className="text-neutral-500">Account No.</dt>
                    <dd className="font-mono flex items-center gap-2">
                      <span>{bankDetails.accountNumber}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('acct', bankDetails.accountNumber)}
                        className="text-neutral-600 hover:text-neutral-950 cursor-pointer"
                        aria-label="Copy account number"
                      >
                        {copiedField === 'acct' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </dd>
                  </div>
                  <div className="flex justify-between items-center gap-3">
                    <dt className="text-neutral-500">IFSC</dt>
                    <dd className="font-mono flex items-center gap-2">
                      <span>{bankDetails.ifsc}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('ifsc', bankDetails.ifsc)}
                        className="text-neutral-600 hover:text-neutral-950 cursor-pointer"
                        aria-label="Copy IFSC code"
                      >
                        {copiedField === 'ifsc' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          )}

          <form onSubmit={handleSubmitReference} className="pt-5 border-t border-neutral-200 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-normal">Step 2: Submit Transaction Reference</h2>
              <p className="text-xs text-neutral-600 mt-1">
                Our accounts desk verifies submitted UTR/reference numbers before marking your order confirmed.
              </p>
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">UTR / Transaction Reference (min 6 chars)</label>
              <input
                type="text"
                required
                minLength={6}
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="e.g. 435712894012"
                className="w-full px-3.5 py-2.5 border border-neutral-300 font-mono text-sm outline-none focus:border-neutral-950"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Payer App / Bank Note (optional)</label>
              <input
                type="text"
                value={payerNote}
                onChange={(e) => setPayerNote(e.target.value)}
                placeholder="e.g. GPay from HDFC"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
              />
            </div>
            <button
              type="submit"
              disabled={processing}
              className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
            >
              {processing ? 'Submitting...' : 'Submit Reference for Verification'}
            </button>
          </form>
        </div>
      )}

      <p className="flex items-center justify-center gap-2 text-xs text-neutral-500">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        Card details are never stored by KALA. Amounts and payment confirmations are verified server-side.
      </p>
    </div>
  );
}

export function OrderSuccessPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [order, setOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    authFetch(`/api/orders/${orderNumber}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOrder(d.order));
  }, [orderNumber]);

  const isPendingVerification = order?.status === 'pending_payment';

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-10 py-20 text-center space-y-6">
      {isPendingVerification ? (
        <Clock className="h-12 w-12 mx-auto text-neutral-950" strokeWidth={1.3} />
      ) : (
        <CheckCircle2 className="h-12 w-12 mx-auto text-neutral-950" strokeWidth={1.3} />
      )}
      <h1 className="font-display text-4xl md:text-5xl font-normal">
        {isPendingVerification ? 'Payment Verification Pending' : 'Order Confirmed'}
      </h1>
      <p className="text-sm text-neutral-600">
        {isPendingVerification ? (
          <>
            Reference <strong className="font-mono text-neutral-950">{orderNumber}</strong> has been logged and your transfer reference is queued for accounts desk verification.
          </>
        ) : (
          <>
            Reference <strong className="font-mono text-neutral-950">{orderNumber}</strong> has been logged in our atelier.
          </>
        )}
      </p>
      {order && (
        <div className="text-left p-6 bg-neutral-50 border border-neutral-200 space-y-3 text-sm mt-6">
          <div className="flex justify-between"><span className="text-neutral-500">Status</span><span className="uppercase text-xs font-medium">{order.status.replace(/_/g, ' ')}</span></div>
          <div className="flex justify-between"><span className="text-neutral-500">Method</span><span className="uppercase text-xs font-medium">{order.paymentMethod.replace(/_/g, ' ')}</span></div>
          <div className="flex justify-between"><span className="text-neutral-500">Tracking Number</span><span className="font-mono text-xs">{order.trackingNumber}</span></div>
          <div className="flex justify-between"><span className="text-neutral-500">Estimated Delivery</span><span>{order.estimatedDelivery}</span></div>
          <div className="flex justify-between pt-3 border-t border-neutral-200 font-semibold tabular-nums"><span>Total Paid / Due</span><span>{formatInr(order.totalInr)}</span></div>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3 pt-4">
        <Link to={`/track-order/${orderNumber}`} className="px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Track Shipment
        </Link>
        <Link to="/orders" className="px-6 py-3 border border-neutral-950 text-xs font-medium">
          View All Orders
        </Link>
      </div>
    </div>
  );
}
