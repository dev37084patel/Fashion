import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const MENS_SIZES = [
  { size: 'XS', chest: '86–91', waist: '71–76', shoulder: '42' },
  { size: 'S', chest: '92–97', waist: '77–82', shoulder: '44' },
  { size: 'M', chest: '98–103', waist: '83–88', shoulder: '46' },
  { size: 'L', chest: '104–109', waist: '89–94', shoulder: '48' },
  { size: 'XL', chest: '110–115', waist: '95–100', shoulder: '50' },
  { size: 'XXL', chest: '116–122', waist: '101–107', shoulder: '52' },
];

const WOMENS_SIZES = [
  { size: 'XS', bust: '80–84', waist: '62–66', hips: '88–92' },
  { size: 'S', bust: '85–89', waist: '67–71', hips: '93–97' },
  { size: 'M', bust: '90–95', waist: '72–77', hips: '98–103' },
  { size: 'L', bust: '96–101', waist: '78–83', hips: '104–109' },
  { size: 'XL', bust: '102–108', waist: '84–90', hips: '110–116' },
];

const FOOTWEAR_SIZES = [
  { uk: '6', eu: '40', cm: '25.0' },
  { uk: '7', eu: '41', cm: '25.8' },
  { uk: '8', eu: '42', cm: '26.6' },
  { uk: '9', eu: '43', cm: '27.5' },
  { uk: '10', eu: '44', cm: '28.3' },
  { uk: '11', eu: '45', cm: '29.1' },
];

export function SizeGuidePage() {
  const [tab, setTab] = useState<'men' | 'women' | 'footwear'>('men');

  return (
    <div className="max-w-[1100px] mx-auto px-5 md:px-10 py-12 md:py-16 space-y-10">
      <div className="pb-8 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">Atelier Fit Standards</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Size & Fit Guide</h1>
        <p className="mt-3 text-sm text-neutral-600 max-w-xl">
          All garment measurements are listed in centimetres. Use our charts below alongside the fit recommendation on each product page.
        </p>
      </div>

      <div className="inline-flex bg-neutral-100 p-1 gap-1">
        {[
          { id: 'men', label: 'Men' },
          { id: 'women', label: 'Women' },
          { id: 'footwear', label: 'Footwear' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-5 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === t.id ? 'bg-neutral-950 text-white' : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto border border-neutral-200">
        {tab === 'men' && (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="py-3.5 px-5">Size</th>
                <th className="py-3.5 px-5">Chest (cm)</th>
                <th className="py-3.5 px-5">Waist (cm)</th>
                <th className="py-3.5 px-5">Shoulder (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {MENS_SIZES.map((r) => (
                <tr key={r.size}>
                  <td className="py-3.5 px-5 font-semibold">{r.size}</td>
                  <td className="py-3.5 px-5">{r.chest}</td>
                  <td className="py-3.5 px-5">{r.waist}</td>
                  <td className="py-3.5 px-5">{r.shoulder}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'women' && (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="py-3.5 px-5">Size</th>
                <th className="py-3.5 px-5">Bust (cm)</th>
                <th className="py-3.5 px-5">Waist (cm)</th>
                <th className="py-3.5 px-5">Hips (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {WOMENS_SIZES.map((r) => (
                <tr key={r.size}>
                  <td className="py-3.5 px-5 font-semibold">{r.size}</td>
                  <td className="py-3.5 px-5">{r.bust}</td>
                  <td className="py-3.5 px-5">{r.waist}</td>
                  <td className="py-3.5 px-5">{r.hips}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'footwear' && (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="py-3.5 px-5">UK / India</th>
                <th className="py-3.5 px-5">EU</th>
                <th className="py-3.5 px-5">Foot Length (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {FOOTWEAR_SIZES.map((r) => (
                <tr key={r.uk}>
                  <td className="py-3.5 px-5 font-semibold">{r.uk}</td>
                  <td className="py-3.5 px-5">{r.eu}</td>
                  <td className="py-3.5 px-5">{r.cm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="p-6 bg-neutral-50 border border-neutral-200 flex flex-wrap items-center justify-between gap-4 text-sm">
        <p className="text-neutral-700">Need tailored guidance for an upcoming event or silhouette?</p>
        <Link to="/ai-stylist" className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium">
          Ask AI Stylist
        </Link>
      </div>
    </div>
  );
}

export function ReturnsPolicyPage() {
  const sections = [
    {
      title: 'Pan-India & Global Dispatch',
      body: 'Orders support Direct UPI / QR Transfer, Bank Transfer (NEFT / IMPS), Cash on Delivery (COD), Stripe Checkout, and Razorpay. Standard express dispatch across India arrives within 3–5 business days, complimentary above ₹4,999. Prices display in your selected country currency and settle in INR.',
    },
    {
      title: '14-Day Returns & Size Exchanges',
      body: 'Unworn garments with original atelier tags and garment bags may be exchanged or returned within 14 calendar days of delivery. Contact our concierge desk with your order reference number to arrange a complimentary doorstep pickup.',
    },
    {
      title: 'Footwear & Leather Goods Care',
      body: 'Try footwear on clean indoor surfaces only. Dust bags, original boxes, and care cards must accompany returned leather accessories and boots.',
    },
    {
      title: 'Order Tracking & Category History',
      body: 'Track shipments live from your account orders page, filter your orders by category (Men, Women, Kids, Footwear, Accessories), and receive email and in-app notifications as dispatch progresses.',
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-10 py-12 md:py-16 space-y-10">
      <div className="pb-8 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">Client Care</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Shipping & Returns</h1>
      </div>

      <div className="divide-y divide-neutral-200">
        {sections.map((s) => (
          <section key={s.title} className="py-7 first:pt-0 space-y-2.5">
            <h2 className="font-display text-2xl font-normal text-neutral-950">{s.title}</h2>
            <p className="text-sm text-neutral-600 leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link to="/track-order" className="px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Track an Order
        </Link>
        <Link to="/contact" className="px-6 py-3 border border-neutral-950 text-xs font-medium">
          Contact Concierge
        </Link>
      </div>
    </div>
  );
}

const DIRECTORY_GROUPS: Array<{ title: string; pages: Array<{ label: string; path: string; desc: string }> }> = [
  {
    title: 'Storefront & Collections',
    pages: [
      { label: 'Home', path: '/', desc: 'Editorial campaign, service pillars & seasonal edit' },
      { label: 'All Collections', path: '/shop', desc: 'Complete catalog with filters and sorting' },
      { label: 'Men', path: '/men', desc: 'Tailoring, overshirts, shirting & knitwear' },
      { label: 'Women', path: '/women', desc: 'Draped silk, structured coats & trousers' },
      { label: 'Kids', path: '/kids', desc: 'Organic cotton & minimal youth silhouettes' },
      { label: 'Footwear', path: '/footwear', desc: 'Leather boots, loafers & court sneakers' },
      { label: 'Accessories', path: '/accessories', desc: 'Totes, scarves, eyewear & belts' },
      { label: 'Smart Search', path: '/search', desc: 'Natural-language & attribute product search' },
    ],
  },
  {
    title: 'AI Atelier & Styling',
    pages: [
      { label: 'AI Fashion Stylist', path: '/ai-stylist', desc: 'Occasion-based Gemini outfit recommendations' },
      { label: 'Virtual Try-On Studio', path: '/virtual-try-on', desc: 'Upload a photo to preview silhouettes' },
      { label: 'Offers & Coupons', path: '/offers', desc: 'Active atelier privilege codes' },
      { label: 'Size & Fit Guide', path: '/size-guide', desc: 'Men, Women & Footwear measurement charts' },
    ],
  },
  {
    title: 'Shopping & Payment Gateway',
    pages: [
      { label: 'Wishlist', path: '/wishlist', desc: 'Saved garments and accessories' },
      { label: 'Shopping Bag', path: '/cart', desc: 'Quantities, coupons & country-wise pricing' },
      { label: 'Checkout', path: '/checkout', desc: 'Delivery address & payment method selector' },
      { label: 'Payment Gateway', path: '/payment', desc: 'UPI, Bank Transfer, COD, Stripe & Razorpay' },
    ],
  },
  {
    title: 'Orders & Client Account',
    pages: [
      { label: 'My Orders (Category-Wise)', path: '/orders', desc: 'Filter order history by category' },
      { label: 'Track Order', path: '/track-order', desc: 'Live shipment milestones by reference number' },
      { label: 'My Profile', path: '/profile', desc: 'Personal details & fit measurements' },
      { label: 'Addresses', path: '/addresses', desc: 'Manage saved delivery addresses' },
      { label: 'Notifications', path: '/notifications', desc: 'Order confirmations & payment updates' },
    ],
  },
  {
    title: 'Authentication',
    pages: [
      { label: 'Sign In (OTP / Password / Google)', path: '/login', desc: '6-digit Email OTP, password, inline forgot reset & Google Auth' },
      { label: 'Create Account', path: '/register', desc: 'Google one-click or email registration' },
      { label: 'Forgot Password', path: '/forgot-password', desc: 'Reset link via Firebase Authentication' },
      { label: 'Email Verification', path: '/verify-email', desc: 'Verify inbox status & resend link' },
    ],
  },
  {
    title: 'House & Support',
    pages: [
      { label: 'About KALA', path: '/about', desc: 'Brand craft, ateliers & material philosophy' },
      { label: 'Contact Concierge', path: '/contact', desc: 'Direct inquiry & tailoring support form' },
      { label: 'Shipping & Returns', path: '/returns', desc: 'Dispatch times, payment methods & returns' },
      { label: 'Page Directory', path: '/pages', desc: 'Complete map of all storefront pages' },
    ],
  },
  {
    title: 'Admin Studio',
    pages: [
      { label: 'Admin Dashboard', path: '/admin', desc: 'Revenue, payment verification & category-wise orders' },
      { label: 'Categories & Subcategories', path: '/admin/categories', desc: 'Create & organize nested product taxonomy' },
      { label: 'Category-Wise Orders', path: '/admin/orders', desc: 'Manage & filter orders by department' },
      { label: 'Manage Products & AI Studio', path: '/admin/products', desc: 'Inventory CRUD & studio image generator' },
    ],
  },
];

export function SiteDirectoryPage() {
  const totalPages = DIRECTORY_GROUPS.reduce((sum, g) => sum + g.pages.length, 0);

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-10 py-12 md:py-16 space-y-12">
      <div className="pb-8 border-b border-neutral-200 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 uppercase tracking-[0.16em] mb-2">Storefront Index</p>
          <h1 className="font-display text-4xl md:text-5xl font-normal">All Store Pages</h1>
        </div>
        <span className="text-xs text-neutral-500 tabular-nums">{totalPages} functional pages (+ individual product detail pages)</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {DIRECTORY_GROUPS.map((group) => (
          <section key={group.title} className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-950 pb-2 border-b border-neutral-950">
              {group.title}
            </h2>
            <ul className="space-y-3">
              {group.pages.map((page) => (
                <li key={page.path}>
                  <Link
                    to={page.path}
                    className="group flex items-start justify-between gap-3 py-1 hover:text-neutral-950"
                  >
                    <div>
                      <p className="text-sm font-medium text-neutral-900 group-hover:underline underline-offset-4">
                        {page.label}
                      </p>
                      <p className="text-xs text-neutral-500 mt-0.5">{page.desc}</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-neutral-300 group-hover:text-neutral-950 shrink-0 mt-1 transition-colors" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
