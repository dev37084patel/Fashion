import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Upload } from 'lucide-react';
import type { Product } from '../types/store.ts';
import { ProductCard, ProductVisual } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';

const OCCASIONS = ['Wedding', 'Party', 'College', 'Office', 'Casual', 'Travel'] as const;
const COLORS = ['Obsidian', 'Ivory', 'Charcoal', 'Stone', 'Slate', 'Ash'];

interface StylistResult {
  outfitTitle: string;
  stylingNote: string;
  colorPalette: string[];
  stylingTips: string[];
  products: Product[];
  totalOutfitInr: number;
}

interface OutfitBundle {
  title: string;
  mood: string;
  products: Product[];
  totalInr: number;
}

export function AiStylistPage() {
  const { addToCart, formatPrice } = useStore();
  const [mode, setMode] = useState<'stylist' | 'outfit'>('stylist');
  const [occasion, setOccasion] = useState<(typeof OCCASIONS)[number]>('Office');
  const [gender, setGender] = useState<'all' | 'men' | 'women' | 'kids'>('all');
  const [budgetInr, setBudgetInr] = useState(25000);
  const [preferredColors, setPreferredColors] = useState<string[]>(['Obsidian', 'Ivory']);
  const [preferences, setPreferences] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [stylistResult, setStylistResult] = useState<StylistResult | null>(null);
  const [outfits, setOutfits] = useState<OutfitBundle[]>([]);

  const toggleColor = (c: string) => {
    setPreferredColors((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const handleStylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/ai/stylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasion, budgetInr, preferredColors, preferences, gender }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not generate styling advice.');
      setStylistResult(data as StylistResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Stylist failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOutfitGenerator = async (occ: (typeof OCCASIONS)[number]) => {
    setOccasion(occ);
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/ai/outfit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasion: occ, gender }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not generate outfits.');
      setOutfits(data.outfits ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Outfit generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Gemini Fashion Intelligence</p>
          <h1 className="font-display text-4xl md:text-5xl font-normal">AI Personal Stylist</h1>
          <p className="mt-2.5 text-sm text-neutral-600 max-w-xl">
            Every recommendation is matched directly to live pieces in KALA&apos;s PostgreSQL catalog and priced in INR.
          </p>
        </div>
        <div className="inline-flex bg-neutral-100 p-1">
          <button
            type="button"
            onClick={() => setMode('stylist')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer ${
              mode === 'stylist' ? 'bg-neutral-950 text-white' : 'text-neutral-600'
            }`}
          >
            Personal Stylist
          </button>
          <button
            type="button"
            onClick={() => setMode('outfit')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer ${
              mode === 'outfit' ? 'bg-neutral-950 text-white' : 'text-neutral-600'
            }`}
          >
            Outfit Generator
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 p-4 border border-neutral-900 bg-neutral-50 text-sm text-neutral-950">
          {error}
        </div>
      )}

      {mode === 'stylist' ? (
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <form onSubmit={handleStylist} className="lg:col-span-4 space-y-6 p-6 bg-neutral-50 border border-neutral-200">
            <div>
              <label className="block text-xs font-medium text-neutral-800 mb-2">Occasion</label>
              <div className="grid grid-cols-3 gap-2">
                {OCCASIONS.map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setOccasion(o)}
                    className={`py-2 text-xs border cursor-pointer ${
                      occasion === o ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300 text-neutral-700'
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-800 mb-2">Department Preference</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'all' | 'men' | 'women' | 'kids')}
                className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm"
              >
                <option value="all">All Collections</option>
                <option value="men">Menswear</option>
                <option value="women">Womenswear</option>
                <option value="kids">Kidswear</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-800 mb-2">
                Maximum Budget: <span className="tabular-nums font-semibold">{formatPrice(budgetInr)}</span>
              </label>
              <input
                type="range"
                min={5000}
                max={60000}
                step={1000}
                value={budgetInr}
                onChange={(e) => setBudgetInr(Number(e.target.value))}
                className="w-full accent-neutral-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-800 mb-2">Preferred Colors</label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleColor(c)}
                    className={`px-3 py-1.5 text-xs border cursor-pointer ${
                      preferredColors.includes(c)
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white border-neutral-300 text-neutral-700'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-800 mb-2">Style Notes</label>
              <textarea
                rows={3}
                value={preferences}
                onChange={(e) => setPreferences(e.target.value)}
                placeholder="Example: Minimalist indoor evening reception, breathable fabrics, structured shoulders..."
                className="w-full px-3 py-2 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide flex items-center justify-center gap-2 hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? 'Curating Look...' : 'Curate My Outfit'}
            </button>
          </form>

          <div className="lg:col-span-8">
            {!stylistResult && !loading && (
              <div className="py-24 px-8 border border-dashed border-neutral-300 text-center space-y-3">
                <p className="font-display text-3xl text-neutral-900">Your Personal Edit Awaits</p>
                <p className="text-sm text-neutral-500 max-w-md mx-auto">
                  Select your occasion, budget, and color story on the left to receive a curated head-to-toe outfit built from real store inventory.
                </p>
              </div>
            )}

            {loading && (
              <div className="py-24 text-center text-sm text-neutral-500">
                Consulting KALA Stylist across live inventory...
              </div>
            )}

            {stylistResult && !loading && (
              <div className="space-y-8">
                <div className="pb-6 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-neutral-500">
                      Palette: {stylistResult.colorPalette.join(' · ')}
                    </p>
                    <h2 className="mt-1 font-display text-3xl font-normal">{stylistResult.outfitTitle}</h2>
                    <p className="mt-2 text-sm text-neutral-700 max-w-2xl leading-relaxed">
                      {stylistResult.stylingNote}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-xs text-neutral-500">Complete Look</p>
                    <p className="text-xl font-semibold tabular-nums">{formatPrice(stylistResult.totalOutfitInr)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        stylistResult.products.forEach((p) => {
                          addToCart(p, p.availableSizes[0] ?? 'M', p.availableColors[0] ?? 'Obsidian', 1);
                        });
                      }}
                      className="mt-2 px-4 py-2 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
                    >
                      Add Entire Look
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {stylistResult.products.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>

                {stylistResult.stylingTips.length > 0 && (
                  <div className="p-6 bg-neutral-50 border border-neutral-200">
                    <p className="text-xs font-semibold uppercase tracking-wide text-neutral-900 mb-3">
                      Stylist Notes
                    </p>
                    <ul className="space-y-2 text-sm text-neutral-700 list-disc list-inside">
                      {stylistResult.stylingTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-10 space-y-10">
          <div className="flex flex-wrap items-center gap-3">
            {OCCASIONS.map((occ) => (
              <button
                key={occ}
                type="button"
                onClick={() => handleOutfitGenerator(occ)}
                disabled={loading}
                className={`px-5 py-2.5 text-xs font-medium border transition-colors cursor-pointer ${
                  occasion === occ
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'border-neutral-300 text-neutral-800 hover:border-neutral-950'
                }`}
              >
                {occ}
              </button>
            ))}
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'all' | 'men' | 'women' | 'kids')}
              className="ml-auto px-3.5 py-2 border border-neutral-300 bg-white text-xs"
            >
              <option value="all">All Departments</option>
              <option value="men">Men</option>
              <option value="women">Women</option>
              <option value="kids">Kids</option>
            </select>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-neutral-500">
              Generating complete {occasion.toLowerCase()} outfits...
            </div>
          ) : outfits.length === 0 ? (
            <div className="py-20 border border-dashed border-neutral-300 text-center text-sm text-neutral-500">
              Select an occasion above to generate two curated outfits from live catalog pieces.
            </div>
          ) : (
            <div className="space-y-14">
              {outfits.map((bundle, idx) => (
                <div key={idx} className="space-y-6 pb-10 border-b border-neutral-200 last:border-b-0">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <p className="text-xs text-neutral-500">Look {idx + 1} · {occasion}</p>
                      <h2 className="font-display text-3xl font-normal">{bundle.title}</h2>
                      <p className="text-sm text-neutral-600 mt-1">{bundle.mood}</p>
                    </div>
                    <p className="text-lg font-semibold tabular-nums">Total: {formatPrice(bundle.totalInr)}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {bundle.products.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function VirtualTryOnPage() {
  const { formatPrice } = useStore();
  const [searchParams] = useSearchParams();
  const initialProductId = Number(searchParams.get('product') ?? 0);

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<number>(initialProductId);
  const [uploadPreview, setUploadPreview] = useState<string>('');
  const [uploadMime, setUploadMime] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [notes, setNotes] = useState('');
  const [resultUrl, setResultUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/products?limit=24')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.products ?? []) as Product[];
        setProducts(list);
        if (!initialProductId && list[0]) {
          setSelectedProductId(list[0].id);
        }
      });
  }, [initialProductId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Upload a JPG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setError('Please choose an image smaller than 4.5 MB.');
      return;
    }
    setError('');
    setResultUrl('');
    setUploadMime(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
    const reader = new FileReader();
    reader.onload = () => setUploadPreview(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleTryOn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadPreview || !selectedProductId) {
      setError('Upload your photo and select a garment to begin.');
      return;
    }
    setLoading(true);
    setError('');
    setResultUrl('');
    try {
      const res = await authFetch('/api/ai/try-on', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userImageBase64: uploadPreview,
          userImageMimeType: uploadMime,
          productId: selectedProductId,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Virtual try-on request failed.');
      setResultUrl(data.previewUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate virtual try-on preview.');
    } finally {
      setLoading(false);
    }
  };

  const activeProduct = products.find((p) => p.id === selectedProductId);

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
      <div className="pb-8 border-b border-neutral-200">
        <p className="text-xs text-neutral-500 tracking-[0.16em] uppercase mb-2">Multimodal Fitting Architecture</p>
        <h1 className="font-display text-4xl md:text-5xl font-normal">AI Virtual Try-On Studio</h1>
        <p className="mt-2.5 text-sm text-neutral-600 max-w-2xl">
          Upload a clear front-facing photo and select any garment from our catalog. Requests run through our server-side Gemini image-editing endpoint (`gemini-3.1-flash-lite-image`) with no static mockups.
        </p>
      </div>

      {error && (
        <div className="mt-6 p-4 border border-neutral-900 bg-neutral-50 text-sm text-neutral-950">
          {error}
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <form onSubmit={handleTryOn} className="lg:col-span-5 space-y-6">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-900 mb-2">
              1. Upload Your Photograph
            </label>
            <label className="flex flex-col items-center justify-center border border-dashed border-neutral-400 bg-neutral-50 aspect-[4/3] cursor-pointer hover:border-neutral-950 transition-colors overflow-hidden">
              {uploadPreview ? (
                <img src={uploadPreview} alt="Uploaded portrait preview" className="w-full h-full object-contain" />
              ) : (
                <div className="text-center p-6 space-y-2 text-neutral-500">
                  <Upload className="h-6 w-6 mx-auto" strokeWidth={1.5} />
                  <p className="text-xs font-medium text-neutral-800">Click to select JPG, PNG, or WebP</p>
                  <p className="text-[11px]">Max 4.5 MB · Even lighting works best</p>
                </div>
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleFileChange} />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-900 mb-2">
              2. Select Garment
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 border border-neutral-300 bg-white text-sm outline-none focus:border-neutral-950"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatPrice(p.discountPriceInr ?? p.priceInr)}
                </option>
              ))}
            </select>
            {activeProduct && (
              <div className="mt-3 flex items-center gap-4 p-3 bg-neutral-50 border border-neutral-200">
                <div className="w-16 aspect-[3/4] overflow-hidden shrink-0">
                  <ProductVisual
                    src={activeProduct.primaryImage?.url}
                    alt={activeProduct.name}
                    focalPosition={activeProduct.primaryImage?.focalPosition}
                  />
                </div>
                <div className="text-xs">
                  <p className="font-medium text-neutral-950">{activeProduct.name}</p>
                  <p className="text-neutral-500 mt-0.5">{activeProduct.brand}</p>
                  <p className="mt-1 tabular-nums">{formatPrice(activeProduct.discountPriceInr ?? activeProduct.priceInr)}</p>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-900 mb-2">
              3. Optional Fit Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Tailored shoulder, worn open over ivory tee"
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !uploadPreview}
            className="w-full py-3.5 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
          >
            {loading ? 'Generating Virtual Try-On...' : 'Generate Live Try-On Preview'}
          </button>
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Requires a billing-enabled Gemini API key with image-generation access configured in Settings &gt; Secrets. Images are processed transiently and never stored publicly.
          </p>
        </form>

        <div className="lg:col-span-7">
          <div className="border border-neutral-200 bg-neutral-50 aspect-[4/5] max-h-[680px] w-full flex items-center justify-center overflow-hidden">
            {loading ? (
              <p className="text-sm text-neutral-600">Rendering garment drape onto your photograph...</p>
            ) : resultUrl ? (
              <img src={resultUrl} alt="Virtual try-on generated result" className="w-full h-full object-contain" />
            ) : (
              <div className="text-center p-8 space-y-2 text-neutral-500">
                <Sparkles className="h-6 w-6 mx-auto" strokeWidth={1.5} />
                <p className="font-display text-2xl text-neutral-900">Live Fitting Output</p>
                <p className="text-xs max-w-sm mx-auto">
                  Your generated try-on preview will appear here once processed by the backend image-generation model.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
