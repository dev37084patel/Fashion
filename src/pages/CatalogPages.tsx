import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { Product, Subcategory } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';

const CATEGORY_COPY: Record<string, { title: string; subtitle: string }> = {
  all: { title: 'All Collections', subtitle: 'Complete monochrome tailoring, leather objects, footwear, knitwear, and luxury timepieces.' },
  men: { title: "Men's Collection", subtitle: 'Structured wool blazers, crisp Supima shirts, knitwear, denim, outerwear, and accessories.' },
  women: { title: "Women's Collection", subtitle: 'Pleated mulberry silk dresses, draped trenches, ethnic edits, knitwear, handbags, and footwear.' },
  kids: { title: 'Kids Collection', subtitle: 'GOTS-certified organic cotton overshirts, dresses, knitwear, and essentials.' },
  footwear: { title: 'Footwear', subtitle: 'Italian calfskin Chelsea boots, suede loafers, court sneakers, slides, and sculpted mules.' },
  accessories: { title: 'Accessories', subtitle: 'Architectural pebbled leather totes, scarves, belts, eyewear, and clutches.' },
  watches: { title: 'Luxury Watches', subtitle: 'Original brand-neutral automatic, chronograph, gold-tone, steel, and leather-strap timepieces.' },
};

export function ProductListingPage({ category = 'all' }: { category?: string }) {
  const { country } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSub = searchParams.get('subcategory') ?? '';

  const [products, setProducts] = useState<Product[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [materials, setMaterials] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('featured');
  const [selectedSubcategory, setSelectedSubcategory] = useState(initialSub);
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedFlag, setSelectedFlag] = useState('');
  const [minRating, setMinRating] = useState('');
  const [minDiscount, setMinDiscount] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const copy = CATEGORY_COPY[category] ?? {
    title: category.charAt(0).toUpperCase() + category.slice(1).replace(/-/g, ' '),
    subtitle: 'Curated pieces from the KALA seasonal wardrobe.',
  };

  useEffect(() => {
    setSelectedSubcategory(searchParams.get('subcategory') ?? '');
  }, [category, searchParams]);

  useEffect(() => {
    setPage(1);
  }, [category, selectedSubcategory, sort, selectedBrand, selectedColor, selectedSize, selectedMaterial, selectedFlag, minRating, minDiscount, minPrice, maxPrice]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (category && category !== 'all') params.set('category', category);
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (sort) params.set('sort', sort);
    if (selectedBrand) params.set('brand', selectedBrand);
    if (selectedColor) params.set('color', selectedColor);
    if (selectedSize) params.set('size', selectedSize);
    if (selectedMaterial) params.set('material', selectedMaterial);
    if (selectedFlag) params.set('flag', selectedFlag);
    if (minRating) params.set('minRating', minRating);
    if (minDiscount) params.set('minDiscount', minDiscount);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    params.set('page', String(page));
    params.set('limit', '12');

    fetch(`/api/products?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setProducts(data.products ?? []);
        setBrands(data.brands ?? []);
        setColors(data.colors ?? []);
        setSizes(data.sizes ?? []);
        setMaterials(data.materials ?? []);
        setSubcategories(data.subcategories ?? []);
        setTotal(data.total ?? 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, selectedSubcategory, sort, selectedBrand, selectedColor, selectedSize, selectedMaterial, selectedFlag, minRating, minDiscount, minPrice, maxPrice, page]);

  const handleSelectSubcategory = (slug: string) => {
    setSelectedSubcategory(slug);
    const next = new URLSearchParams(searchParams);
    if (slug) next.set('subcategory', slug);
    else next.delete('subcategory');
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    handleSelectSubcategory('');
    setSelectedBrand('');
    setSelectedColor('');
    setSelectedSize('');
    setSelectedMaterial('');
    setSelectedFlag('');
    setMinRating('');
    setMinDiscount('');
    setMinPrice('');
    setMaxPrice('');
    setSort('featured');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">
            KALA · {total} {total === 1 ? 'Piece' : 'Pieces'} · {country.currency}
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-normal text-neutral-950">
            {copy.title}
          </h1>
          <p className="mt-2.5 text-sm text-neutral-600 max-w-xl">{copy.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 text-xs font-medium text-neutral-900 hover:border-neutral-950 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-4 py-2 border border-neutral-300 bg-white text-xs font-medium text-neutral-900 outline-none focus:border-neutral-950 cursor-pointer"
          >
            <option value="featured">Sort: Featured</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="newest">Sort: Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>
        </div>
      </div>

      {/* Subcategory Filter Bar */}
      {subcategories.length > 0 && (
        <div className="py-4 border-b border-neutral-200 flex items-center gap-5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => handleSelectSubcategory('')}
            className={`whitespace-nowrap shrink-0 text-xs pb-1 transition-colors cursor-pointer ${
              !selectedSubcategory
                ? 'font-semibold text-neutral-950 border-b border-neutral-950'
                : 'text-neutral-500 hover:text-neutral-950'
            }`}
          >
            All {category === 'all' ? 'Subcategories' : copy.title.replace(' Collection', '')}
          </button>
          {subcategories.map((sub) => {
            const active =
              selectedSubcategory.toLowerCase() === sub.slug.toLowerCase() ||
              selectedSubcategory.toLowerCase() === sub.name.toLowerCase();
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleSelectSubcategory(sub.slug)}
                className={`whitespace-nowrap shrink-0 text-xs pb-1 transition-colors cursor-pointer ${
                  active
                    ? 'font-semibold text-neutral-950 border-b border-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      )}

      {filtersOpen && (
        <div className="py-6 border-b border-neutral-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-neutral-50 px-5">
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Collection</label>
            <select
              value={selectedFlag}
              onChange={(e) => setSelectedFlag(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">All Edits</option>
              <option value="new">New Arrivals</option>
              <option value="bestseller">Best Sellers</option>
              <option value="luxury">Luxury / Exclusive</option>
              <option value="trending">Trending Now</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Brand</label>
            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Colorway</label>
            <select
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">All Colors</option>
              {colors.map((c) => (
                <option key={c} value={c.toLowerCase()}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Size / Dial</label>
            <select
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">All Sizes</option>
              {sizes.map((s) => (
                <option key={s} value={s.toLowerCase()}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Material</label>
            <select
              value={selectedMaterial}
              onChange={(e) => setSelectedMaterial(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">All Materials</option>
              {materials.map((m) => (
                <option key={m} value={m.toLowerCase()}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Min Rating</label>
            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">Any Rating</option>
              <option value="4.9">4.9★ & up</option>
              <option value="4.8">4.8★ & up</option>
              <option value="4.5">4.5★ & up</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1.5">Discount</label>
            <select
              value={minDiscount}
              onChange={(e) => setMinDiscount(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              <option value="">Any Discount</option>
              <option value="10">10% off or more</option>
              <option value="15">15% off or more</option>
              <option value="20">20% off or more</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-neutral-500 mb-1.5">Min ₹</label>
              <input
                type="number"
                min={0}
                placeholder="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="w-full px-2.5 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1.5">Max ₹</label>
              <input
                type="number"
                min={0}
                placeholder="Any"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-full px-2.5 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950 tabular-nums"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-950 underline underline-offset-4 py-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="space-y-3 animate-pulse">
              <div className="aspect-[3/4] bg-neutral-100" />
              <div className="h-3 w-24 bg-neutral-100" />
              <div className="h-4 w-48 bg-neutral-100" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <p className="font-display text-3xl text-neutral-900">No matching garments</p>
          <p className="text-sm text-neutral-500">Try clearing one or more filters to view the full collection.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {total > 12 && (
        <div className="mt-14 pt-8 border-t border-neutral-200 flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-4 py-2 border border-neutral-300 text-xs disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-xs text-neutral-600 tabular-nums">
            Page {page} of {Math.ceil(total / 12)}
          </span>
          <button
            type="button"
            disabled={page >= Math.ceil(total / 12)}
            onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 border border-neutral-300 text-xs disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [mode, setMode] = useState<'keyword' | 'smart'>('smart');
  const [results, setResults] = useState<Product[]>([]);
  const [summary, setSummary] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runSearch = async (term: string, activeMode: 'keyword' | 'smart') => {
    if (!term.trim()) return;
    setLoading(true);
    setError('');
    try {
      if (activeMode === 'smart') {
        const res = await fetch('/api/ai/smart-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: term }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Search failed.');
        setResults(data.products ?? []);
        setSummary(data.summary ?? '');
      } else {
        const res = await fetch(`/api/products?q=${encodeURIComponent(term)}&limit=24`);
        const data = await res.json();
        setResults(data.products ?? []);
        setSummary(`Showing ${data.total ?? 0} keyword matches for "${term}".`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to complete search.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQ) {
      runSearch(initialQ, mode);
    }
  }, [initialQ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchParams({ q: query.trim() });
    runSearch(query.trim(), mode);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 md:py-20">
      <div className="max-w-2xl mx-auto text-center">
        <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Smart Discovery</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">Search the Atelier</h1>
        <p className="mt-3 text-sm text-neutral-600">
          Search by garment name, color, fabric, brand, or natural language such as “black boots for office under ₹12,000”.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 flex border-b-2 border-neutral-950 pb-2 gap-3 items-center">
          <Search className="h-5 w-5 text-neutral-400 shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe what you are looking for..."
            className="flex-1 bg-transparent text-base outline-none placeholder:text-neutral-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        <div className="mt-4 inline-flex items-center gap-1 bg-neutral-100 p-1">
          <button
            type="button"
            onClick={() => setMode('smart')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer ${
              mode === 'smart' ? 'bg-neutral-950 text-white' : 'text-neutral-600'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Natural Language
          </button>
          <button
            type="button"
            onClick={() => setMode('keyword')}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              mode === 'keyword' ? 'bg-neutral-950 text-white' : 'text-neutral-600'
            }`}
          >
            Exact Keyword
          </button>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-neutral-500">
          {['Ivory silk dress', 'Men wool blazer under 16000', 'Minimal black leather boots', 'Kids organic cotton'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                setSearchParams({ q: sample });
                runSearch(sample, mode);
              }}
              className="underline underline-offset-4 hover:text-neutral-950 px-2 py-1 cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-8 max-w-2xl mx-auto p-4 border border-neutral-900 bg-neutral-50 text-sm text-neutral-900">
          {error}
        </div>
      )}

      {summary && !loading && (
        <div className="mt-12 pb-5 border-b border-neutral-200 flex items-center justify-between">
          <p className="text-sm text-neutral-700">{summary}</p>
          <span className="text-xs text-neutral-500 tabular-nums">{results.length} results</span>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
        {results.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
