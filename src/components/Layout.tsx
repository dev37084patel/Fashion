import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Globe, Heart, LogOut, Menu, Search, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { SUPPORTED_COUNTRIES } from '../lib/format.ts';
import type { Category } from '../types/store.ts';

const FALLBACK_CATEGORIES: Category[] = [
  { id: 1, slug: 'men', name: 'Men', description: null, sortOrder: 1, subcategories: [] },
  { id: 2, slug: 'women', name: 'Women', description: null, sortOrder: 2, subcategories: [] },
  { id: 3, slug: 'kids', name: 'Kids', description: null, sortOrder: 3, subcategories: [] },
  { id: 4, slug: 'footwear', name: 'Footwear', description: null, sortOrder: 4, subcategories: [] },
  { id: 5, slug: 'accessories', name: 'Accessories', description: null, sortOrder: 5, subcategories: [] },
  { id: 6, slug: 'watches', name: 'Watches', description: null, sortOrder: 6, subcategories: [] },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { cart, account, wishlistIds, toasts, dismissToast, countryCode, country, setCountryCode, signOutUser } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>(FALLBACK_CATEGORIES);
  const [expandedCatSlug, setExpandedCatSlug] = useState<string | null>(null);
  const [desktopMenuSlug, setDesktopMenuSlug] = useState<string | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const showBackButton = location.pathname !== '/';

  const handleGoBack = () => {
    if (location.key !== 'default') {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/categories')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { categories?: Category[] } | null) => {
        if (!active || !d?.categories || d.categories.length === 0) return;
        setCategories(d.categories);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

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

  const accountInitial = account?.email ? account.email[0].toUpperCase() : 'K';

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

          {/* Zone 2: Concise single-line navigation links with live subcategory dropdowns */}
          <nav
            className="hidden lg:flex items-center gap-7 h-full"
            aria-label="Primary"
            onMouseLeave={() => setDesktopMenuSlug(null)}
          >
            {categories.map((cat) => {
              const subs = cat.subcategories ?? [];
              const isOpen = desktopMenuSlug === cat.slug && subs.length > 0;
              return (
                <div
                  key={cat.slug}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => setDesktopMenuSlug(cat.slug)}
                >
                  <NavLink
                    to={`/${cat.slug}`}
                    onClick={() => setDesktopMenuSlug(null)}
                    className={navLinkClass}
                  >
                    {cat.name}
                  </NavLink>
                  {isOpen && (
                    <div
                      className={`absolute left-0 top-full bg-white border border-neutral-200 shadow-lg py-2 z-50 ${
                        subs.length > 8 ? 'w-[420px] max-h-[70vh] overflow-y-auto' : 'w-56'
                      }`}
                    >
                      <Link
                        to={`/${cat.slug}`}
                        onClick={() => setDesktopMenuSlug(null)}
                        className="block px-4 py-2 text-xs font-semibold text-neutral-950 border-b border-neutral-100 hover:bg-neutral-50"
                      >
                        View All {cat.name}
                      </Link>
                      <div className={subs.length > 8 ? 'grid grid-cols-2 py-1' : 'py-1'}>
                        {subs.map((sub) => (
                          <Link
                            key={sub.id}
                            to={`/${cat.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                            onClick={() => setDesktopMenuSlug(null)}
                            className="block px-4 py-1.5 text-xs text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950 transition-colors"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <NavLink to="/ai-stylist" className={navLinkClass}>Stylist</NavLink>
          </nav>

          {/* Zone 3: Minimal country/currency selector + icon utilities + Bag */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-1 text-xs text-neutral-700 whitespace-nowrap shrink-0">
              <Globe className="h-3.5 w-3.5 text-neutral-500 shrink-0" strokeWidth={1.6} />
              <label htmlFor="header-country-select" className="sr-only">Select country and currency</label>
              <select
                id="header-country-select"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="bg-transparent text-xs font-medium text-neutral-900 outline-none cursor-pointer pr-1"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.currency}
                  </option>
                ))}
              </select>
            </div>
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

            {account ? (
              <div ref={accountMenuRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-label="Account menu"
                  aria-expanded={accountMenuOpen}
                  className="flex items-center gap-2 p-1 text-neutral-900 hover:text-neutral-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="h-7 w-7 rounded-full bg-neutral-950 text-white text-xs font-medium flex items-center justify-center">
                    {accountInitial}
                  </span>
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-neutral-200 shadow-lg py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-neutral-100">
                      <p className="text-xs font-medium text-neutral-950 truncate">{account.email}</p>
                      <p className="text-[11px] text-neutral-500 mt-0.5 flex items-center gap-1 capitalize">
                        {account.role === 'admin' && <ShieldCheck className="h-3 w-3 text-neutral-950" strokeWidth={1.8} />}
                        {account.role === 'admin' ? 'Administrator' : 'Member Account'}
                      </p>
                    </div>
                    <div className="py-1 text-xs">
                      <Link to="/profile" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950">
                        Profile & Measurements
                      </Link>
                      <Link to="/orders" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950">
                        My Orders
                      </Link>
                      <Link to="/addresses" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950">
                        Saved Addresses
                      </Link>
                      <Link to="/wishlist" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950">
                        Wishlist ({wishlistIds.length})
                      </Link>
                      {account.role === 'admin' && (
                        <Link to="/admin" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-2 font-medium text-neutral-950 border-t border-neutral-100 mt-1 pt-2 hover:bg-neutral-50">
                          Admin Studio
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-neutral-100 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          setAccountMenuOpen(false);
                          await signOutUser();
                          navigate('/');
                        }}
                        className="w-full px-4 py-2 text-left text-xs text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950 flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                aria-label="Sign In"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-neutral-800 hover:text-neutral-950 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
              >
                <User className="h-[17px] w-[17px]" strokeWidth={1.6} />
                <span>Sign In</span>
              </Link>
            )}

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
              <nav className="mt-5 flex flex-col text-base">
                <Link
                  to="/shop"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-neutral-950 font-medium border-b border-neutral-100"
                >
                  All Collections
                </Link>

                {/* Every category with expandable subcategories */}
                <div className="divide-y divide-neutral-100 border-b border-neutral-200">
                  {categories.map((cat) => {
                    const subs = cat.subcategories ?? [];
                    const isExpanded = expandedCatSlug === cat.slug;
                    return (
                      <div key={cat.slug} className="py-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/${cat.slug}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex-1 py-2 text-neutral-900 hover:text-neutral-950"
                          >
                            {cat.name}
                          </Link>
                          {subs.length > 0 && (
                            <button
                              type="button"
                              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${cat.name} subcategories`}
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedCatSlug(isExpanded ? null : cat.slug)}
                              className="p-2 -mr-2 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                            >
                              <ChevronDown
                                className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-neutral-950' : ''}`}
                                strokeWidth={1.6}
                              />
                            </button>
                          )}
                        </div>
                        {isExpanded && subs.length > 0 && (
                          <div className="pl-4 pb-2.5 ml-0.5 border-l border-neutral-200 flex flex-col gap-1">
                            <Link
                              to={`/${cat.slug}`}
                              onClick={() => setMobileMenuOpen(false)}
                              className="py-1.5 text-xs font-medium text-neutral-950 hover:underline underline-offset-4"
                            >
                              View All {cat.name}
                            </Link>
                            {subs.map((sub) => (
                              <Link
                                key={sub.id}
                                to={`/${cat.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                                onClick={() => setMobileMenuOpen(false)}
                                className="py-1.5 text-sm text-neutral-600 hover:text-neutral-950 transition-colors"
                              >
                                {sub.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 flex flex-col gap-1">
                  {[
                    { to: '/ai-stylist', label: 'AI Fashion Stylist' },
                    { to: '/virtual-try-on', label: 'Virtual Try-On' },
                    { to: '/offers', label: 'Offers & Coupons' },
                    { to: '/search', label: 'Smart Search' },
                  ].map((link) => (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className="py-2 text-neutral-800 hover:text-neutral-950"
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </nav>
            </div>
            <div className="pt-6 border-t border-neutral-200 flex flex-col gap-3 text-sm">
              <div className="pb-2">
                <label htmlFor="mobile-country-select" className="block text-[11px] text-neutral-500 mb-1">
                  Country & Currency
                </label>
                <select
                  id="mobile-country-select"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-xs bg-white outline-none"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
              </div>
              <Link to={account ? '/profile' : '/login'} onClick={() => setMobileMenuOpen(false)} className="font-medium truncate">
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
              {account && (
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOutUser();
                    navigate('/');
                  }}
                  className="text-left text-neutral-600 hover:text-neutral-950 pt-2 border-t border-neutral-100 flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.6} />
                  Sign Out
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {showBackButton && (
          <div className="border-b border-neutral-100 bg-white">
            <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-2">
              <button
                type="button"
                onClick={handleGoBack}
                aria-label="Go back to previous page"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer py-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Back</span>
              </button>
            </div>
          </div>
        )}
        {children}
      </main>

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
              <li><Link to="/watches" className="hover:text-white transition-colors">Luxury Watches</Link></li>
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
              <li><Link to="/size-guide" className="hover:text-white transition-colors">Size & Fit Guide</Link></li>
              <li><Link to="/returns" className="hover:text-white transition-colors">Shipping & Returns</Link></li>
              <li><Link to="/addresses" className="hover:text-white transition-colors">Addresses</Link></li>
              <li><Link to="/notifications" className="hover:text-white transition-colors">Notifications</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs text-neutral-400 tracking-wide">Account & Admin</p>
            <ul className="space-y-2.5">
              <li><Link to="/profile" className="hover:text-white transition-colors">Profile & Fit</Link></li>
              <li><Link to="/wishlist" className="hover:text-white transition-colors">Wishlist</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">Admin Dashboard</Link></li>
              <li><Link to="/admin/orders" className="hover:text-white transition-colors">Category Orders</Link></li>
              <li><Link to="/admin/categories" className="hover:text-white transition-colors">Categories & Subcategories</Link></li>
              <li><Link to="/admin/products" className="hover:text-white transition-colors">Manage Catalog</Link></li>
              <li><Link to="/pages" className="hover:text-white transition-colors">All Store Pages</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-800">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
            <p>© {new Date().getFullYear()} KALA Atelier. All rights reserved.</p>
            <p>
              Viewing {country.name} ({country.currency}) · {country.shippingNote} · Settled in INR
            </p>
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
