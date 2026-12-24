import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Heart, Ruler, ShieldCheck, ShoppingBag, Star, Truck, X, ZoomIn } from 'lucide-react';
import type { Product, Review } from '../types/store.ts';
import { discountPercent, formatInr, recommendSizeFromMeasurements } from '../lib/format.ts';
import { ProductCard, ProductVisual } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, wishlistIds, toggleWishlist, showToast, profile, country, countryCode, formatPrice } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');

  // Smart Size Recommender state
  const [sizeOpen, setSizeOpen] = useState(false);
  const [heightCm, setHeightCm] = useState(profile?.measurements?.heightCm ?? 175);
  const [weightKg, setWeightKg] = useState(profile?.measurements?.weightKg ?? 70);
  const [chestCm, setChestCm] = useState(profile?.measurements?.chestCm ?? 96);
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>(profile?.measurements?.fitPreference ?? 'regular');
  const [recommended, setRecommended] = useState<{ size: string; rationale: string } | null>(null);

  // Review form state
  const [reviewAuthor, setReviewAuthor] = useState(profile?.fullName ?? '');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    fetch(`/api/products/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Not found'))))
      .then((data) => {
        if (!active) return;
        const prod = data.product as Product;
        setProduct(prod);
        setReviews(data.reviews ?? []);
        setRelated(data.related ?? []);
        setSelectedImageIdx(0);
        setSelectedSize(prod.availableSizes[0] ?? 'M');
        setSelectedColor(prod.availableColors[0] ?? 'Obsidian');
        setRecommended(null);
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen]);

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
        <div className="lg:col-span-7 aspect-[3/4] bg-neutral-100" />
        <div className="lg:col-span-5 space-y-5">
          <div className="h-4 w-32 bg-neutral-100" />
          <div className="h-10 w-3/4 bg-neutral-100" />
          <div className="h-6 w-28 bg-neutral-100" />
          <div className="h-24 w-full bg-neutral-100" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-28 text-center space-y-4">
        <h1 className="font-display text-4xl">Piece not found</h1>
        <p className="text-sm text-neutral-500">This item may have been archived from the seasonal edit.</p>
        <Link to="/shop" className="inline-block px-6 py-3 bg-neutral-950 text-white text-xs font-medium">
          Return to Collections
        </Link>
      </div>
    );
  }

  const saved = wishlistIds.includes(product.id);
  const effectivePrice = product.discountPriceInr ?? product.priceInr;
  const off = discountPercent(product.priceInr, product.discountPriceInr);
  const images = product.images.length > 0 ? product.images : [];
  const activeImg = images[selectedImageIdx] ?? product.primaryImage;

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    const matchIdx = images.findIndex(
      (im) => im.color && im.color.trim().toLowerCase() === color.trim().toLowerCase(),
    );
    if (matchIdx >= 0) {
      setSelectedImageIdx(matchIdx);
    }
  };

  const handleBuyNow = async () => {
    if (product.stockQuantity <= 0) return;
    await addToCart(product, selectedSize, selectedColor, 1);
    navigate('/checkout');
  };

  const handleSizeRecommend = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recommendSizeFromMeasurements({
      heightCm,
      weightKg,
      chestCm,
      fitPreference: fitPref,
      availableSizes: product.availableSizes,
    });
    setRecommended(res);
    setSelectedSize(res.size);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await authFetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          authorName: reviewAuthor || 'KALA Client',
          rating: reviewRating,
          title: reviewTitle,
          body: reviewBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not submit review.');
      setReviews((prev) => [data.review, ...prev]);
      setReviewTitle('');
      setReviewBody('');
      showToast('Review published. Thank you.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-8 md:py-14">
      {/* Breadcrumb */}
      <nav className="text-xs text-neutral-500 mb-6 flex items-center gap-2">
        <Link to="/" className="hover:text-neutral-950">Home</Link>
        <span>/</span>
        {product.category && (
          <>
            <Link to={`/${product.category.slug}`} className="hover:text-neutral-950">
              {product.category.name}
            </Link>
            <span>/</span>
            <Link
              to={`/${product.category.slug}?subcategory=${encodeURIComponent(product.subcategory.toLowerCase().replace(/\s+/g, '-'))}`}
              className="hover:text-neutral-950"
            >
              {product.subcategory}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-neutral-900 truncate">{product.name}</span>
      </nav>

      {/* Main Contiguous PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Left: Sticky Multi-Angle Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          <div className={`grid gap-3 ${images.length > 1 ? 'grid-cols-1 md:grid-cols-[88px_1fr]' : 'grid-cols-1'}`}>
            {images.length > 1 && (
              <div className="order-2 md:order-1 grid grid-cols-4 md:grid-cols-1 gap-2.5">
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIdx(i)}
                    aria-label={`View angle ${i + 1}: ${img.altText}`}
                    className={`aspect-[3/4] overflow-hidden border transition-all cursor-pointer ${
                      i === selectedImageIdx
                        ? 'border-neutral-950 ring-1 ring-neutral-950'
                        : 'border-neutral-200 opacity-65 hover:opacity-100 hover:border-neutral-400'
                    }`}
                  >
                    <ProductVisual
                      src={img.url}
                      alt={img.altText}
                      focalPosition={img.focalPosition}
                      imageFilter={img.imageFilter}
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="order-1 md:order-2 space-y-2.5">
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-100 group">
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom product image"
                  className="block w-full h-full cursor-zoom-in"
                >
                  <ProductVisual
                    key={activeImg?.url ?? product.id}
                    src={activeImg?.url}
                    alt={activeImg?.altText ?? product.name}
                    focalPosition={activeImg?.focalPosition}
                    imageFilter={activeImg?.imageFilter}
                    fallbackTitle={product.name}
                    className="group-hover:scale-[1.03]"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Open full-screen zoom"
                  className="absolute top-3 right-3 h-9 w-9 flex items-center justify-center bg-white/90 text-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" strokeWidth={1.6} />
                </button>

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedImageIdx((prev) => (prev - 1 + images.length) % images.length)}
                      aria-label="Previous angle"
                      className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 flex items-center justify-center bg-white/90 text-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedImageIdx((prev) => (prev + 1) % images.length)}
                      aria-label="Next angle"
                      className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 flex items-center justify-center bg-white/90 text-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span className="truncate">{activeImg?.altText}</span>
                  <span className="tabular-nums shrink-0 ml-4 text-neutral-800">
                    {selectedImageIdx + 1} / {images.length}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div>
            <p className="text-xs text-neutral-500 tracking-[0.14em] uppercase">
              {product.brand} · {product.sku}
            </p>
            <h1 className="mt-2 font-display text-3xl md:text-4xl font-normal text-neutral-950 leading-tight">
              {product.name}
            </h1>
            <div className="mt-3 flex items-center gap-4 text-xs text-neutral-600 tabular-nums">
              <span className="inline-flex items-center gap-1 text-neutral-950 font-medium">
                <Star className="h-3.5 w-3.5 fill-neutral-950" />
                {product.rating.toFixed(1)}
              </span>
              <span>{reviews.length} reviews</span>
              <span>·</span>
              <span className={product.stockQuantity > 0 ? 'text-neutral-700' : 'text-red-700'}>
                {product.stockQuantity > 10
                  ? 'In Stock'
                  : product.stockQuantity > 0
                    ? `Only ${product.stockQuantity} left`
                    : 'Out of Stock'}
              </span>
            </div>
          </div>

          <div className="pb-5 border-b border-neutral-200 space-y-1">
            <div className="flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-neutral-950">{formatPrice(effectivePrice)}</span>
              {off > 0 && (
                <>
                  <span className="text-sm text-neutral-400 line-through">{formatPrice(product.priceInr)}</span>
                  <span className="text-xs font-medium text-neutral-800">{off}% off · inclusive of taxes</span>
                </>
              )}
            </div>
            {countryCode !== 'IN' && (
              <p className="text-[11px] text-neutral-500 tabular-nums">
                Estimated {country.currency} price · Settled at {formatInr(effectivePrice)} INR
              </p>
            )}
          </div>

          <p className="text-sm text-neutral-700 leading-relaxed">{product.description}</p>

          {/* Color selection */}
          <div>
            <p className="text-xs font-medium text-neutral-900 mb-2.5">
              Color: <span className="text-neutral-500 font-normal">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.availableColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => handleSelectColor(color)}
                  className={`px-3.5 py-2 text-xs border transition-colors cursor-pointer ${
                    selectedColor === color
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-300 text-neutral-800 hover:border-neutral-950'
                  }`}
                >
                  {color}
                </button>
              ))}
            </div>
          </div>

          {/* Size selection + Smart Size Recommender */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-medium text-neutral-900">
                Size: <span className="text-neutral-500 font-normal">{selectedSize}</span>
              </p>
              <button
                type="button"
                onClick={() => setSizeOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-700 underline underline-offset-4 hover:text-neutral-950 cursor-pointer"
              >
                <Ruler className="h-3.5 w-3.5" />
                Smart Size Recommender
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.availableSizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`min-w-[52px] px-3 py-2.5 text-xs font-medium border transition-colors cursor-pointer ${
                    selectedSize === size
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-300 text-neutral-800 hover:border-neutral-950'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>

            {sizeOpen && (
              <form onSubmit={handleSizeRecommend} className="mt-4 p-4 bg-neutral-50 border border-neutral-200 space-y-3">
                <p className="text-xs font-medium text-neutral-900">Enter your measurements for a tailored fit suggestion</p>
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <label className="text-neutral-500 block mb-1">Height (cm)</label>
                    <input
                      type="number"
                      min={120}
                      max={220}
                      value={heightCm}
                      onChange={(e) => setHeightCm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-neutral-300 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-neutral-500 block mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      min={25}
                      max={180}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-neutral-300 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-neutral-500 block mb-1">Chest (cm)</label>
                    <input
                      type="number"
                      min={60}
                      max={150}
                      value={chestCm}
                      onChange={(e) => setChestCm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-neutral-300 bg-white tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <select
                    value={fitPref}
                    onChange={(e) => setFitPref(e.target.value as 'slim' | 'regular' | 'relaxed')}
                    className="px-2.5 py-1.5 border border-neutral-300 bg-white text-xs"
                  >
                    <option value="slim">Slim fit</option>
                    <option value="regular">Regular fit</option>
                    <option value="relaxed">Relaxed fit</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
                  >
                    Recommend Size
                  </button>
                </div>
                {recommended && (
                  <p className="text-xs text-neutral-900 pt-2 border-t border-neutral-200">
                    Recommended: <strong>{recommended.size}</strong> — {recommended.rationale}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Primary Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex gap-3">
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={() => addToCart(product, selectedSize, selectedColor, 1)}
                className="flex-1 py-3.5 px-6 bg-neutral-950 text-white text-xs font-semibold tracking-wide hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={1.6} />
                {product.stockQuantity > 0 ? 'Add to Bag' : 'Sold Out'}
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(product)}
                aria-label="Toggle Wishlist"
                className="px-4 py-3.5 border border-neutral-300 text-neutral-900 hover:border-neutral-950 transition-colors cursor-pointer"
              >
                <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} strokeWidth={1.6} />
              </button>
            </div>
            <button
              type="button"
              disabled={product.stockQuantity <= 0}
              onClick={handleBuyNow}
              className="w-full py-3 border border-neutral-950 bg-white text-neutral-950 text-xs font-semibold tracking-wide hover:bg-neutral-950 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              Buy Now — Express Checkout
            </button>
          </div>

          <Link
            to={`/virtual-try-on?product=${product.id}`}
            className="block w-full py-3 text-center border border-neutral-300 text-neutral-800 text-xs font-medium tracking-wide hover:border-neutral-950 hover:text-neutral-950 transition-colors"
          >
            Preview in Virtual Try-On Studio
          </Link>

          {/* Service Commitments */}
          <div className="pt-4 border-t border-neutral-200 space-y-2.5 text-xs text-neutral-600">
            <p className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 text-neutral-900 shrink-0" strokeWidth={1.5} />
              Complimentary express shipping on orders above ₹4,999
            </p>
            <p className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-neutral-900 shrink-0" strokeWidth={1.5} />
              UPI, Bank Transfer, Stripe, Razorpay & COD · 14-day easy returns
            </p>
          </div>

          {/* Specifications */}
          {product.specifications && Object.keys(product.specifications).length > 0 && (
            <div className="pt-6 border-t border-neutral-200">
              <h2 className="text-xs font-semibold text-neutral-900 tracking-wide uppercase mb-3">
                Composition & Specifications
              </h2>
              <dl className="divide-y divide-neutral-100 text-sm">
                {Object.entries(product.specifications).map(([k, v]) => (
                  <div key={k} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">{k}</dt>
                    <dd className="text-neutral-950 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-24 pt-12 border-t border-neutral-200 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5">
          <h2 className="font-display text-3xl font-normal">Client Reviews</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Average rating {product.rating.toFixed(1)} across {reviews.length} reviews.
          </p>

          <form onSubmit={handleReviewSubmit} className="mt-8 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-900">Write a Review</p>
            <input
              type="text"
              required
              value={reviewAuthor}
              onChange={(e) => setReviewAuthor(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white outline-none focus:border-neutral-950"
            >
              <option value={5}>5 Stars — Exceptional</option>
              <option value={4}>4 Stars — Very Good</option>
              <option value={3}>3 Stars — Good</option>
              <option value={2}>2 Stars — Fair</option>
              <option value={1}>1 Star — Needs Improvement</option>
            </select>
            <input
              type="text"
              required
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline"
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
            <textarea
              required
              rows={3}
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Share notes on fabric, drape, and sizing..."
              className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm outline-none focus:border-neutral-950"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {submittingReview ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 divide-y divide-neutral-200">
          {reviews.map((r) => (
            <article key={r.id} className="py-6 first:pt-0">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span className="font-medium text-neutral-900">
                  {r.authorName}
                  {r.verifiedPurchase && <span className="ml-2 font-normal text-neutral-500">· Verified Buyer</span>}
                </span>
                <span className="tabular-nums">{r.rating}.0 / 5</span>
              </div>
              <h3 className="mt-2 text-base font-medium font-sans text-neutral-950">{r.title}</h3>
              <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed">{r.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Related Pieces */}
      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-neutral-200">
          <h2 className="font-display text-3xl font-normal mb-8">Complementary Pieces</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Full-Screen Zoom Lightbox */}
      {zoomOpen && activeImg && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/95 flex items-center justify-center p-4 md:p-10"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed product image"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom"
            className="absolute top-5 right-5 h-10 w-10 flex items-center justify-center bg-white/10 text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedImageIdx((prev) => (prev - 1 + images.length) % images.length);
                }}
                aria-label="Previous angle"
                className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center bg-white/10 text-white hover:bg-white/25 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedImageIdx((prev) => (prev + 1) % images.length);
                }}
                aria-label="Next angle"
                className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center bg-white/10 text-white hover:bg-white/25 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div className="max-w-3xl max-h-[85vh] w-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={activeImg.url}
              alt={activeImg.altText}
              className="max-h-[78vh] w-auto object-contain bg-neutral-900"
              style={{
                filter: activeImg.imageFilter && activeImg.imageFilter !== 'none' ? activeImg.imageFilter : undefined,
              }}
            />
            <p className="text-xs text-neutral-300 text-center">
              {activeImg.altText}
              {images.length > 1 && <span className="ml-3 tabular-nums text-neutral-400">{selectedImageIdx + 1} / {images.length}</span>}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
