import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { motion } from 'framer-motion';
import { MEDIA } from '../db/catalog-data.ts';
import type { Category, Product } from '../types/store.ts';
import { ProductCard, ProductVisual } from '../components/ProductCard.tsx';

const TABS = [
  { id: 'featured', label: 'Featured' },
  { id: 'new', label: 'New Arrivals' },
  { id: 'trending', label: 'Trending' },
  { id: 'bestseller', label: 'Best Sellers' },
  { id: 'exclusive', label: 'Exclusive' },
] as const;

export function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('featured');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`/api/products?flag=${activeTab}&limit=8`).then((r) => r.json()),
      fetch('/api/categories').then((r) => r.json()),
    ])
      .then(([prodData, catData]) => {
        if (!active) return;
        setProducts(prodData.products ?? []);
        setCategories(catData.categories ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  return (
    <div>
      {/* 1. Editorial Campaign Hero */}
      <section className="relative h-[82vh] min-h-[540px] max-h-[840px] w-full overflow-hidden bg-neutral-950">
        <ProductVisual
          src={MEDIA.hero}
          alt="KALA Autumn Winter 2026 monochrome architectural tailoring campaign"
          focalPosition="50% 25%"
          className="object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10"
          aria-hidden="true"
        />
        <div className="absolute inset-0 max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20 flex flex-col justify-end">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl"
          >
            <p className="text-xs text-neutral-300 tracking-[0.2em] uppercase mb-3">
              Autumn / Winter 2026
            </p>
            <h1 className="font-display text-white text-[clamp(2.75rem,6vw,4.75rem)] leading-[1.03] font-normal tracking-tight">
              Form, Shadow, Silhouette.
            </h1>
            <p className="mt-4 text-sm md:text-base text-neutral-200 max-w-lg leading-relaxed">
              Architectural tailoring in merino wool, mulberry silk, and Italian calfskin — designed across Mumbai, Jaipur, and Bengaluru.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link
                to="/shop"
                className="px-6 py-3 bg-white text-neutral-950 text-xs font-semibold tracking-wide hover:bg-neutral-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                Explore Collection
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/ai-stylist"
                className="px-6 py-3 border border-white/60 text-white text-xs font-medium tracking-wide hover:bg-white hover:text-neutral-950 transition-colors whitespace-nowrap"
              >
                Open AI Stylist
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Service & House Pillars Strip */}
      <section className="border-b border-neutral-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div className="flex items-start gap-3">
            <Truck className="h-4 w-4 text-neutral-950 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <p className="font-semibold text-neutral-950">Complimentary Express Shipping</p>
              <p className="text-neutral-500 mt-0.5">Free pan-India dispatch above ₹4,999.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <RefreshCw className="h-4 w-4 text-neutral-950 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <p className="font-semibold text-neutral-950">14-Day Easy Returns</p>
              <p className="text-neutral-500 mt-0.5">Hassle-free exchanges and size swaps.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-4 w-4 text-neutral-950 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <p className="font-semibold text-neutral-950">Multi-Method Checkout</p>
              <p className="text-neutral-500 mt-0.5">UPI, Bank Transfer, Stripe, Razorpay & COD.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Sparkles className="h-4 w-4 text-neutral-950 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <p className="font-semibold text-neutral-950">Email OTP, Google & AI Styling</p>
              <p className="text-neutral-500 mt-0.5">Country-wise pricing across 8 currencies.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Shop by Department — 5 Uniform Editorial Frames */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-neutral-200">
          <div>
            <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Departments</p>
            <h2 className="font-display text-3xl md:text-4xl font-normal text-neutral-950">
              Curated Disciplines
            </h2>
          </div>
          <Link to="/shop" className="text-xs font-medium text-neutral-900 hover:underline underline-offset-4 inline-flex items-center gap-1.5">
            View entire catalog
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 md:gap-6">
          {(categories.length > 0
            ? categories
            : [
                { id: 1, slug: 'men', name: 'Men', description: '', heroImageUrl: MEDIA.men, sortOrder: 1 },
                { id: 2, slug: 'women', name: 'Women', description: '', heroImageUrl: MEDIA.women, sortOrder: 2 },
                { id: 3, slug: 'kids', name: 'Kids', description: '', heroImageUrl: MEDIA.kids, sortOrder: 3 },
                { id: 4, slug: 'footwear', name: 'Footwear', description: '', heroImageUrl: MEDIA.footwear, sortOrder: 4 },
                { id: 5, slug: 'accessories', name: 'Accessories', description: '', heroImageUrl: MEDIA.accessories, sortOrder: 5 },
              ]
          ).map((cat) => (
            <Link key={cat.slug} to={`/${cat.slug}`} className="group block">
              <div className="aspect-[3/4] overflow-hidden bg-neutral-100">
                <ProductVisual
                  src={cat.heroImageUrl ?? cat.heroImage ?? MEDIA.women}
                  alt={`${cat.name} collection`}
                  focalPosition={cat.slug === 'footwear' || cat.slug === 'accessories' ? '50% 50%' : '50% 18%'}
                  className="group-hover:scale-[1.04]"
                />
              </div>
              <div className="pt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-950">{cat.name}</span>
                <ArrowRight className="h-3.5 w-3.5 text-neutral-400 group-hover:text-neutral-950 group-hover:translate-x-0.5 transition-all" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Filterable Collection Showcase */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-neutral-200">
          <div>
            <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Selection</p>
            <h2 className="font-display text-3xl md:text-4xl font-normal text-neutral-950">
              Seasonal Edit
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1 bg-neutral-100 p-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-3 animate-pulse">
                <div className="aspect-[3/4] bg-neutral-100" />
                <div className="h-3 w-24 bg-neutral-100" />
                <div className="h-4 w-48 bg-neutral-100" />
                <div className="h-4 w-20 bg-neutral-100" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 4. AI Atelier Split Spotlight + Client Testimonials */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 bg-neutral-950 text-white items-stretch">
          <div className="aspect-[4/3] lg:aspect-auto overflow-hidden">
            <ProductVisual
              src={MEDIA.women}
              alt="KALA Personal AI Styling and Virtual Try-On"
              focalPosition="50% 15%"
              className="lg:h-full object-cover"
            />
          </div>
          <div className="p-8 md:p-14 lg:p-20 flex flex-col justify-center">
            <p className="text-xs text-neutral-400 tracking-[0.18em] uppercase mb-3">
              Private Styling Suite
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-normal leading-tight text-white">
              Intelligent Wardrobe Curation
            </h2>
            <p className="mt-5 text-sm md:text-base text-neutral-300 leading-relaxed max-w-lg">
              Share your occasion, budget in INR, and preferred monochrome palette. Our Gemini-powered stylist selects real pieces from our catalog and lets you preview fits with our virtual try-on workflow.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/ai-stylist"
                className="px-6 py-3 bg-white text-neutral-950 text-xs font-semibold tracking-wide hover:bg-neutral-200 transition-colors"
              >
                Launch AI Stylist
              </Link>
              <Link
                to="/virtual-try-on"
                className="px-6 py-3 border border-neutral-600 text-white text-xs font-medium tracking-wide hover:border-white transition-colors"
              >
                Virtual Try-On Studio
              </Link>
            </div>
            <div className="mt-12 pt-8 border-t border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-neutral-400">
              <div>
                <p className="text-neutral-200 font-medium leading-relaxed">
                  "The AI stylist paired the Charcoal Wool Blazer with the Obsidian Chelsea Boot under my ₹28,000 budget — I wore the exact look to a Mumbai reception."
                </p>
                <p className="mt-2">Arjun Deshmukh · Product Architect, Pune</p>
              </div>
              <div>
                <p className="text-neutral-200 font-medium leading-relaxed">
                  "Clean tailoring, fast delivery across Bengaluru, and the size recommender nailed the shoulder fit on the first order."
                </p>
                <p className="mt-2">Meera Nair · Creative Director, Bengaluru</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
