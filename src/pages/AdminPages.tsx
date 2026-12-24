import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Sparkles, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatInr } from '../lib/format.ts';
import type { Category, CategoryOrderBreakdown, OrderRecord, Product } from '../types/store.ts';
import { MEDIA } from '../db/catalog-data.ts';

function AdminGuard({ children }: { children: React.ReactNode }) {
  const { account, authLoading } = useStore();
  const location = useLocation();
  if (authLoading) return <div className="p-16 text-center text-sm text-neutral-500">Verifying access...</div>;
  if (!account || account.role !== 'admin') {
    const next = `${location.pathname}${location.search}`;
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Admin Access Required</h1>
        <p className="text-sm text-neutral-600">
          {account
            ? `Signed in as ${account.email}, which does not have administrator access. Sign in with the store admin account to continue.`
            : 'This studio route is restricted to authorized store administrators. Sign in with the configured admin account to continue.'}
        </p>
        <Link
          to={`/login?next=${encodeURIComponent(next)}`}
          className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium"
        >
          {account ? 'Switch Account' : 'Sign In'}
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

interface PendingPaymentRow {
  id: number;
  orderId: number;
  orderNumber: string;
  gateway: string;
  method: string;
  gatewayPaymentId: string | null;
  amountInr: number;
  status: string;
  createdAt: string;
}

interface DashboardPayload {
  metrics: {
    totalRevenueInr: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    pendingVerificationsCount?: number;
  };
  salesSeries: Array<{ label: string; revenue: number; orders: number }>;
  categoryBreakdown: CategoryOrderBreakdown[];
  recentOrders: OrderRecord[];
  pendingPayments?: PendingPaymentRow[];
  lowStockProducts: Product[];
  customers: Array<{ id: number; email: string; role: string; createdAt: string }>;
  coupons: Array<{ id: number; code: string; description: string; discountType: string; discountValue: number; minOrderInr: number }>;
}

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [couponForm, setCouponForm] = useState({ code: '', description: '', discountType: 'percent', discountValue: 10, minOrderInr: 4000 });
  const [orderCatFilter, setOrderCatFilter] = useState('all');
  const { showToast } = useStore();

  const load = () => {
    authFetch('/api/admin/dashboard')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d));
  };

  useEffect(() => {
    load();
  }, []);

  const updateOrderStatus = async (orderId: number, status: string) => {
    const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast('Order status updated.', 'success');
      load();
    }
  };

  const verifyPayment = async (paymentId: number, decision: 'approve' | 'reject') => {
    const res = await authFetch(`/api/admin/payments/${paymentId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      showToast(decision === 'approve' ? 'Payment approved and order confirmed.' : 'Payment reference rejected.', 'success');
      load();
    } else {
      showToast('Could not update payment status.', 'error');
    }
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify(couponForm) });
    if (res.ok) {
      showToast('Coupon created.', 'success');
      setCouponForm({ code: '', description: '', discountType: 'percent', discountValue: 10, minOrderInr: 4000 });
      load();
    }
  };

  const categoryBreakdown = data?.categoryBreakdown ?? [];
  const filteredRecentOrders =
    orderCatFilter === 'all'
      ? data?.recentOrders ?? []
      : (data?.recentOrders ?? []).filter((o) => (o.categorySlugs ?? []).includes(orderCatFilter));

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-12">
        <div className="pb-6 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Dashboard & Analytics</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/admin/categories" className="px-5 py-2.5 border border-neutral-950 text-xs font-medium hover:bg-neutral-50 whitespace-nowrap">
              Categories & Subcategories
            </Link>
            <Link to="/admin/orders" className="px-5 py-2.5 border border-neutral-950 text-xs font-medium hover:bg-neutral-50 whitespace-nowrap">
              Category-Wise Orders
            </Link>
            <Link to="/admin/products" className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium whitespace-nowrap">
              Manage Products & AI Studio
            </Link>
          </div>
        </div>

        {!data ? (
          <p className="text-sm text-neutral-500">Loading store analytics...</p>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { label: 'Total Revenue', value: formatInr(data.metrics.totalRevenueInr) },
                { label: 'Total Orders', value: String(data.metrics.totalOrders) },
                { label: 'Customers', value: String(data.metrics.totalCustomers) },
                { label: 'Products / Low Stock', value: `${data.metrics.totalProducts} / ${data.metrics.lowStockCount}` },
              ].map((m) => (
                <div key={m.label} className="p-6 border border-neutral-200">
                  <p className="text-xs text-neutral-500">{m.label}</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">{m.value}</p>
                </div>
              ))}
            </div>

            {/* Category-Wise Orders Breakdown */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-normal">Category-Wise Orders</h2>
                  <p className="text-xs text-neutral-500 mt-0.5">Live PostgreSQL order volume, units sold, and revenue grouped by department.</p>
                </div>
                <Link to="/admin/orders" className="text-xs underline underline-offset-4">
                  Open full order view →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {categoryBreakdown.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setOrderCatFilter(orderCatFilter === cat.slug ? 'all' : cat.slug)}
                    className={`p-5 text-left border transition-colors cursor-pointer ${
                      orderCatFilter === cat.slug
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-200 hover:border-neutral-950 bg-white'
                    }`}
                  >
                    <p className={`text-xs uppercase tracking-wide ${orderCatFilter === cat.slug ? 'text-neutral-300' : 'text-neutral-500'}`}>
                      {cat.name}
                    </p>
                    <p className="mt-2 text-2xl font-semibold tabular-nums">{cat.ordersCount}</p>
                    <p className={`text-xs mt-1 tabular-nums ${orderCatFilter === cat.slug ? 'text-neutral-300' : 'text-neutral-600'}`}>
                      {cat.unitsSold} units · {formatInr(cat.revenueInr)}
                    </p>
                  </button>
                ))}
              </div>
            </section>

            {/* Pending Manual Payment Verifications (UPI / Bank Transfer) */}
            {(data.pendingPayments?.length ?? 0) > 0 && (
              <section className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-normal">Pending Payment Verifications</h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Review customer-submitted UPI UTR and NEFT/IMPS transaction references before dispatch.
                  </p>
                </div>
                <div className="overflow-x-auto border border-neutral-900">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-neutral-50 text-xs text-neutral-500">
                      <tr>
                        <th className="py-3 px-4">Order</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Reference / UTR</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {(data.pendingPayments ?? []).map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono text-xs">{p.orderNumber}</td>
                          <td className="py-3 px-4 text-xs">{p.method}</td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">{p.gatewayPaymentId ?? '—'}</td>
                          <td className="py-3 px-4 tabular-nums font-medium">{formatInr(p.amountInr)}</td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => verifyPayment(p.id, 'approve')}
                              className="px-3 py-1.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => verifyPayment(p.id, 'reject')}
                              className="px-3 py-1.5 border border-neutral-300 text-xs text-neutral-700 hover:border-neutral-950 cursor-pointer"
                            >
                              Reject
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 p-6 border border-neutral-200">
                <h2 className="font-display text-2xl font-normal mb-5">Revenue by Category (INR)</h2>
                <div className="h-64">
                  {categoryBreakdown.some((c) => c.revenueInr > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryBreakdown}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(value) => formatInr(Number(value ?? 0))} />
                        <Bar dataKey="revenueInr" name="Revenue" fill="#0a0a0a" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-sm text-neutral-400">
                      Category revenue bars populate automatically as customer orders are placed.
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 p-6 border border-neutral-200 space-y-4">
                <h2 className="font-display text-2xl font-normal">Low Stock Alerts</h2>
                {data.lowStockProducts.length === 0 ? (
                  <p className="text-sm text-neutral-500">All products are comfortably stocked.</p>
                ) : (
                  <ul className="divide-y divide-neutral-100 text-sm">
                    {data.lowStockProducts.map((p) => (
                      <li key={p.id} className="py-2.5 flex justify-between gap-3">
                        <span className="truncate">{p.name}</span>
                        <span className="tabular-nums font-semibold shrink-0">{p.stockQuantity} left</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Recent Orders (filterable by category) */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-normal">
                  Recent Orders {orderCatFilter !== 'all' ? `· ${orderCatFilter}` : ''}
                </h2>
                {orderCatFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setOrderCatFilter('all')}
                    className="text-xs underline underline-offset-4 cursor-pointer"
                  >
                    Show all categories
                  </button>
                )}
              </div>
              <div className="overflow-x-auto border border-neutral-200">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 text-xs text-neutral-500">
                    <tr>
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Categories</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Total</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredRecentOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                        <td className="py-3 px-4 capitalize text-xs text-neutral-600">
                          {(o.categorySlugs ?? []).join(', ') || 'General'}
                        </td>
                        <td className="py-3 px-4 uppercase text-xs">{o.paymentMethod.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 tabular-nums font-medium">{formatInr(o.totalInr)}</td>
                        <td className="py-3 px-4">
                          <select
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                            className="px-2.5 py-1 border border-neutral-300 text-xs bg-white"
                          >
                            {['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => (
                              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                    {filteredRecentOrders.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No orders in this category yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Coupons & Customers */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="p-6 border border-neutral-200 space-y-4">
                <h2 className="font-display text-2xl font-normal">Coupon Management</h2>
                <form onSubmit={createCoupon} className="grid grid-cols-2 gap-2.5 text-xs">
                  <input required placeholder="CODE" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value })} className="px-3 py-2 border border-neutral-300 uppercase" />
                  <input required type="number" placeholder="Value" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
                  <input required placeholder="Description" value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
                  <button type="submit" className="col-span-2 py-2 bg-neutral-950 text-white font-medium cursor-pointer">Create Coupon</button>
                </form>
                <div className="divide-y divide-neutral-100 text-xs">
                  {data.coupons.map((c) => (
                    <div key={c.id} className="py-2.5 flex justify-between gap-3">
                      <span><strong className="font-mono">{c.code}</strong> · {c.description}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
                          load();
                        }}
                        className="text-neutral-400 hover:text-neutral-950 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-6 border border-neutral-200 space-y-4">
                <h2 className="font-display text-2xl font-normal">Registered Customers</h2>
                <div className="divide-y divide-neutral-100 text-xs">
                  {data.customers.map((u) => (
                    <div key={u.id} className="py-2.5 flex justify-between gap-3">
                      <span>{u.email}</span>
                      <span className="uppercase text-neutral-500">{u.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminGuard>
  );
}

export function AdminCategoryOrdersPage() {
  const { showToast } = useStore();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [breakdown, setBreakdown] = useState<CategoryOrderBreakdown[]>([]);
  const [loading, setLoading] = useState(true);

  const load = (cat = category, st = status) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (cat !== 'all') params.set('category', cat);
    if (st !== 'all') params.set('status', st);
    authFetch(`/api/admin/orders?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setOrders(d.orders ?? []);
        setBreakdown(d.categoryBreakdown ?? []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(category, status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, status]);

  const updateOrderStatus = async (orderId: number, nextStatus: string) => {
    const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast('Order status updated.', 'success');
      load(category, status);
    }
  };

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-10">
        <div className="pb-6 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Category-Wise Orders</h1>
          </div>
          <Link to="/admin" className="text-xs underline underline-offset-4">← Back to Dashboard</Link>
        </div>

        {/* Department Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`p-4 text-left border cursor-pointer transition-colors ${
              category === 'all' ? 'bg-neutral-950 text-white border-neutral-950' : 'border-neutral-200 hover:border-neutral-950'
            }`}
          >
            <p className={`text-[11px] uppercase tracking-wide ${category === 'all' ? 'text-neutral-300' : 'text-neutral-500'}`}>
              All Departments
            </p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums">
              {breakdown.reduce((s, c) => s + c.unitsSold, 0)} units
            </p>
          </button>
          {breakdown.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`p-4 text-left border cursor-pointer transition-colors ${
                category === cat.slug ? 'bg-neutral-950 text-white border-neutral-950' : 'border-neutral-200 hover:border-neutral-950'
              }`}
            >
              <p className={`text-[11px] uppercase tracking-wide ${category === cat.slug ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {cat.name}
              </p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">
                {cat.ordersCount} {cat.ordersCount === 1 ? 'order' : 'orders'}
              </p>
              <p className={`text-[11px] tabular-nums mt-0.5 ${category === cat.slug ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {formatInr(cat.revenueInr)}
              </p>
            </button>
          ))}
        </div>

        {/* Status Filter */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {['all', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatus(st)}
                className={`px-3.5 py-2 text-xs font-medium border cursor-pointer capitalize ${
                  status === st ? 'bg-neutral-950 text-white border-neutral-950' : 'border-neutral-200 text-neutral-700 hover:border-neutral-950'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
          <span className="text-xs text-neutral-500 tabular-nums">{orders.length} orders matching</span>
        </div>

        {loading ? (
          <p className="text-sm text-neutral-500">Loading orders...</p>
        ) : orders.length === 0 ? (
          <div className="py-16 border border-neutral-200 text-center text-sm text-neutral-500">
            No orders match the selected category and status filters.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((o) => (
              <article key={o.id} className="p-6 border border-neutral-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-100 text-xs">
                  <div className="flex flex-wrap items-center gap-5">
                    <span className="font-mono font-medium text-neutral-950">{o.orderNumber}</span>
                    <span className="text-neutral-500">{new Date(o.createdAt).toLocaleDateString('en-IN')}</span>
                    <span className="text-neutral-600">{o.shippingAddress.recipientName} · {o.shippingAddress.city}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-semibold tabular-nums text-sm">{formatInr(o.totalInr)}</span>
                    <select
                      value={o.status}
                      onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                      className="px-2.5 py-1.5 border border-neutral-300 text-xs bg-white"
                    >
                      {['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => (
                        <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {(o.items ?? []).map((it) => (
                    <div key={it.id} className="p-3 bg-neutral-50 border border-neutral-100 flex justify-between gap-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-500">{it.categoryName ?? 'General'}</p>
                        <p className="font-medium text-neutral-950 mt-0.5">{it.productName}</p>
                        <p className="text-neutral-500 mt-0.5">Qty {it.quantity} · {it.size} · {it.color}</p>
                      </div>
                      <span className="tabular-nums font-medium shrink-0">{formatInr(it.lineTotalInr)}</span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}

export function AdminCategoriesPage() {
  const { showToast } = useStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [subParentId, setSubParentId] = useState<number>(0);
  const [subName, setSubName] = useState('');
  const [subDesc, setSubDesc] = useState('');

  const load = () => {
    setLoading(true);
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.categories ?? []) as Category[];
        setCategories(list);
        if (list[0] && !subParentId) setSubParentId(list[0].id);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: catName.trim(), description: catDesc.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not create category.', 'error');
      return;
    }
    setCatName('');
    setCatDesc('');
    showToast('Category created.', 'success');
    load();
  };

  const handleDeleteCategory = async (id: number) => {
    const res = await authFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error ?? 'Could not delete category.', 'error');
      return;
    }
    showToast('Category removed.', 'neutral');
    load();
  };

  const handleAddSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/subcategories', {
      method: 'POST',
      body: JSON.stringify({ categoryId: Number(subParentId), name: subName.trim(), description: subDesc.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not create subcategory.', 'error');
      return;
    }
    setSubName('');
    setSubDesc('');
    showToast('Subcategory created.', 'success');
    load();
  };

  const handleDeleteSubcategory = async (id: number) => {
    const res = await authFetch(`/api/admin/subcategories/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Subcategory removed.', 'neutral');
      load();
    }
  };

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-12">
        <div className="pb-6 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Categories & Subcategories</h1>
          </div>
          <div className="flex gap-4 text-xs">
            <Link to="/admin/products" className="underline underline-offset-4">Manage Products</Link>
            <Link to="/admin" className="underline underline-offset-4">← Dashboard</Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form onSubmit={handleAddCategory} className="p-6 border border-neutral-200 space-y-3 text-sm">
            <h2 className="font-display text-2xl font-normal">Add Category</h2>
            <input required placeholder="Category name (e.g. Couture)" value={catName} onChange={(e) => setCatName(e.target.value)} className="w-full px-3 py-2 border border-neutral-300" />
            <input placeholder="Short description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="w-full px-3 py-2 border border-neutral-300" />
            <button type="submit" className="w-full py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">
              Create Category
            </button>
          </form>

          <form onSubmit={handleAddSubcategory} className="p-6 bg-neutral-50 border border-neutral-200 space-y-3 text-sm">
            <h2 className="font-display text-2xl font-normal">Add Subcategory</h2>
            <select
              required
              value={subParentId}
              onChange={(e) => setSubParentId(Number(e.target.value))}
              className="w-full px-3 py-2 border border-neutral-300 bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input required placeholder="Subcategory name (e.g. Trench Coats)" value={subName} onChange={(e) => setSubName(e.target.value)} className="w-full px-3 py-2 border border-neutral-300 bg-white" />
            <input placeholder="Short description" value={subDesc} onChange={(e) => setSubDesc(e.target.value)} className="w-full px-3 py-2 border border-neutral-300 bg-white" />
            <button type="submit" className="w-full py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">
              Create Subcategory
            </button>
          </form>
        </div>

        {loading ? (
          <p className="text-sm text-neutral-500">Loading taxonomy...</p>
        ) : (
          <div className="space-y-6">
            {categories.map((cat) => (
              <div key={cat.id} className="p-6 border border-neutral-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                  <div>
                    <h3 className="font-display text-2xl font-normal">{cat.name}</h3>
                    <p className="text-xs text-neutral-500">
                      Slug: <span className="font-mono">{cat.slug}</span> · {cat.productCount ?? 0} products
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="text-xs text-neutral-500 hover:text-neutral-950 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Category
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                  {(cat.subcategories ?? []).map((sub) => (
                    <div key={sub.id} className="p-3 bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-neutral-950">{sub.name}</p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">{sub.productCount ?? 0} products</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubcategory(sub.id)}
                        aria-label={`Delete ${sub.name}`}
                        className="text-neutral-400 hover:text-neutral-950 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {(cat.subcategories?.length ?? 0) === 0 && (
                    <p className="text-neutral-500 col-span-full">No subcategories defined yet.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}

export function AdminProductsPage() {
  const { showToast } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [imageLines, setImageLines] = useState<string>(MEDIA.women as string);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    brand: 'KALA Atelier',
    categorySlug: 'women',
    subcategory: 'Dresses',
    description: '',
    priceInr: 8990,
    discountPriceInr: 6990,
    stockQuantity: 15,
    availableSizes: 'S, M, L, XL',
    availableColors: 'Obsidian, Ivory',
    imageUrl: MEDIA.women as string,
  });

  // AI Image Studio state
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgView, setImgView] = useState<'studio' | 'front_back' | 'colorway' | 'editorial' | 'promo'>('studio');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [generating, setGenerating] = useState(false);

  const load = () => {
    fetch('/api/products?limit=48').then((r) => r.json()).then((d) => setProducts(d.products ?? []));
    fetch('/api/categories').then((r) => r.json()).then((d) => setCategories(d.categories ?? []));
  };

  useEffect(() => {
    load();
  }, []);

  const activeCategoryObj = categories.find((c) => c.slug === form.categorySlug);
  const subOptions = activeCategoryObj?.subcategories ?? [];

  const handleCategoryChange = (slug: string) => {
    const nextCat = categories.find((c) => c.slug === slug);
    const firstSub = nextCat?.subcategories?.[0]?.name ?? 'Apparel';
    setForm((prev) => ({ ...prev, categorySlug: slug, subcategory: firstSub }));
  };

  const resetForm = () => {
    setEditingId(null);
    setImageLines(MEDIA.women as string);
    setForm({
      sku: '',
      name: '',
      brand: 'KALA Atelier',
      categorySlug: 'women',
      subcategory: 'Dresses',
      description: '',
      priceInr: 8990,
      discountPriceInr: 6990,
      stockQuantity: 15,
      availableSizes: 'S, M, L, XL',
      availableColors: 'Obsidian, Ivory',
      imageUrl: MEDIA.women as string,
    });
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      categorySlug: p.category?.slug ?? 'men',
      subcategory: p.subcategory,
      description: p.description,
      priceInr: p.priceInr,
      discountPriceInr: p.discountPriceInr ?? 0,
      stockQuantity: p.stockQuantity,
      availableSizes: p.availableSizes.join(', '),
      availableColors: p.availableColors.join(', '),
      imageUrl: p.primaryImage?.url ?? '',
    });
    const lines = (p.images ?? []).map((im) => (im.color ? `${im.url}|${im.color}|${im.altText}` : im.url));
    setImageLines(lines.join('\n'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedImages = imageLines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [url, color, altText] = line.split('|').map((s) => s.trim());
        return { url, color: color || undefined, altText: altText || `${form.name} angle ${idx + 1}` };
      })
      .filter((im) => Boolean(im.url));

    const payload = {
      ...form,
      priceInr: Number(form.priceInr),
      discountPriceInr: Number(form.discountPriceInr) || null,
      stockQuantity: Number(form.stockQuantity),
      availableSizes: form.availableSizes.split(',').map((s) => s.trim()).filter(Boolean),
      availableColors: form.availableColors.split(',').map((s) => s.trim()).filter(Boolean),
      images: parsedImages.length > 0 ? parsedImages : undefined,
    };

    const res = await authFetch(editingId ? `/api/admin/products/${editingId}` : '/api/admin/products', {
      method: editingId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not save product.', 'error');
      return;
    }
    showToast(editingId ? 'Product updated.' : 'Product added to PostgreSQL catalog.', 'success');
    resetForm();
    load();
  };

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setGeneratedUrl('');
    try {
      const res = await authFetch('/api/ai/generate-image', {
        method: 'POST',
        body: JSON.stringify({ prompt: imgPrompt, view: imgView, aspectRatio: '3:4' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Image generation failed.');
      setGeneratedUrl(data.imageUrl);
      setForm((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      setImageLines((prev) => (prev.trim() ? `${prev.trim()}\n${data.imageUrl}` : data.imageUrl));
      showToast('Studio image generated and appended to gallery.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate image.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-12">
        <div className="pb-6 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Product Management & AI Studio</h1>
          </div>
          <div className="flex gap-4 text-xs">
            <Link to="/admin/categories" className="underline underline-offset-4">Manage Categories & Subcategories</Link>
            <Link to="/admin" className="underline underline-offset-4">← Back to Dashboard</Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Add / Edit Product Form */}
          <form onSubmit={handleSave} className="lg:col-span-6 p-6 border border-neutral-200 space-y-3 text-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-2xl font-normal">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              {editingId && (
                <button type="button" onClick={resetForm} className="text-xs underline underline-offset-4 cursor-pointer">
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required disabled={Boolean(editingId)} placeholder="SKU (e.g. KLA-M-010)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="px-3 py-2 border border-neutral-300 disabled:bg-neutral-50" />
              <input required placeholder="Brand" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
              <select value={form.categorySlug} onChange={(e) => handleCategoryChange(e.target.value)} className="px-3 py-2 border border-neutral-300 bg-white">
                {categories.length > 0 ? (
                  categories.map((c) => (
                    <option key={c.id} value={c.slug}>{c.name}</option>
                  ))
                ) : (
                  <>
                    <option value="men">Men</option>
                    <option value="women">Women</option>
                    <option value="kids">Kids</option>
                    <option value="footwear">Footwear</option>
                    <option value="accessories">Accessories</option>
                    <option value="watches">Watches</option>
                  </>
                )}
              </select>
              {subOptions.length > 0 ? (
                <select value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className="px-3 py-2 border border-neutral-300 bg-white">
                  {subOptions.map((sub) => (
                    <option key={sub.id} value={sub.name}>{sub.name}</option>
                  ))}
                </select>
              ) : (
                <input placeholder="Subcategory" value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              )}
              <input required type="number" placeholder="Price INR" value={form.priceInr} onChange={(e) => setForm({ ...form, priceInr: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input type="number" placeholder="Discount INR" value={form.discountPriceInr} onChange={(e) => setForm({ ...form, discountPriceInr: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input required type="number" placeholder="Stock" value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input required placeholder="Sizes (S, M, L)" value={form.availableSizes} onChange={(e) => setForm({ ...form, availableSizes: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required placeholder="Colors (Obsidian, Ivory)" value={form.availableColors} onChange={(e) => setForm({ ...form, availableColors: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
              <textarea required rows={3} placeholder="Product description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
              <div className="col-span-2">
                <label className="block text-[11px] text-neutral-500 mb-1">
                  Multi-angle images (one per line: <code>url</code> or <code>url|Color|View description</code>)
                </label>
                <textarea rows={4} placeholder="/src/assets/images/...jpg|Obsidian|Front view" value={imageLines} onChange={(e) => setImageLines(e.target.value)} className="w-full px-3 py-2 border border-neutral-300 font-mono text-xs" />
              </div>
            </div>
            <button type="submit" className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">
              {editingId ? 'Update Product' : 'Save Product'}
            </button>
          </form>

          {/* AI Product Image Generator */}
          <form onSubmit={handleGenerateImage} className="lg:col-span-6 p-6 bg-neutral-50 border border-neutral-200 space-y-4">
            <h2 className="font-display text-2xl font-normal">AI Product Image Generator</h2>
            <p className="text-xs text-neutral-600">
              Calls <code>gemini-3.1-flash-lite-image</code> server-side to render studio fashion photography (requires a billing-enabled key in Settings &gt; Secrets).
            </p>
            <select value={imgView} onChange={(e) => setImgView(e.target.value as typeof imgView)} className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm">
              <option value="studio">Studio Product Photography</option>
              <option value="front_back">Front & Back Views</option>
              <option value="colorway">Colorway Variations</option>
              <option value="editorial">Model Editorial Photography</option>
              <option value="promo">Promotional Campaign Shot</option>
            </select>
            <textarea
              required
              rows={3}
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              placeholder="e.g. Tailored ivory linen Nehru jacket with concealed matte horn buttons"
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm"
            />
            <button type="submit" disabled={generating} className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
              <Sparkles className="h-4 w-4" />
              {generating ? 'Generating Studio Photo...' : 'Generate Image'}
            </button>
            {generatedUrl && (
              <div className="aspect-[3/4] max-h-64 overflow-hidden bg-white border border-neutral-200 mx-auto">
                <img src={generatedUrl} alt="Generated studio product" className="w-full h-full object-contain" />
              </div>
            )}
          </form>
        </div>

        {/* Live Catalog Table */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-normal">Live Inventory ({products.length})</h2>
          <div className="overflow-x-auto border border-neutral-200">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 text-xs text-neutral-500">
                <tr>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Photos</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs">{p.sku}</td>
                    <td className="py-3 px-4 font-medium">{p.name}</td>
                    <td className="py-3 px-4 text-xs text-neutral-600">{p.category?.name} · {p.subcategory}</td>
                    <td className="py-3 px-4 tabular-nums text-xs text-neutral-600">{p.images?.length ?? 0}</td>
                    <td className="py-3 px-4 tabular-nums">{formatInr(p.discountPriceInr ?? p.priceInr)}</td>
                    <td className="py-3 px-4 tabular-nums">{p.stockQuantity}</td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="text-xs font-medium text-neutral-700 hover:text-neutral-950 underline underline-offset-4 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                          showToast('Product removed.', 'neutral');
                          load();
                        }}
                        className="text-neutral-400 hover:text-neutral-950 cursor-pointer align-middle"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-4 w-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminGuard>
  );
}
