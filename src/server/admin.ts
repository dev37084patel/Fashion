import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  banners,
  categories,
  coupons,
  notifications,
  orders,
  payments,
  productImages,
  products,
  users,
} from '../db/schema.ts';
import { requireAdmin } from '../middleware/auth.ts';
import { hydrateProducts } from './catalog.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

adminRouter.get('/dashboard', async (_req, res) => {
  try {
    const [orderRows, userCountRes, productRows, couponRows, bannerRows, paymentRows] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100),
      db.select({ count: sql<number>`COUNT(*)::int` }).from(users),
      db.select().from(products).orderBy(products.stockQuantity),
      db.select().from(coupons).orderBy(desc(coupons.createdAt)),
      db.select().from(banners).orderBy(banners.sortOrder),
      db.select().from(payments).where(eq(payments.status, 'pending_verification')).orderBy(desc(payments.createdAt)),
    ]);

    const confirmedOrders = orderRows.filter((o) => o.status !== 'failed' && o.status !== 'cancelled');
    const totalRevenueInr = confirmedOrders.reduce((s, o) => s + o.totalInr, 0);
    const lowStock = productRows.filter((p) => p.stockQuantity <= 10);

    // Group revenue by day for chart
    const revenueMap = new Map<string, { label: string; revenue: number; orders: number }>();
    for (const o of confirmedOrders) {
      const label = new Date(o.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const prev = revenueMap.get(label) ?? { label, revenue: 0, orders: 0 };
      prev.revenue += o.totalInr;
      prev.orders += 1;
      revenueMap.set(label, prev);
    }

    const salesSeries = Array.from(revenueMap.values()).slice(-10).reverse();

    const customers = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(50);

    const hydratedLowStock = await hydrateProducts(lowStock.slice(0, 8));

    res.json({
      metrics: {
        totalRevenueInr,
        totalOrders: orderRows.length,
        totalCustomers: userCountRes[0]?.count ?? 0,
        totalProducts: productRows.length,
        lowStockCount: lowStock.length,
      },
      salesSeries,
      recentOrders: orderRows.slice(0, 15),
      lowStockProducts: hydratedLowStock,
      customers,
      coupons: couponRows,
      banners: bannerRows,
      pendingPayments: paymentRows,
    });
  } catch (error) {
    console.error('Admin dashboard fetch failed:', error);
    res.status(500).json({ error: 'Unable to load admin metrics.' });
  }
});

const productUpsertSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(160),
  brand: z.string().trim().min(2).max(80),
  categorySlug: z.string().trim().min(2).max(40),
  subcategory: z.string().trim().min(2).max(60).default('Apparel'),
  description: z.string().trim().min(5).max(2000),
  priceInr: z.number().int().positive(),
  discountPriceInr: z.number().int().positive().nullable().optional(),
  stockQuantity: z.number().int().min(0).max(100000),
  availableSizes: z.array(z.string().trim().min(1)).min(1),
  availableColors: z.array(z.string().trim().min(1)).min(1),
  imageUrl: z.string().trim().optional(),
  isFeatured: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
});

adminRouter.post('/products', async (req, res) => {
  try {
    const parsed = productUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all product fields accurately.' });
      return;
    }
    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, parsed.data.categorySlug.toLowerCase()))
      .limit(1);
    if (!cat) {
      res.status(400).json({ error: 'Category not found.' });
      return;
    }
    const slug = `${parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

    const [created] = await db
      .insert(products)
      .values({
        sku: parsed.data.sku.toUpperCase(),
        slug,
        name: parsed.data.name,
        brand: parsed.data.brand,
        categoryId: cat.id,
        subcategory: parsed.data.subcategory,
        description: parsed.data.description,
        priceInr: parsed.data.priceInr,
        discountPriceInr: parsed.data.discountPriceInr ?? null,
        stockQuantity: parsed.data.stockQuantity,
        availableSizes: parsed.data.availableSizes,
        availableColors: parsed.data.availableColors,
        isFeatured: Boolean(parsed.data.isFeatured),
        isNewArrival: Boolean(parsed.data.isNewArrival),
        isBestseller: Boolean(parsed.data.isBestseller),
      })
      .returning();

    if (parsed.data.imageUrl) {
      await db.insert(productImages).values({
        productId: created.id,
        url: parsed.data.imageUrl,
        altText: created.name,
        sortOrder: 0,
      });
    }
    const [hydrated] = await hydrateProducts([created]);
    res.status(201).json({ product: hydrated });
  } catch (error) {
    console.error('Admin product create failed:', error);
    res.status(500).json({ error: 'Unable to create product. Check that SKU is unique.' });
  }
});

adminRouter.put('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = productUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update payload.' });
      return;
    }
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.brand !== undefined) updates.brand = parsed.data.brand;
    if (parsed.data.subcategory !== undefined) updates.subcategory = parsed.data.subcategory;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.priceInr !== undefined) updates.priceInr = parsed.data.priceInr;
    if (parsed.data.discountPriceInr !== undefined) updates.discountPriceInr = parsed.data.discountPriceInr;
    if (parsed.data.stockQuantity !== undefined) updates.stockQuantity = parsed.data.stockQuantity;
    if (parsed.data.availableSizes !== undefined) updates.availableSizes = parsed.data.availableSizes;
    if (parsed.data.availableColors !== undefined) updates.availableColors = parsed.data.availableColors;
    if (parsed.data.isFeatured !== undefined) updates.isFeatured = parsed.data.isFeatured;
    if (parsed.data.isNewArrival !== undefined) updates.isNewArrival = parsed.data.isNewArrival;
    if (parsed.data.isBestseller !== undefined) updates.isBestseller = parsed.data.isBestseller;

    const [updated] = await db.update(products).set(updates).where(eq(products.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [hydrated] = await hydrateProducts([updated]);
    res.json({ product: hydrated });
  } catch (error) {
    console.error('Admin product update failed:', error);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

adminRouter.delete('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(products).where(eq(products.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Admin product delete failed:', error);
    res.status(500).json({ error: 'Unable to delete product.' });
  }
});

adminRouter.patch('/orders/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const allowed = ['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const [updated] = await db
      .update(orders)
      .set({ status, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    await db.insert(notifications).values({
      userId: updated.userId,
      title: `Order ${updated.orderNumber} updated`,
      message: `Your order status is now ${status.replace(/_/g, ' ')}.`,
      category: 'order',
      linkPath: `/track-order/${updated.orderNumber}`,
    });
    res.json({ order: updated });
  } catch (error) {
    console.error('Admin order status update failed:', error);
    res.status(500).json({ error: 'Unable to update order status.' });
  }
});

adminRouter.patch('/payments/:id/verify', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const approve = Boolean(req.body?.approve);
    const [payment] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!payment) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    const [updatedPayment] = await db
      .update(payments)
      .set({
        status: approve ? 'verified' : 'failed',
        verifiedAt: approve ? new Date() : null,
        errorReason: approve ? null : 'Rejected during admin verification',
      })
      .where(eq(payments.id, id))
      .returning();

    const [updatedOrder] = await db
      .update(orders)
      .set({ status: approve ? 'confirmed' : 'failed', updatedAt: new Date() })
      .where(eq(orders.id, payment.orderId))
      .returning();

    if (updatedOrder) {
      await db.insert(notifications).values({
        userId: updatedOrder.userId,
        title: approve
          ? `Payment verified for ${updatedOrder.orderNumber}`
          : `Payment verification issue for ${updatedOrder.orderNumber}`,
        message: approve
          ? `Your ₹${updatedOrder.totalInr.toLocaleString('en-IN')} transfer has been confirmed and dispatch is scheduled.`
          : `We could not verify reference ${payment.gatewayPaymentId ?? ''}. Please contact concierge.`,
        category: 'order',
        linkPath: `/track-order/${updatedOrder.orderNumber}`,
      });
    }

    res.json({ payment: updatedPayment, order: updatedOrder });
  } catch (error) {
    console.error('Admin payment verification failed:', error);
    res.status(500).json({ error: 'Unable to update payment verification.' });
  }
});

const couponSchema = z.object({
  code: z.string().trim().min(3).max(32),
  description: z.string().trim().min(4).max(200),
  discountType: z.enum(['percent', 'flat']),
  discountValue: z.number().int().positive(),
  minOrderInr: z.number().int().min(0).default(0),
  maxDiscountInr: z.number().int().positive().nullable().optional(),
});

adminRouter.post('/coupons', async (req, res) => {
  try {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coupon details.' });
      return;
    }
    const [created] = await db
      .insert(coupons)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase(), active: true })
      .returning();
    res.status(201).json({ coupon: created });
  } catch (error) {
    console.error('Coupon create failed:', error);
    res.status(500).json({ error: 'Coupon code already exists or could not be saved.' });
  }
});

adminRouter.delete('/coupons/:id', async (req, res) => {
  try {
    await db.delete(coupons).where(eq(coupons.id, Number(req.params.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Coupon delete failed:', error);
    res.status(500).json({ error: 'Unable to delete coupon.' });
  }
});

const bannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(260).optional().default(''),
  ctaLabel: z.string().trim().max(40).optional().default('Explore'),
  ctaLink: z.string().trim().max(120).optional().default('/shop'),
  imageUrl: z.string().trim().min(1),
  placement: z.enum(['hero', 'secondary', 'promo']).default('secondary'),
});

adminRouter.post('/banners', async (req, res) => {
  try {
    const parsed = bannerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid banner fields.' });
      return;
    }
    const [created] = await db.insert(banners).values({ ...parsed.data, active: true }).returning();
    res.status(201).json({ banner: created });
  } catch (error) {
    console.error('Banner create failed:', error);
    res.status(500).json({ error: 'Unable to create banner.' });
  }
});
