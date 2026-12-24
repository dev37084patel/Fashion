import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Heart, ShoppingBag } from 'lucide-react';
import type { Product } from '../types/store.ts';
import { discountPercent } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';

export function ProductVisual({
  src,
  alt,
  focalPosition = 'center',
  imageFilter = 'none',
  className = '',
  fallbackTitle,
}: {
  src?: string | null;
  alt: string;
  focalPosition?: string | null;
  imageFilter?: string | null;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-neutral-100 text-neutral-400 p-6 text-center ${className}`}
      >
        <div>
          <p className="font-display text-2xl text-neutral-800 tracking-wide">KALA</p>
          {fallbackTitle && <p className="mt-2 text-xs text-neutral-500">{fallbackTitle}</p>}
        </div>
      </div>
    );
  }

  const isContain = focalPosition === 'contain';

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full ${isContain ? 'object-contain bg-white p-4' : 'object-cover'} transition-transform duration-500 ease-out ${className}`}
      style={{
        objectPosition: isContain ? 'center' : focalPosition || 'center',
        filter: imageFilter && imageFilter !== 'none' ? imageFilter : undefined,
      }}
    />
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { wishlistIds, toggleWishlist, addToCart, formatPrice } = useStore();
  const [activeIdx, setActiveIdx] = useState(0);
  const saved = wishlistIds.includes(product.id);
  const effectivePrice = product.discountPriceInr ?? product.priceInr;
  const off = discountPercent(product.priceInr, product.discountPriceInr);
  const images =
    product.images && product.images.length > 0
      ? product.images
      : product.primaryImage
        ? [product.primaryImage]
        : [];
  const safeIdx = images.length > 0 ? activeIdx % images.length : 0;
  const img = images[safeIdx] ?? product.primaryImage;
  const hasMultipleAngles = images.length > 1;

  const stepImage = (e: React.MouseEvent, delta: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasMultipleAngles) return;
    setActiveIdx((prev) => (prev + delta + images.length) % images.length);
  };

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-100">
        <Link to={`/products/${product.slug}`} className="block w-full h-full">
          <ProductVisual
            key={img?.url ?? product.id}
            src={img?.url}
            alt={img?.altText ?? product.name}
            focalPosition={img?.focalPosition}
            imageFilter={img?.imageFilter}
            fallbackTitle={product.name}
            className="group-hover:scale-[1.03]"
          />
        </Link>

        {/* Quiet text tag - max 1 subtle note */}
        {(product.isExclusive || product.isNewArrival) && (
          <span className="absolute top-3 left-3 bg-white/90 text-neutral-900 px-2.5 py-1 text-[11px] font-medium tracking-wide">
            {product.isExclusive ? 'Exclusive' : 'New'}
          </span>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product)}
          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-3 right-3 h-9 w-9 flex items-center justify-center bg-white/90 text-neutral-900 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
        >
          <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} strokeWidth={1.6} />
        </button>

        {hasMultipleAngles && (
          <>
            <button
              type="button"
              onClick={(e) => stepImage(e, -1)}
              aria-label="Previous angle"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center bg-white/90 text-neutral-900 hover:bg-neutral-950 hover:text-white transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              onClick={(e) => stepImage(e, 1)}
              aria-label="Next angle"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center bg-white/90 text-neutral-900 hover:bg-neutral-950 hover:text-white transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() =>
            addToCart(
              product,
              product.availableSizes[0] ?? 'M',
              product.availableColors[0] ?? 'Obsidian',
              1,
            )
          }
          className={`absolute inset-x-3 ${hasMultipleAngles ? 'bottom-5' : 'bottom-3'} py-2.5 px-4 bg-neutral-950 text-white text-xs font-medium tracking-wide opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2 hover:bg-neutral-800 cursor-pointer`}
        >
          <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.6} />
          Quick Add
        </button>

        {hasMultipleAngles && (
          <div
            className="absolute inset-x-3 bottom-2 flex gap-1"
            role="tablist"
            aria-label="Product angle views"
          >
            {images.map((angle, idx) => (
              <button
                key={angle.id ?? `${product.id}-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === safeIdx}
                aria-label={`View angle ${idx + 1} of ${images.length}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveIdx(idx);
                }}
                className={`h-[2px] flex-1 transition-colors cursor-pointer ${
                  idx === safeIdx ? 'bg-neutral-950' : 'bg-white/65 hover:bg-white'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="pt-3.5 flex flex-col gap-1 flex-1">
        <p className="text-[11px] text-neutral-500 tracking-wide">
          {product.brand}
          <span className="mx-1.5" aria-hidden="true">·</span>
          {product.subcategory}
          {hasMultipleAngles && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="text-neutral-700">{images.length} angles</span>
            </>
          )}
        </p>
        <Link
          to={`/products/${product.slug}`}
          className="text-[15px] font-medium text-neutral-950 leading-snug hover:underline underline-offset-4"
        >
          {product.name}
        </Link>
        <div className="mt-auto pt-1 flex items-baseline gap-2.5 tabular-nums text-[14px]">
          <span className="font-semibold text-neutral-950">{formatPrice(effectivePrice)}</span>
          {off > 0 && (
            <>
              <span className="text-neutral-400 line-through text-xs">{formatPrice(product.priceInr)}</span>
              <span className="text-neutral-700 text-xs">{off}% off</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
