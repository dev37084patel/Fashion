import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { ensureSeeded } from '../db/seed.ts';
import {
  banners,
  categories,
  contactMessages,
  coupons,
  newsletterSubscribers,
  productImages,
  products,
  productVariants,
  reviews,
  subcategories,
} from '../db/schema.ts';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';

export const catalogRouter = Router();

export async function hydrateProducts(rows: Array<typeof products.$inferSelect>) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [allImages, allCategories, allVariants] = await Promise.all([
    db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.sortOrder)),
    db.select().from(categories),
    db.select().from(productVariants).where(inArray(productVariants.productId, ids)),
  ]);
  const catById = new Map(allCategories.map((c) => [c.id, c]));
  const imgByProduct = new Map<number, Array<typeof productImages.$inferSelect>>();
  for (const img of allImages) {
    const list = imgByProduct.get(img.productId) ?? [];
    list.push(img);
    imgByProduct.set(img.productId, list);
  }
  const varByProduct = new Map<number, Array<typeof productVariants.$inferSelect>>();
  for (const v of allVariants) {
    const list = varByProduct.get(v.productId) ?? [];
    list.push(v);
    varByProduct.set(v.productId, list);
  }
  return rows.map((p) => {
    const cat = catById.get(p.categoryId);
    const images = imgByProduct.get(p.id) ?? [];
    return {
      ...p,
      rating: Number(p.rating),
      category: cat ? { id: cat.id, slug: cat.slug, name: cat.name } : null,
      images,
      variants: varByProduct.get(p.id) ?? [],
      primaryImage: images[0] ?? null,
    };
  });
}

catalogRouter.get('/categories', async (_req, res) => {
  try {
    await ensureSeeded();
    const [catRows, subRows, prodRows] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(subcategories).orderBy(asc(subcategories.sortOrder), asc(subcategories.id)),
      db.select({ categoryId: products.categoryId, subcategory: products.subcategory }).from(products),
    ]);

    const catCount = new Map<number, number>();
    const subCount = new Map<string, number>();
    for (const p of prodRows) {
      catCount.set(p.categoryId, (catCount.get(p.categoryId) ?? 0) + 1);
      const subKey = `${p.categoryId}:${p.subcategory.trim().toLowerCase()}`;
      subCount.set(subKey, (subCount.get(subKey) ?? 0) + 1);
    }

    const subsByCat = new Map<number, Array<(typeof subRows)[number] & { productCount: number }>>();
    for (const sub of subRows) {
      const list = subsByCat.get(sub.categoryId) ?? [];
      const count = subCount.get(`${sub.categoryId}:${sub.name.trim().toLowerCase()}`) ?? 0;
      list.push({ ...sub, productCount: count });
      subsByCat.set(sub.categoryId, list);
    }

    const enriched = catRows.map((c) => ({
      ...c,
      productCount: catCount.get(c.id) ?? 0,
      subcategories: subsByCat.get(c.id) ?? [],
    }));

    res.json({ categories: enriched });
  } catch (error) {
    console.error('Failed to fetch categories:', error);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

catalogRouter.get('/banners', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(banners)
      .where(eq(banners.active, true))
      .orderBy(asc(banners.sortOrder));
    res.json({ banners: rows });
  } catch (error) {
    console.error('Failed to fetch banners:', error);
    res.status(500).json({ error: 'Unable to load banners.' });
  }
});

catalogRouter.get('/coupons', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(coupons).where(eq(coupons.active, true)).orderBy(desc(coupons.createdAt));
    res.json({ coupons: rows });
  } catch (error) {
    console.error('Failed to fetch coupons:', error);
    res.status(500).json({ error: 'Unable to load offers.' });
  }
});

catalogRouter.get('/products', async (req, res) => {
  try {
    await ensureSeeded();
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const subcategoryParam = typeof req.query.subcategory === 'string' ? req.query.subcategory.trim().toLowerCase() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const color = typeof req.query.color === 'string' ? req.query.color.trim().toLowerCase() : '';
    const size = typeof req.query.size === 'string' ? req.query.size.trim().toLowerCase() : '';
    const occasion = typeof req.query.occasion === 'string' ? req.query.occasion.trim().toLowerCase() : '';
    const material = typeof req.query.material === 'string' ? req.query.material.trim().toLowerCase() : '';
    const minRating = req.query.minRating ? Number(req.query.minRating) : 0;
    const minDiscount = req.query.minDiscount ? Number(req.query.minDiscount) : 0;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
    const flag = typeof req.query.flag === 'string' ? req.query.flag : '';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : 0;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : 0;
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit ?? 24) || 24));

    const conditions = [];
    let activeCategoryId: number | null = null;

    if (categorySlug && categorySlug !== 'all' && categorySlug !== 'shop') {
      const cat = await db.select().from(categories).where(eq(categories.slug, categorySlug)).limit(1);
      if (cat[0]) {
        activeCategoryId = cat[0].id;
        conditions.push(eq(products.categoryId, cat[0].id));
      } else {
        res.json({ products: [], total: 0, page, limit, brands: [], colors: [], sizes: [], materials: [], subcategories: [] });
        return;
      }
    }

    const availableSubs = activeCategoryId
      ? await db
          .select()
          .from(subcategories)
          .where(eq(subcategories.categoryId, activeCategoryId))
          .orderBy(asc(subcategories.sortOrder), asc(subcategories.name))
      : await db.select().from(subcategories).orderBy(asc(subcategories.sortOrder), asc(subcategories.name));

    if (subcategoryParam && subcategoryParam !== 'all') {
      const matchedSub = availableSubs.find(
        (s) => s.slug.toLowerCase() === subcategoryParam || s.name.toLowerCase() === subcategoryParam,
      );
      if (matchedSub) {
        conditions.push(ilike(products.subcategory, matchedSub.name));
      } else {
        const normalized = subcategoryParam.replace(/-/g, ' ');
        conditions.push(or(ilike(products.subcategory, subcategoryParam), ilike(products.subcategory, normalized)));
      }
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.brand, pattern),
          ilike(products.subcategory, pattern),
          ilike(products.description, pattern),
        ),
      );
    }

    if (brand) {
      conditions.push(eq(products.brand, brand));
    }

    if (flag === 'featured') conditions.push(eq(products.isFeatured, true));
    if (flag === 'new') conditions.push(eq(products.isNewArrival, true));
    if (flag === 'bestseller') conditions.push(eq(products.isBestseller, true));
    if (flag === 'trending') conditions.push(eq(products.isTrending, true));
    if (flag === 'exclusive' || flag === 'luxury') conditions.push(eq(products.isExclusive, true));

    if (minPrice > 0) {
      conditions.push(sql`COALESCE(${products.discountPriceInr}, ${products.priceInr}) >= ${minPrice}`);
    }
    if (maxPrice > 0) {
      conditions.push(sql`COALESCE(${products.discountPriceInr}, ${products.priceInr}) <= ${maxPrice}`);
    }

    let orderClause = desc(products.isFeatured);
    if (sort === 'price_asc') orderClause = asc(sql`COALESCE(${products.discountPriceInr}, ${products.priceInr})`);
    if (sort === 'price_desc') orderClause = desc(sql`COALESCE(${products.discountPriceInr}, ${products.priceInr})`);
    if (sort === 'newest') orderClause = desc(products.createdAt);
    if (sort === 'rating') orderClause = desc(products.rating);
    if (sort === 'popular') orderClause = desc(products.reviewCount);

    const allRows = await db
      .select()
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(orderClause, asc(products.id));

    const filtered = allRows.filter((p) => {
      if (color && !p.availableColors.some((c) => c.toLowerCase().includes(color))) return false;
      if (size && !p.availableSizes.some((s) => s.toLowerCase() === size)) return false;
      if (occasion && !(p.occasions ?? []).some((o) => o.toLowerCase().includes(occasion))) return false;
      if (material) {
        const specsText = Object.values(p.specifications ?? {}).join(' ').toLowerCase();
        if (!specsText.includes(material) && !p.description.toLowerCase().includes(material)) return false;
      }
      if (minRating > 0 && Number(p.rating) < minRating) return false;
      if (minDiscount > 0) {
        const pct = p.discountPriceInr && p.priceInr > p.discountPriceInr
          ? Math.round(((p.priceInr - p.discountPriceInr) / p.priceInr) * 100)
          : 0;
        if (pct < minDiscount) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (page - 1) * limit;
    const slice = filtered.slice(start, start + limit);
    const hydrated = await hydrateProducts(slice);

    const brandSet = new Set(allRows.map((p) => p.brand));
    const colorSet = new Set<string>();
    const sizeSet = new Set<string>();
    const materialSet = new Set<string>();
    for (const p of allRows) {
      for (const c of p.availableColors) colorSet.add(c);
      for (const s of p.availableSizes) sizeSet.add(s);
      const specs = p.specifications ?? {};
      const mat = specs.Material || specs.Fabric || specs.Upper || specs.Strap || '';
      if (mat) materialSet.add(mat.split(',')[0].trim());
    }
    res.json({
      products: hydrated,
      total,
      page,
      limit,
      brands: Array.from(brandSet).sort(),
      colors: Array.from(colorSet).sort(),
      sizes: Array.from(sizeSet),
      materials: Array.from(materialSet).sort().slice(0, 24),
      subcategories: availableSubs,
    });
  } catch (error) {
    console.error('Failed to fetch products:', error);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

catalogRouter.get('/products/:slugOrId', async (req, res) => {
  try {
    await ensureSeeded();
    const raw = req.params.slugOrId;
    const numericId = /^\d+$/.test(raw) ? Number(raw) : null;
    const rows = await db
      .select()
      .from(products)
      .where(numericId ? eq(products.id, numericId) : eq(products.slug, raw))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [hydrated] = await hydrateProducts(rows);
    const productReviews = await db
      .select()
      .from(reviews)
      .where(eq(reviews.productId, rows[0].id))
      .orderBy(desc(reviews.createdAt));

    const relatedRows = await db
      .select()
      .from(products)
      .where(and(eq(products.categoryId, rows[0].categoryId), sql`${products.id} != ${rows[0].id}`))
      .limit(4);
    const related = await hydrateProducts(relatedRows);

    res.json({ product: hydrated, reviews: productReviews, related });
  } catch (error) {
    console.error('Failed to fetch product detail:', error);
    res.status(500).json({ error: 'Unable to load product.' });
  }
});

const reviewSchema = z.object({
  authorName: z.string().trim().min(2).max(80),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(5).max(1200),
});

catalogRouter.post('/products/:id/reviews', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all review fields.' });
      return;
    }
    const [created] = await db
      .insert(reviews)
      .values({
        productId,
        userId: req.dbUser?.id ?? null,
        authorName: parsed.data.authorName,
        rating: parsed.data.rating,
        title: parsed.data.title,
        body: parsed.data.body,
        verifiedPurchase: Boolean(req.dbUser),
      })
      .returning();

    const stats = await db
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.rating})::numeric, 2)`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.productId, productId));
    if (stats[0]) {
      await db
        .update(products)
        .set({ rating: stats[0].avg ?? '4.80', reviewCount: stats[0].cnt ?? 1 })
        .where(eq(products.id, productId));
    }

    res.status(201).json({ review: created });
  } catch (error) {
    console.error('Failed to submit review:', error);
    res.status(500).json({ error: 'Unable to save your review.' });
  }
});

const newsletterSchema = z.object({ email: z.string().trim().email().max(180) });
catalogRouter.post('/newsletter', async (req, res) => {
  try {
    const parsed = newsletterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    await db
      .insert(newsletterSubscribers)
      .values({ email: parsed.data.email.toLowerCase() })
      .onConflictDoNothing();
    res.status(201).json({ ok: true, message: 'Subscribed to KALA editorial dispatches.' });
  } catch (error) {
    console.error('Newsletter subscribe failed:', error);
    res.status(500).json({ error: 'Subscription failed.' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(10).max(2000),
});
catalogRouter.post('/contact', async (req, res) => {
  try {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all fields before submitting.' });
      return;
    }
    const [created] = await db.insert(contactMessages).values(parsed.data).returning();
    res.status(201).json({ ok: true, id: created.id, message: 'Thank you. Our concierge will respond within 24 hours.' });
  } catch (error) {
    console.error('Contact message failed:', error);
    res.status(500).json({ error: 'Could not send message.' });
  }
});
