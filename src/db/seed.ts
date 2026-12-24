import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  banners,
  categories,
  coupons,
  productImages,
  products,
  productVariants,
  reviews,
  subcategories,
} from './schema.ts';
import { SEED_BANNERS, SEED_CATEGORIES, SEED_COUPONS, SEED_PRODUCTS, SEED_SUBCATEGORIES } from './catalog-data.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Database seed failed:', err);
    throw err;
  });
  return seedPromise;
}

async function runSeed() {
  const existingCategories = await db.select().from(categories);
  const categoryMap = new Map<string, number>(existingCategories.map((c) => [c.slug, c.id]));

  for (const cat of SEED_CATEGORIES) {
    if (categoryMap.has(cat.slug)) continue;
    const [inserted] = await db
      .insert(categories)
      .values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: cat.name, description: cat.description, heroImageUrl: cat.heroImageUrl },
      })
      .returning();
    if (inserted) {
      categoryMap.set(cat.slug, inserted.id);
    }
  }

  for (const sub of SEED_SUBCATEGORIES) {
    const categoryId = categoryMap.get(sub.categorySlug);
    if (!categoryId) continue;
    await db
      .insert(subcategories)
      .values({
        categoryId,
        slug: sub.slug,
        name: sub.name,
        description: sub.description,
        sortOrder: sub.sortOrder,
      })
      .onConflictDoNothing();
  }

  for (const item of SEED_PRODUCTS) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) continue;

    const existing = await db.select({ id: products.id }).from(products).where(eq(products.sku, item.sku)).limit(1);
    if (existing[0]) {
      const existingImgs = await db
        .select({ id: productImages.id, url: productImages.url, focalPosition: productImages.focalPosition, sortOrder: productImages.sortOrder })
        .from(productImages)
        .where(eq(productImages.productId, existing[0].id));
      const primaryChanged =
        existingImgs.length === 0 ||
        existingImgs.length !== item.images.length ||
        item.images.some((img, idx) => {
          const match = existingImgs.find((e) => e.sortOrder === idx);
          return !match || match.url !== img.url || (match.focalPosition ?? 'center') !== (img.focalPosition ?? 'center');
        });
      if (primaryChanged) {
        await db.delete(productImages).where(eq(productImages.productId, existing[0].id));
        for (let i = 0; i < item.images.length; i++) {
          const img = item.images[i];
          await db.insert(productImages).values({
            productId: existing[0].id,
            url: img.url,
            altText: img.altText,
            color: img.color ?? '',
            focalPosition: img.focalPosition ?? 'center',
            imageFilter: img.imageFilter ?? 'none',
            sortOrder: i,
          });
        }
      }
      continue;
    }

    const [created] = await db
      .insert(products)
      .values({
        sku: item.sku,
        slug: item.slug,
        name: item.name,
        brand: item.brand,
        categoryId,
        subcategory: item.subcategory,
        description: item.description,
        priceInr: item.priceInr,
        discountPriceInr: item.discountPriceInr,
        stockQuantity: item.stockQuantity,
        rating: item.rating,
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
      })
      .returning();

    if (!created) continue;

    for (let i = 0; i < item.images.length; i++) {
      const img = item.images[i];
      await db.insert(productImages).values({
        productId: created.id,
        url: img.url,
        altText: img.altText,
        color: img.color ?? '',
        focalPosition: img.focalPosition ?? 'center',
        imageFilter: img.imageFilter ?? 'none',
        sortOrder: i,
      });
    }

    const perVariantStock = Math.max(2, Math.floor(item.stockQuantity / Math.max(1, item.availableSizes.length)));
    for (const size of item.availableSizes) {
      const primaryColor = item.availableColors[0] ?? 'Obsidian';
      await db
        .insert(productVariants)
        .values({
          productId: created.id,
          size,
          color: primaryColor,
          skuSuffix: `${size.replace(/\s+/g, '')}-${primaryColor.slice(0, 3).toUpperCase()}`,
          stockQuantity: perVariantStock,
          priceDeltaInr: 0,
        })
        .onConflictDoNothing();
    }

    await db.insert(reviews).values([
      {
        productId: created.id,
        authorName: 'Ananya Mehta',
        rating: 5,
        title: 'Impeccable drape and finish',
        body: 'The silhouette reads far more elevated in person than in photographs. Fabric weight feels genuinely tailored and breathable.',
        verifiedPurchase: true,
      },
      {
        productId: created.id,
        authorName: 'Rohan Kulkarni',
        rating: 5,
        title: 'Clean proportions, true to size',
        body: 'Ordered my regular size based on the smart size chart and the shoulder fit is spot on.',
        verifiedPurchase: true,
      },
    ]);
  }

  for (const coupon of SEED_COUPONS) {
    await db.insert(coupons).values(coupon).onConflictDoNothing();
  }

  const existingBanners = await db.select({ id: banners.id }).from(banners).limit(1);
  if (existingBanners.length === 0) {
    for (const banner of SEED_BANNERS) {
      await db.insert(banners).values(banner);
    }
  }
}
