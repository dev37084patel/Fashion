import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';

export function Layout({ children }: { children: React.ReactNode }) {
  const { cart, account, wishlistIds, toasts, dismissToast } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterMsg('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewsletterMsg(data.message ?? 'Subscribed.');
        setNewsletterEmail('');
      } else {
        setNewsletterMsg(data.error ?? 'Could not subscribe.');
      }
    } catch {
      setNewsletterMsg('Unable to subscribe right now.');
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 text-sm transition-colors hover:text-neutral-950 pb-0.5 ${
      isActive ? 'text-neutral-950 border-b border-neutral-950 font-medium' : 'text-neutral-600'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      {/* Slim Top Bar — strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1.5 text-neutral-900 cursor-pointer"
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} />
            </button>
            <Link
              to="/"
              className="font-display text-2xl font-semibold tracking-[0.22em] text-neutral-950 whitespace-nowrap shrink-0"
            >
              KALA
            </Link>
          </div>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-7" aria-label="Primary">
            <NavLink to="/men" className={navLinkClass}>Men</NavLink>
            <NavLink to="/women" className={navLinkClass}>Women</NavLink>
            <NavLink to="/kids" className={navLinkClass}>Kids</NavLink>
            <NavLink to="/footwear" className={navLinkClass}>Footwear</NavLink>
            <NavLink to="/accessories" className={navLinkClass}>Accessories</NavLink>
            <NavLink to="/ai-stylist" className={navLinkClass}>Stylist</NavLink>
          </nav>

          {/* Zone 3: Minimal icon utilities + Bag */}
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="p-2 text-neutral-800 hover:text-neutral-950 transition-colors cursor-pointer"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </button>
            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative hidden sm:flex p-2 text-neutral-800 hover:text-neutral-950 transition-colors"
            >
              <Heart className="h-[18px] w-[18px]" strokeWidth={1.6} />
              {wishlistIds.length > 0 && (
                <span className="ml-0.5 text-[11px] font-medium tabular-nums">{wishlistIds.length}</span>
              )}
            </Link>
            <Link
              to={account ? '/profile' : '/login'}
              aria-label={account ? 'My Account' : 'Sign In'}
              className="hidden sm:flex items-center gap-1.5 p-2 text-neutral-800 hover:text-neutral-950 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
            >
              <User className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </Link>
            <Link
              to="/cart"
              className="flex items-center gap-2 px-3.5 py-2 bg-neutral-950 text-white text-xs font-medium tracking-wide hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span className="tabular-nums">Bag ({cart.itemCount})</span>
            </Link>
          </div>
        </div>

        {/* Expandable Search Strip */}
        {searchOpen && (
          <div className="border-t border-neutral-200 bg-white">
            <form
              onSubmit={handleSearch}
              className="max-w-[1440px] mx-auto px-5 md:px-10 py-3.5 flex items-center gap-4"
            >
              <Search className="h-4 w-4 text-neutral-400 shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search garments, fabrics, colors, or try: black blazer for wedding under 20000"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-400"
              />
              <button
                type="submit"
                className="px-4 py-1.5 bg-neutral-950 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-white h-full flex flex-col justify-between p-6 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-neutral-200">
                <span className="font-display text-2xl font-semibold tracking-[0.22em]">KALA</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-1.5 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-6 flex flex-col gap-4 text-base">
                {[
                  { to: '/shop', label: 'All Collections' },
                  { to: '/men', label: 'Men' },
                  { to: '/women', label: 'Women' },
                  { to: '/kids', label: 'Kids' },
                  { to: '/footwear', label: 'Footwear' },
                  { to: '/accessories', label: 'Accessories' },
                  { to: '/ai-stylist', label: 'AI Fashion Stylist' },
                  { to: '/virtual-try-on', label: 'Virtual Try-On' },
                  { to: '/offers', label: 'Offers & Coupons' },
                  { to: '/search', label: 'Smart Search' },
                ].map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 text-neutral-800 hover:text-neutral-950"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="pt-6 border-t border-neutral-200 flex flex-col gap-3 text-sm">
              <Link to={account ? '/profile' : '/login'} onClick={() => setMobileMenuOpen(false)} className="font-medium">
                {account ? account.email : 'Sign In / Register'}
              </Link>
              <Link to="/wishlist" onClick={() => setMobileMenuOpen(false)} className="text-neutral-600">
                Wishlist ({wishlistIds.length})
              </Link>
              <Link to="/orders" onClick={() => setMobileMenuOpen(false)} className="text-neutral-600">
                My Orders & Tracking
              </Link>
              {account?.role === 'admin' && (
                <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className="font-medium text-neutral-950">
                  Admin Studio
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-neutral-950 text-neutral-200 mt-20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-4 space-y-5">
            <p className="font-display text-3xl tracking-[0.22em] text-white">KALA</p>
            <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">
              An Indian-international monochrome fashion house uniting architectural tailoring, natural fibres, and Gemini-powered wardrobe curation.
            </p>
            <form onSubmit={handleNewsletter} className="pt-2 space-y-2.5 max-w-sm">
              <label htmlFor="newsletter-email" className="block text-xs text-neutral-400">
                Receive seasonal lookbooks and private releases
              </label>
              <div className="flex border-b border-neutral-600 focus-within:border-white transition-colors">
                <input
                  id="newsletter-email"
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Email address"
                  className="flex-1 bg-transparent py-2.5 text-sm text-white placeholder:text-neutral-500 outline-none"
                />
                <button
                  type="submit"
                  className="text-xs font-medium text-white px-3 hover:text-neutral-300 cursor-pointer whitespace-nowrap"
                >
                  Subscribe
                </button>
              </div>
              {newsletterMsg && <p className="text-xs text-neutral-300">{newsletterMsg}</p>}
            </form>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs text-neutral-400 tracking-wide">Collections</p>
            <ul className="space-y-2.5">
              <li><Link to="/shop" className="hover:text-white transition-colors">All Products</Link></li>
              <li><Link to="/men" className="hover:text-white transition-colors">Men</Link></li>
              <li><Link to="/women" className="hover:text-white transition-colors">Women</Link></li>
              <li><Link to="/kids" className="hover:text-white transition-colors">Kids</Link></li>
              <li><Link to="/footwear" className="hover:text-white transition-colors">Footwear</Link></li>
              <li><Link to="/accessories" className="hover:text-white transition-colors">Accessories</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs text-neutral-400 tracking-wide">Atelier & AI</p>
            <ul className="space-y-2.5">
              <li><Link to="/ai-stylist" className="hover:text-white transition-colors">AI Fashion Stylist</Link></li>
              <li><Link to="/virtual-try-on" className="hover:text-white transition-colors">Virtual Try-On</Link></li>
              <li><Link to="/search" className="hover:text-white transition-colors">Smart Search</Link></li>
              <li><Link to="/offers" className="hover:text-white transition-colors">Offers & Coupons</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About KALA</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact Concierge</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs text-neutral-400 tracking-wide">Client Care</p>
            <ul className="space-y-2.5">
              <li><Link to="/orders" className="hover:text-white transition-colors">My Orders</Link></li>
              <li><Link to="/track-order" className="hover:text-white transition-colors">Track Order</Link></li>
              <li><Link to="/addresses" className="hover:text-white transition-colors">Addresses</Link></li>
              <li><Link to="/notifications" className="hover:text-white transition-colors">Notifications</Link></li>
              <li><Link to="/profile" className="hover:text-white transition-colors">Profile & Fit</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs text-neutral-400 tracking-wide">Account</p>
            <ul className="space-y-2.5">
              <li><Link to="/login" className="hover:text-white transition-colors">Sign In</Link></li>
              <li><Link to="/register" className="hover:text-white transition-colors">Create Account</Link></li>
              <li><Link to="/wishlist" className="hover:text-white transition-colors">Wishlist</Link></li>
              <li><Link to="/cart" className="hover:text-white transition-colors">Shopping Bag</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">Admin Dashboard</Link></li>
              <li><Link to="/admin/products" className="hover:text-white transition-colors">Manage Catalog</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-800">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
            <p>© {new Date().getFullYear()} KALA Atelier. All rights reserved.</p>
            <p>INR pricing · Express shipping across India · Free above ₹4,999</p>
          </div>
        </div>
      </footer>

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-4 px-4 py-3 text-xs font-medium shadow-lg border ${
              t.tone === 'error'
                ? 'bg-neutral-950 text-white border-red-400'
                : t.tone === 'success'
                  ? 'bg-neutral-950 text-white border-neutral-800'
                  : 'bg-white text-neutral-950 border-neutral-200'
            }`}
          >
            <span>{t.message}</span>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="opacity-70 hover:opacity-100 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
