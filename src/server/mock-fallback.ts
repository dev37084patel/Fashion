import { Router } from 'express';
import {
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_SUBCATEGORIES,
} from '../db/catalog-data.ts';
import type { Category, Product, ProductImage, Review } from '../types/store.ts';

export const mockFallbackRouter = Router();

interface MemoryReview extends Review {
  userId?: number | null;
}

const categories: Category[] = SEED_CATEGORIES.map((c, idx) => ({
  id: idx + 1,
  slug: c.slug,
  name: c.name,
  description: c.description,
  heroImageUrl: c.heroImageUrl,
  sortOrder: c.sortOrder,
  productCount: 0,
  subcategories: [],
}));

const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
const categoryById = new Map(categories.map((c) => [c.id, c]));

const subcategories = SEED_SUBCATEGORIES.map((s, idx) => {
  const cat = categoryBySlug.get(s.categorySlug);
  return {
    id: idx + 1,
    categoryId: cat?.id ?? 1,
    slug: s.slug,
    name: s.name,
    description: s.description,
    sortOrder: s.sortOrder,
  };
});

const products: Array<Product & { createdAt: string }> = SEED_PRODUCTS.map((item, idx) => {
  const id = idx + 1;
  const cat = categoryBySlug.get(item.categorySlug) ?? categories[0];
  const images: ProductImage[] = item.images.map((img, i) => ({
    id: id * 100 + i + 1,
    productId: id,
    url: img.url,
    altText: img.altText,
    color: img.color ?? '',
    focalPosition: img.focalPosition ?? 'center',
    imageFilter: img.imageFilter ?? 'none',
    sortOrder: i,
  }));

  return {
    id,
    sku: item.sku,
    slug: item.slug,
    name: item.name,
    brand: item.brand,
    categoryId: cat.id,
    category: { id: cat.id, slug: cat.slug, name: cat.name },
    subcategory: item.subcategory,
    description: item.description,
    priceInr: item.priceInr,
    discountPriceInr: item.discountPriceInr,
    stockQuantity: item.stockQuantity,
    rating: Number(item.rating),
    reviewCount: item.reviewCount,
    availableSizes: item.availableSizes,
    availableColors: item.availableColors,
    specifications: item.specifications,
    occasions: item.occasions,
    isFeatured: Boolean(item.isFeatured),
    isNewArrival: Boolean(item.isNewArrival),
    isBestseller: Boolean(item.isBestseller),
    isTrending: Boolean(item.isTrending),
    isExclusive: Boolean(item.isExclusive),
    images,
    primaryImage: images[0] ?? null,
    createdAt: new Date(Date.now() - idx * 86_400_000).toISOString(),
  };
});

const coupons = SEED_COUPONS.map((c, idx) => ({
  id: idx + 1,
  ...c,
  createdAt: new Date().toISOString(),
}));

const banners = SEED_BANNERS.map((b, idx) => ({
  id: idx + 1,
  ...b,
}));

const reviewsByProduct = new Map<number, MemoryReview[]>();
let nextReviewId = 10000;
for (const p of products) {
  reviewsByProduct.set(p.id, [
    {
      id: nextReviewId++,
      productId: p.id,
      authorName: 'Ananya Mehta',
      rating: 5,
      title: 'Impeccable drape and finish',
      body: 'The silhouette reads far more elevated in person than in photographs. Fabric weight feels genuinely tailored and breathable.',
      verifiedPurchase: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: nextReviewId++,
      productId: p.id,
      authorName: 'Rohan Kulkarni',
      rating: 5,
      title: 'Clean proportions, true to size',
      body: 'Ordered my regular size based on the smart size chart and the shoulder fit is spot on.',
      verifiedPurchase: true,
      createdAt: new Date().toISOString(),
    },
  ]);
}

const newsletterEmails = new Set<string>();
const contactInbox: Array<{ id: number; name: string; email: string; subject: string; message: string }> = [];

function getEnrichedCategories() {
  return categories.map((c) => {
    const catProducts = products.filter((p) => p.categoryId === c.id);
    const catSubs = subcategories
      .filter((s) => s.categoryId === c.id)
      .map((s) => ({
        ...s,
        productCount: catProducts.filter(
          (p) => p.subcategory.trim().toLowerCase() === s.name.trim().toLowerCase(),
        ).length,
      }));
    return {
      ...c,
      productCount: catProducts.length,
      subcategories: catSubs,
    };
  });
}

// Auth status
mockFallbackRouter.get('/auth/status', (_req, res) => {
  res.json({
    googleEnabled: true,
    passwordEnabled: true,
    otpEmailDeliveryConfigured: false,
    otpProvider: 'none',
  });
});

// Payments config
mockFallbackRouter.get('/payments/config', (_req, res) => {
  const merchantUpiId = process.env.MERCHANT_UPI_ID?.trim() || '';
  const merchantName = process.env.MERCHANT_NAME?.trim() || 'KALA Fashion House';
  res.json({
    onlinePaymentEnabled: true,
    currency: 'INR',
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()?.startsWith('sk_')),
    razorpayConfigured: Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    ),
    razorpayKeyId: null,
    upiConfigured: Boolean(merchantUpiId),
    merchantUpiId: merchantUpiId || null,
    merchantName,
    methods: [
      {
        id: 'cod',
        label: 'Cash on Delivery (COD)',
        description: 'Confirm your order now and pay in cash or UPI upon doorstep delivery.',
        available: true,
        instant: true,
      },
      {
        id: 'upi_direct',
        label: 'Direct UPI / QR Transfer',
        description: 'Pay from any UPI app (GPay, PhonePe, Paytm) and submit your 12-digit UTR for verification.',
        available: true,
        instant: false,
      },
      {
        id: 'bank_transfer',
        label: 'Bank Transfer (NEFT / IMPS)',
        description: 'Transfer directly to our merchant account and share the transaction reference number.',
        available: true,
        instant: false,
      },
    ],
  });
});

// Catalog endpoints
mockFallbackRouter.get('/categories', (_req, res) => {
  res.json({ categories: getEnrichedCategories() });
});

mockFallbackRouter.get('/banners', (_req, res) => {
  res.json({ banners: banners.filter((b) => b.active) });
});

mockFallbackRouter.get('/coupons', (_req, res) => {
  res.json({ coupons: coupons.filter((c) => c.active) });
});

mockFallbackRouter.get('/products', (req, res) => {
  const categorySlug =
    typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
  const subcategoryParam =
    typeof req.query.subcategory === 'string' ? req.query.subcategory.trim().toLowerCase() : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
  const color = typeof req.query.color === 'string' ? req.query.color.trim().toLowerCase() : '';
  const size = typeof req.query.size === 'string' ? req.query.size.trim().toLowerCase() : '';
  const occasion =
    typeof req.query.occasion === 'string' ? req.query.occasion.trim().toLowerCase() : '';
  const material =
    typeof req.query.material === 'string' ? req.query.material.trim().toLowerCase() : '';
  const flag = typeof req.query.flag === 'string' ? req.query.flag.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : '';
  const minPrice = Number(req.query.minPrice ?? 0) || 0;
  const maxPrice = Number(req.query.maxPrice ?? 0) || 0;
  const minRating = Number(req.query.minRating ?? 0) || 0;
  const minDiscount = Number(req.query.minDiscount ?? 0) || 0;
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 24) || 24));

  let matchedCategory: Category | undefined;
  if (categorySlug && categorySlug !== 'all') {
    matchedCategory = categoryBySlug.get(categorySlug);
  }

  const availableSubs = matchedCategory
    ? subcategories.filter((s) => s.categoryId === matchedCategory!.id)
    : subcategories;

  let filtered = products.filter((p) => {
    if (matchedCategory && p.categoryId !== matchedCategory.id) return false;
    if (subcategoryParam && subcategoryParam !== 'all') {
      const normalized = subcategoryParam.replace(/-/g, ' ');
      const subLower = p.subcategory.trim().toLowerCase();
      if (subLower !== subcategoryParam && subLower !== normalized) return false;
    }
    if (search) {
      const hay = `${p.name} ${p.brand} ${p.subcategory} ${p.description} ${p.category?.name ?? ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (brand && p.brand !== brand) return false;
    if (flag === 'featured' && !p.isFeatured) return false;
    if (flag === 'new' && !p.isNewArrival) return false;
    if (flag === 'bestseller' && !p.isBestseller) return false;
    if (flag === 'trending' && !p.isTrending) return false;
    if ((flag === 'exclusive' || flag === 'luxury') && !p.isExclusive) return false;
    const effectivePrice = p.discountPriceInr ?? p.priceInr;
    if (minPrice > 0 && effectivePrice < minPrice) return false;
    if (maxPrice > 0 && effectivePrice > maxPrice) return false;
    if (color && !p.availableColors.some((c) => c.toLowerCase().includes(color))) return false;
    if (size && !p.availableSizes.some((s) => s.toLowerCase() === size)) return false;
    if (occasion && !(p.occasions ?? []).some((o) => o.toLowerCase().includes(occasion))) return false;
    if (material) {
      const specsText = Object.values(p.specifications ?? {}).join(' ').toLowerCase();
      if (!specsText.includes(material) && !p.description.toLowerCase().includes(material)) return false;
    }
    if (minRating > 0 && p.rating < minRating) return false;
    if (minDiscount > 0) {
      const pct =
        p.discountPriceInr && p.priceInr > p.discountPriceInr
          ? Math.round(((p.priceInr - p.discountPriceInr) / p.priceInr) * 100)
          : 0;
      if (pct < minDiscount) return false;
    }
    return true;
  });

  filtered = [...filtered].sort((a, b) => {
    const pa = a.discountPriceInr ?? a.priceInr;
    const pb = b.discountPriceInr ?? b.priceInr;
    if (sort === 'price_asc') return pa - pb;
    if (sort === 'price_desc') return pb - pa;
    if (sort === 'newest') return b.createdAt.localeCompare(a.createdAt);
    if (sort === 'rating') return b.rating - a.rating;
    if (sort === 'popular') return b.reviewCount - a.reviewCount;
    return Number(b.isFeatured) - Number(a.isFeatured) || a.id - b.id;
  });

  const total = filtered.length;
  const start = (page - 1) * limit;
  const slice = filtered.slice(start, start + limit);

  const brandSet = new Set(products.map((p) => p.brand));
  const colorSet = new Set<string>();
  const sizeSet = new Set<string>();
  const materialSet = new Set<string>();
  for (const p of products) {
    for (const c of p.availableColors) colorSet.add(c);
    for (const s of p.availableSizes) sizeSet.add(s);
    const specs = p.specifications ?? {};
    const mat = specs.Material || specs.Fabric || specs.Upper || specs.Strap || '';
    if (mat) materialSet.add(mat.split(',')[0].trim());
  }

  res.json({
    products: slice,
    total,
    page,
    limit,
    brands: Array.from(brandSet).sort(),
    colors: Array.from(colorSet).sort(),
    sizes: Array.from(sizeSet),
    materials: Array.from(materialSet).sort().slice(0, 24),
    subcategories: availableSubs,
  });
});

mockFallbackRouter.get('/products/:slugOrId', (req, res) => {
  const raw = req.params.slugOrId;
  const numericId = /^\d+$/.test(raw) ? Number(raw) : null;
  const product = products.find((p) => (numericId ? p.id === numericId : p.slug === raw));
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const productReviews = reviewsByProduct.get(product.id) ?? [];
  const related = products
    .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, 4);
  res.json({ product, reviews: productReviews, related });
});

mockFallbackRouter.post('/products/:id/reviews', (req, res) => {
  const productId = Number(req.params.id);
  const product = products.find((p) => p.id === productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const { authorName, rating, title, body } = req.body ?? {};
  if (!authorName || !rating || !title || !body) {
    res.status(400).json({ error: 'Please complete all review fields.' });
    return;
  }
  const created: MemoryReview = {
    id: nextReviewId++,
    productId,
    authorName: String(authorName).slice(0, 80),
    rating: Math.min(5, Math.max(1, Number(rating) || 5)),
    title: String(title).slice(0, 120),
    body: String(body).slice(0, 1200),
    verifiedPurchase: false,
    createdAt: new Date().toISOString(),
  };
  const list = reviewsByProduct.get(productId) ?? [];
  list.unshift(created);
  reviewsByProduct.set(productId, list);
  product.reviewCount = list.length;
  product.rating = Number(
    (list.reduce((s, r) => s + r.rating, 0) / Math.max(1, list.length)).toFixed(2),
  );
  res.status(201).json({ review: created });
});

mockFallbackRouter.post('/newsletter', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  newsletterEmails.add(email);
  res.status(201).json({ ok: true, message: 'Subscribed to KALA editorial dispatches.' });
});

mockFallbackRouter.post('/contact', (req, res) => {
  const { name, email, subject, message } = req.body ?? {};
  if (!name || !email || !subject || !message) {
    res.status(400).json({ error: 'Please complete all fields before submitting.' });
    return;
  }
  const id = contactInbox.length + 1;
  contactInbox.push({
    id,
    name: String(name),
    email: String(email),
    subject: String(subject),
    message: String(message),
  });
  res.status(201).json({
    ok: true,
    id,
    message: 'Thank you. Our concierge will respond within 24 hours.',
  });
});

// Friendly fallback when database-backed routes are hit before PostgreSQL is provisioned
mockFallbackRouter.use((_req, res) => {
  res.status(503).json({
    error: 'This account action requires a connected database. Configure SQL_HOST / SQL_DB_NAME or provision Cloud SQL.',
  });
});

// Helper used if category lookup is needed
export { categoryById };
