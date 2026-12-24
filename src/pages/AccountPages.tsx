import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Copy, Package, Trash2 } from 'lucide-react';
import type { Address, CategoryOrderBreakdown, NotificationItem, OrderRecord } from '../types/store.ts';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { MEDIA } from '../db/catalog-data.ts';
import { ProductVisual } from '../components/ProductCard.tsx';

function RequireSignInPrompt() {
  const location = useLocation();
  const next = `${location.pathname}${location.search}`;
  return (
    <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
      <h1 className="font-display text-4xl">Sign in required</h1>
      <p className="text-sm text-neutral-600">Access your personal orders, addresses, and notifications securely.</p>
      <Link
        to={`/login?next=${encodeURIComponent(next)}`}
        className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium"
      >
        Sign In
      </Link>
    </div>
  );
}

const DEFAULT_CATEGORIES: CategoryOrderBreakdown[] = [
  { slug: 'men', name: 'Men', ordersCount: 0, unitsSold: 0, revenueInr: 0 },
  { slug: 'women', name: 'Women', ordersCount: 0, unitsSold: 0, revenueInr: 0 },
  { slug: 'kids', name: 'Kids', ordersCount: 0, unitsSold: 0, revenueInr: 0 },
  { slug: 'footwear', name: 'Footwear', ordersCount: 0, unitsSold: 0, revenueInr: 0 },
  { slug: 'accessories', name: 'Accessories', ordersCount: 0, unitsSold: 0, revenueInr: 0 },
];

export function OrdersPage() {
  const { account, authLoading, formatPrice } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [breakdown, setBreakdown] = useState<CategoryOrderBreakdown[]>(DEFAULT_CATEGORIES);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!account) return;
    let active = true;
    setLoading(true);
    const qs = activeCategory === 'all' ? '' : `?category=${encodeURIComponent(activeCategory)}`;
    authFetch(`/api/orders${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setOrders(d.orders ?? []);
        if (Array.isArray(d.categoryBreakdown) && d.categoryBreakdown.length > 0) {
          setBreakdown(d.categoryBreakdown);
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [account, activeCategory]);

  if (authLoading) return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  if (!account) return <RequireSignInPrompt />;

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12 md:py-16 space-y-8">
      <div className="pb-8 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">Order History</p>
          <h1 className="font-display text-4xl md:text-5xl font-normal">My Orders</h1>
        </div>
        <span className="text-xs text-neutral-500 tabular-nums">{orders.length} shown</span>
      </div>

      {/* Category-Wise Order Summary Cards & Filter Tabs */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`p-4 text-left border transition-colors cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'border-neutral-200 hover:border-neutral-950 bg-white'
            }`}
          >
            <p className={`text-[11px] uppercase tracking-wide ${activeCategory === 'all' ? 'text-neutral-300' : 'text-neutral-500'}`}>
              All Orders
            </p>
            <p className="mt-1.5 text-lg font-semibold tabular-nums">
              {breakdown.reduce((sum, b) => sum + b.unitsSold, 0)} units
            </p>
          </button>
          {breakdown.map((cat) => {
            const selected = activeCategory === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`p-4 text-left border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'border-neutral-200 hover:border-neutral-950 bg-white'
                }`}
              >
                <p className={`text-[11px] uppercase tracking-wide ${selected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                  {cat.name}
                </p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums">
                  {cat.ordersCount} {cat.ordersCount === 1 ? 'order' : 'orders'}
                </p>
                <p className={`text-[11px] tabular-nums mt-0.5 ${selected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                  {formatPrice(cat.revenueInr)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="py-12 text-sm text-neutral-500">Loading order history...</p>
      ) : orders.length === 0 ? (
        <div className="py-20 text-center space-y-4">
          <Package className="h-9 w-9 mx-auto text-neutral-300" strokeWidth={1.2} />
          <p className="text-sm text-neutral-600">
            {activeCategory === 'all'
              ? 'You have not placed any orders yet.'
              : `No orders found in the ${activeCategory} category.`}
          </p>
          <Link to={activeCategory === 'all' ? '/shop' : `/${activeCategory}`} className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
            {activeCategory === 'all' ? 'Start Shopping' : `Explore ${activeCategory}`}
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => (
            <article key={order.id} className="border border-neutral-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-100 text-xs">
                <div className="flex flex-wrap gap-6">
                  <span><strong className="text-neutral-500 font-normal">Order </strong><span className="font-mono">{order.orderNumber}</span></span>
                  <span><strong className="text-neutral-500 font-normal">Placed </strong>{new Date(order.createdAt).toLocaleDateString('en-IN')}</span>
                  <span className="uppercase font-medium text-neutral-900">{order.status.replace(/_/g, ' ')}</span>
                  <span className="uppercase text-neutral-500">{order.paymentMethod.replace(/_/g, ' ')}</span>
                </div>
                <span className="font-semibold tabular-nums text-sm">{formatPrice(order.totalInr)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5 text-sm">
                  {(order.items ?? []).map((it) => (
                    <p key={it.id} className="text-neutral-700">
                      <span className="text-[11px] uppercase tracking-wide text-neutral-400 mr-2">
                        {it.categoryName ?? 'General'}
                      </span>
                      {it.productName} × {it.quantity} ({it.size})
                    </p>
                  ))}
                </div>
                <Link to={`/track-order/${order.orderNumber}`} className="px-4 py-2 border border-neutral-950 text-xs font-medium hover:bg-neutral-950 hover:text-white transition-colors whitespace-nowrap">
                  Track Order
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const TIMELINE_STEPS = ['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];

export function TrackOrderPage() {
  const { orderNumber: paramNo } = useParams<{ orderNumber?: string }>();
  const { account, authLoading } = useStore();
  const navigate = useNavigate();
  const [inputNo, setInputNo] = useState(paramNo ?? '');
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!paramNo || !account) return;
    setError('');
    authFetch(`/api/orders/${paramNo}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Order not found under your account.'))))
      .then((d) => setOrder(d.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to locate order.'));
  }, [paramNo, account]);

  if (authLoading) return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  if (!account) return <RequireSignInPrompt />;

  const activeIdx = order ? Math.max(0, TIMELINE_STEPS.indexOf(order.status)) : -1;

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-10 py-12 md:py-16 space-y-10">
      <div>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Track Your Order</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (inputNo.trim()) navigate(`/track-order/${inputNo.trim()}`);
          }}
          className="mt-6 flex gap-3"
        >
          <input
            value={inputNo}
            onChange={(e) => setInputNo(e.target.value)}
            placeholder="Enter order number (e.g. KALA-...)"
            className="flex-1 px-4 py-2.5 border border-neutral-300 text-sm font-mono outline-none focus:border-neutral-950"
          />
          <button type="submit" className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer">
            Locate
          </button>
        </form>
      </div>

      {error && <p className="p-4 border border-neutral-900 text-sm">{error}</p>}

      {order && (
        <div className="space-y-8 border border-neutral-200 p-6 md:p-8">
          <div className="flex flex-wrap justify-between gap-4 pb-5 border-b border-neutral-200 text-sm">
            <div>
              <p className="text-xs text-neutral-500">Order Reference</p>
              <p className="font-mono font-medium">{order.orderNumber}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-500">Tracking Number</p>
              <p className="font-mono">{order.trackingNumber}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-500">Estimated Delivery</p>
              <p>{order.estimatedDelivery}</p>
            </div>
          </div>

          <ol className="space-y-4">
            {TIMELINE_STEPS.map((step, i) => (
              <li key={step} className="flex items-center gap-4 text-sm">
                <span className={`h-3 w-3 rounded-full shrink-0 ${i <= activeIdx ? 'bg-neutral-950' : 'bg-neutral-200'}`} />
                <span className={`capitalize ${i <= activeIdx ? 'text-neutral-950 font-medium' : 'text-neutral-400'}`}>
                  {step.replace(/_/g, ' ')}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { account, profile, authLoading, refreshAccount, signOutUser, showToast } = useStore();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [preferredSize, setPreferredSize] = useState(profile?.preferredSize ?? 'M');
  const [styleNotes, setStyleNotes] = useState(profile?.styleNotes ?? '');
  const [heightCm, setHeightCm] = useState(profile?.measurements?.heightCm ?? 174);
  const [weightKg, setWeightKg] = useState(profile?.measurements?.weightKg ?? 68);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone ?? '');
      setPreferredSize(profile.preferredSize ?? 'M');
      setStyleNotes(profile.styleNotes ?? '');
      if (profile.measurements?.heightCm) setHeightCm(profile.measurements.heightCm);
      if (profile.measurements?.weightKg) setWeightKg(profile.measurements.weightKg);
    }
  }, [profile]);

  if (authLoading) return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  if (!account) return <RequireSignInPrompt />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          phone,
          preferredSize,
          styleNotes,
          measurements: { heightCm, weightKg, fitPreference: 'regular' },
        }),
      });
      if (!res.ok) throw new Error('Could not save profile.');
      await refreshAccount();
      showToast('Profile saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">
            {account.role === 'admin' ? 'Administrator Account' : 'Client Account'}
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-normal">My Profile</h1>
          <p className="text-sm text-neutral-600 mt-1 flex flex-wrap items-center gap-3">
            <span>{account.email}</span>
            {account.emailVerified ? (
              <span className="text-[11px] uppercase tracking-wider text-neutral-500">Verified</span>
            ) : (
              <Link to="/verify-email" className="text-[11px] uppercase tracking-wider text-neutral-950 underline underline-offset-4">
                Verify email
              </Link>
            )}
          </p>
        </div>
        <button type="button" onClick={signOutUser} className="px-5 py-2.5 border border-neutral-950 text-xs font-medium cursor-pointer">
          Sign Out
        </button>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-10">
        <nav className="md:col-span-3 space-y-2 text-sm">
          <Link to="/profile" className="block py-2 font-medium text-neutral-950">Profile & Measurements</Link>
          <Link to="/orders" className="block py-2 text-neutral-600 hover:text-neutral-950">My Orders</Link>
          <Link to="/addresses" className="block py-2 text-neutral-600 hover:text-neutral-950">Addresses</Link>
          <Link to="/wishlist" className="block py-2 text-neutral-600 hover:text-neutral-950">Wishlist</Link>
          <Link to="/notifications" className="block py-2 text-neutral-600 hover:text-neutral-950">Notifications</Link>
          <Link to="/verify-email" className="block py-2 text-neutral-600 hover:text-neutral-950">Email Verification</Link>
          {account.role === 'admin' && (
            <Link to="/admin" className="block py-2 font-medium text-neutral-950 pt-4 border-t border-neutral-200">
              Admin Dashboard →
            </Link>
          )}
        </nav>

        <form onSubmit={handleSave} className="md:col-span-9 space-y-5 max-w-xl">
          <div>
            <label className="block text-xs text-neutral-600 mb-1.5">Full Name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Preferred Size</label>
              <select value={preferredSize} onChange={(e) => setPreferredSize(e.target.value)} className="w-full px-3.5 py-2.5 border border-neutral-300 bg-white text-sm">
                {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Height (cm)</label>
              <input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1.5">Weight (kg)</label>
              <input type="number" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-neutral-600 mb-1.5">Personal Style Notes</label>
            <textarea rows={3} value={styleNotes} onChange={(e) => setStyleNotes(e.target.value)} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm" />
          </div>
          <button type="submit" disabled={saving} className="px-6 py-3 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AddressesPage() {
  const { account, authLoading, showToast } = useStore();
  const [list, setList] = useState<Address[]>([]);
  const [form, setForm] = useState({ label: 'Home', recipientName: '', phone: '', line1: '', city: '', state: '', postalCode: '', isDefault: true });

  const load = () => {
    authFetch('/api/addresses').then((r) => r.json()).then((d) => setList(d.addresses ?? []));
  };

  useEffect(() => {
    if (account) load();
  }, [account]);

  if (authLoading) return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  if (!account) return <RequireSignInPrompt />;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/addresses', { method: 'POST', body: JSON.stringify(form) });
    if (res.ok) {
      showToast('Address saved.', 'success');
      setForm({ label: 'Home', recipientName: '', phone: '', line1: '', city: '', state: '', postalCode: '', isDefault: false });
      load();
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="max-w-[1100px] mx-auto px-5 md:px-10 py-12 md:py-16 space-y-10">
      <h1 className="font-display text-4xl md:text-5xl font-normal pb-6 border-b border-neutral-200">Address Book</h1>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-4">
          {list.length === 0 ? (
            <p className="text-sm text-neutral-500">No saved delivery addresses yet.</p>
          ) : (
            list.map((a) => (
              <div key={a.id} className="p-5 border border-neutral-200 flex justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold">{a.label} {a.isDefault ? '· Default' : ''}</p>
                  <p className="mt-1">{a.recipientName} · {a.phone}</p>
                  <p className="text-neutral-600">{a.line1}, {a.city}, {a.state} — {a.postalCode}</p>
                </div>
                <button type="button" onClick={() => handleDelete(a.id)} aria-label="Remove address" className="text-neutral-400 hover:text-neutral-950 h-fit cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
        <form onSubmit={handleAdd} className="lg:col-span-6 p-6 bg-neutral-50 border border-neutral-200 space-y-3">
          <h2 className="font-display text-2xl font-normal mb-2">Add New Address</h2>
          <input required placeholder="Label (Home / Studio)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm" />
          <input required placeholder="Recipient name" value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm" />
          <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm" />
          <input required placeholder="Street address" value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm" />
          <div className="grid grid-cols-3 gap-3">
            <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 border border-neutral-300 bg-white text-sm" />
            <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="px-3 py-2 border border-neutral-300 bg-white text-sm" />
            <input required placeholder="PIN" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className="px-3 py-2 border border-neutral-300 bg-white text-sm" />
          </div>
          <button type="submit" className="w-full py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer">Save Address</button>
        </form>
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const { account, authLoading } = useStore();
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = () => {
    authFetch('/api/notifications').then((r) => r.json()).then((d) => setItems(d.notifications ?? []));
  };

  useEffect(() => {
    if (account) load();
  }, [account]);

  if (authLoading) return <div className="py-24 text-center text-sm text-neutral-500">Checking session...</div>;
  if (!account) return <RequireSignInPrompt />;

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-10 py-12 md:py-16 space-y-8">
      <div className="flex items-end justify-between pb-6 border-b border-neutral-200">
        <h1 className="font-display text-4xl md:text-5xl font-normal">Notifications</h1>
        {items.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              await authFetch('/api/notifications/read-all', { method: 'POST' });
              load();
            }}
            className="text-xs underline underline-offset-4 cursor-pointer"
          >
            Mark all read
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-500">You are all caught up. Order updates and private release notices appear here.</p>
      ) : (
        <div className="divide-y divide-neutral-200">
          {items.map((n) => (
            <div key={n.id} className={`py-5 ${n.isRead ? 'opacity-65' : ''}`}>
              <div className="flex justify-between gap-4 text-xs text-neutral-500">
                <span className="uppercase">{n.category}</span>
                <span>{new Date(n.createdAt).toLocaleDateString('en-IN')}</span>
              </div>
              <p className="mt-1.5 font-medium text-neutral-950">{n.title}</p>
              <p className="mt-1 text-sm text-neutral-600">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OffersPage() {
  const { showToast, formatPrice } = useStore();
  const [coupons, setCoupons] = useState<Array<{ id: number; code: string; description: string; minOrderInr: number }>>([]);

  useEffect(() => {
    fetch('/api/coupons').then((r) => r.json()).then((d) => setCoupons(d.coupons ?? []));
  }, []);

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12 md:py-16 space-y-10">
      <div className="pb-8 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Atelier Privileges</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Offers & Coupons</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {coupons.map((c) => (
          <div key={c.id} className="p-6 border border-neutral-200 flex flex-col justify-between gap-6">
            <div>
              <p className="font-mono text-xl font-semibold tracking-wider">{c.code}</p>
              <p className="mt-2.5 text-sm text-neutral-600">{c.description}</p>
              <p className="mt-3 text-xs text-neutral-500 tabular-nums">Min. order {formatPrice(c.minOrderInr)}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(c.code);
                showToast(`Copied ${c.code}`, 'success');
              }}
              className="w-full py-2.5 border border-neutral-950 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Code
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12 md:py-20 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-5">
          <p className="text-xs text-neutral-500 uppercase tracking-[0.16em]">Our House</p>
          <h1 className="font-display text-4xl md:text-6xl font-normal leading-tight">
            Architectural minimalism crafted in India.
          </h1>
          <p className="text-sm md:text-base text-neutral-600 leading-relaxed">
            Founded with a disciplined palette of obsidian, ivory, stone, and charcoal, KALA brings together master pattern-makers in Mumbai, silk pleating specialists in Jaipur, and leather artisans in Bengaluru and Agra.
          </p>
          <p className="text-sm md:text-base text-neutral-600 leading-relaxed">
            Every release pairs natural long-staple fibres with Gemini-powered wardrobe intelligence so clients buy fewer, better-fitted silhouettes designed to endure across seasons.
          </p>
        </div>
        <div className="aspect-[4/3] overflow-hidden bg-neutral-100">
          <ProductVisual src={MEDIA.hero} alt="KALA Atelier" focalPosition="50% 30%" />
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      setStatus(data.message);
      setForm({ name: '', email: '', subject: '', message: '' });
    } else {
      setStatus(data.error ?? 'Could not submit inquiry.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-10 py-12 md:py-20 space-y-10">
      <div>
        <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">Client Concierge</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Contact Us</h1>
        <p className="mt-2 text-sm text-neutral-600">Questions on sizing, custom tailoring, or orders? Write directly to our studio.</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3.5 py-2.5 border border-neutral-300 text-sm" />
          <input required type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3.5 py-2.5 border border-neutral-300 text-sm" />
        </div>
        <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm" />
        <textarea required rows={5} placeholder="How can we assist you?" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm" />
        <button type="submit" className="px-7 py-3 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">Send Message</button>
        {status && <p className="text-sm text-neutral-800 pt-2">{status}</p>}
      </form>
    </div>
  );
}
