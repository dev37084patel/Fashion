import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Sparkles, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatInr } from '../lib/format.ts';
import type { OrderRecord, Product } from '../types/store.ts';
import { MEDIA } from '../db/catalog-data.ts';

function AdminGuard({ children }: { children: React.ReactNode }) {
  const { account, authLoading } = useStore();
  if (authLoading) return <div className="p-16 text-center text-sm text-neutral-500">Verifying access...</div>;
  if (!account || account.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Admin Access Required</h1>
        <p className="text-sm text-neutral-600">
          This studio route is restricted to authorized store administrators. Sign in with the configured admin account to continue.
        </p>
        <Link to="/login" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Sign In
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

interface PendingPaymentRecord {
  id: number;
  orderId: number;
  gateway: string;
  gatewayPaymentId: string | null;
  amountInr: number;
  method: string | null;
  createdAt: string;
}

interface DashboardPayload {
  metrics: {
    totalRevenueInr: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
  };
  salesSeries: Array<{ label: string; revenue: number; orders: number }>;
  recentOrders: OrderRecord[];
  lowStockProducts: Product[];
  customers: Array<{ id: number; email: string; role: string; createdAt: string }>;
  coupons: Array<{ id: number; code: string; description: string; discountType: string; discountValue: number; minOrderInr: number }>;
  pendingPayments?: PendingPaymentRecord[];
}

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [couponForm, setCouponForm] = useState({ code: '', description: '', discountType: 'percent', discountValue: 10, minOrderInr: 4000 });
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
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

  const verifyPayment = async (paymentId: number, approve: boolean) => {
    setVerifyingId(paymentId);
    try {
      const res = await authFetch(`/api/admin/payments/${paymentId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ approve }),
      });
      if (res.ok) {
        showToast(approve ? 'Payment verified and order confirmed.' : 'Payment marked as rejected.', approve ? 'success' : 'neutral');
        load();
      } else {
        showToast('Could not update payment status.', 'error');
      }
    } finally {
      setVerifyingId(null);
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

  const pendingPayments = data?.pendingPayments ?? [];

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-12">
        <div className="pb-6 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Dashboard & Analytics</h1>
          </div>
          <Link to="/admin/products" className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium">
            Manage Products & AI Studio
          </Link>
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 p-6 border border-neutral-200">
                <h2 className="font-display text-2xl font-normal mb-5">Revenue Timeline (INR)</h2>
                <div className="h-64">
                  {data.salesSeries.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.salesSeries}>
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#0a0a0a" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-sm text-neutral-400">
                      Revenue bars populate automatically as customer orders are confirmed.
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

            {/* Pending Payment Verifications (UPI / Bank Transfer UTRs) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-normal">Pending Payment Verifications</h2>
                <span className="text-xs text-neutral-500 tabular-nums">{pendingPayments.length} awaiting review</span>
              </div>
              <div className="overflow-x-auto border border-neutral-200">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 text-xs text-neutral-500">
                    <tr>
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">UTR / Reference</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {pendingPayments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-3 px-4 font-mono text-xs">#{pay.orderId}</td>
                        <td className="py-3 px-4 uppercase text-xs">{(pay.method ?? pay.gateway).replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 font-mono text-xs">{pay.gatewayPaymentId ?? '—'}</td>
                        <td className="py-3 px-4 tabular-nums font-medium">{formatInr(pay.amountInr)}</td>
                        <td className="py-3 px-4 text-xs text-neutral-500">
                          {new Date(pay.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            disabled={verifyingId === pay.id}
                            onClick={() => verifyPayment(pay.id, true)}
                            className="px-3 py-1.5 bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={verifyingId === pay.id}
                            onClick={() => verifyPayment(pay.id, false)}
                            className="px-3 py-1.5 border border-neutral-300 text-neutral-800 text-xs font-medium hover:border-neutral-950 cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </td>
                      </tr>
                    ))}
                    {pendingPayments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-neutral-500">
                          No UPI or bank transfer references awaiting verification.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Recent Orders */}
            <section className="space-y-4">
              <h2 className="font-display text-2xl font-normal">Recent Orders</h2>
              <div className="overflow-x-auto border border-neutral-200">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 text-xs text-neutral-500">
                    <tr>
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Total</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {data.recentOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                        <td className="py-3 px-4 uppercase text-xs">{o.paymentMethod.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 tabular-nums font-medium">{formatInr(o.totalInr)}</td>
                        <td className="py-3 px-4">
                          <select
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                            className="px-2.5 py-1 border border-neutral-300 text-xs bg-white"
                          >
                            {['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'failed'].map((s) => (
                              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                    {data.recentOrders.length === 0 && (
                      <tr><td colSpan={4} className="py-8 text-center text-neutral-500">No orders placed yet.</td></tr>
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

export function AdminProductsPage() {
  const { showToast } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    brand: 'KALA Atelier',
    categorySlug: 'women',
    subcategory: 'Apparel',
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
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        priceInr: Number(form.priceInr),
        discountPriceInr: Number(form.discountPriceInr) || null,
        stockQuantity: Number(form.stockQuantity),
        availableSizes: form.availableSizes.split(',').map((s) => s.trim()).filter(Boolean),
        availableColors: form.availableColors.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not add product.', 'error');
      return;
    }
    showToast('Product added to PostgreSQL catalog.', 'success');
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
      showToast('Studio image generated and attached to form.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate image.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AdminGuard>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 space-y-12">
        <div className="pb-6 border-b border-neutral-200 flex items-end justify-between">
          <div>
            <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-1">Admin Studio</p>
            <h1 className="font-display text-4xl font-normal">Product Management & AI Studio</h1>
          </div>
          <Link to="/admin" className="text-xs underline underline-offset-4">← Back to Dashboard</Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Add Product Form */}
          <form onSubmit={handleCreate} className="lg:col-span-6 p-6 border border-neutral-200 space-y-3 text-sm">
            <h2 className="font-display text-2xl font-normal mb-2">Add New Product</h2>
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="SKU (e.g. KLA-M-010)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required placeholder="Brand" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
              <select value={form.categorySlug} onChange={(e) => setForm({ ...form, categorySlug: e.target.value })} className="px-3 py-2 border border-neutral-300 bg-white">
                <option value="men">Men</option>
                <option value="women">Women</option>
                <option value="kids">Kids</option>
                <option value="footwear">Footwear</option>
                <option value="accessories">Accessories</option>
              </select>
              <input placeholder="Subcategory" value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required type="number" placeholder="Price INR" value={form.priceInr} onChange={(e) => setForm({ ...form, priceInr: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input type="number" placeholder="Discount INR" value={form.discountPriceInr} onChange={(e) => setForm({ ...form, discountPriceInr: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input required type="number" placeholder="Stock" value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: Number(e.target.value) })} className="px-3 py-2 border border-neutral-300 tabular-nums" />
              <input required placeholder="Sizes (S, M, L)" value={form.availableSizes} onChange={(e) => setForm({ ...form, availableSizes: e.target.value })} className="px-3 py-2 border border-neutral-300" />
              <input required placeholder="Colors (Obsidian, Ivory)" value={form.availableColors} onChange={(e) => setForm({ ...form, availableColors: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
              <textarea required rows={3} placeholder="Product description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="col-span-2 px-3 py-2 border border-neutral-300" />
            </div>
            <button type="submit" className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold cursor-pointer">
              Save Product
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
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs">{p.sku}</td>
                    <td className="py-3 px-4 font-medium">{p.name}</td>
                    <td className="py-3 px-4 text-xs text-neutral-600">{p.category?.name}</td>
                    <td className="py-3 px-4 tabular-nums">{formatInr(p.discountPriceInr ?? p.priceInr)}</td>
                    <td className="py-3 px-4 tabular-nums">{p.stockQuantity}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                          showToast('Product removed.', 'neutral');
                          load();
                        }}
                        className="text-neutral-400 hover:text-neutral-950 cursor-pointer"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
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
