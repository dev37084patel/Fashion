import crypto from 'crypto';
import { Router, type Request } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  addresses,
  cart,
  cartItems,
  categories,
  coupons,
  notifications,
  orderItems,
  orders,
  payments,
  productImages,
  products,
  profiles,
  wishlist,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { hydrateProducts } from './catalog.ts';

export const commerceRouter = Router();

const FREE_SHIPPING_THRESHOLD = 4999;
const FLAT_SHIPPING_INR = 199;

function computePricing(
  subtotal: number,
  coupon: typeof coupons.$inferSelect | null,
) {
  let discount = 0;
  if (coupon && coupon.active && subtotal >= coupon.minOrderInr) {
    if (coupon.discountType === 'percent') {
      discount = Math.round((subtotal * coupon.discountValue) / 100);
    } else {
      discount = coupon.discountValue;
    }
    if (coupon.maxDiscountInr) {
      discount = Math.min(discount, coupon.maxDiscountInr);
    }
    discount = Math.min(discount, subtotal);
  }
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const shipping = subtotal === 0 || discountedSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_INR;
  return {
    subtotalInr: subtotal,
    discountInr: discount,
    shippingInr: shipping,
    totalInr: discountedSubtotal + shipping,
  };
}

async function getOrCreateCart(userId: number) {
  const existing = await db.select().from(cart).where(eq(cart.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const [created] = await db
    .insert(cart)
    .values({ userId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [refetched] = await db.select().from(cart).where(eq(cart.userId, userId)).limit(1);
  return refetched;
}

async function buildCartResponse(userId: number) {
  const userCart = await getOrCreateCart(userId);
  const items = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, userCart.id))
    .orderBy(desc(cartItems.addedAt));

  if (items.length === 0) {
    return {
      cartId: userCart.id,
      items: [],
      coupon: null,
      subtotalInr: 0,
      discountInr: 0,
      shippingInr: 0,
      totalInr: 0,
      itemCount: 0,
    };
  }

  const productIds = items.map((i) => i.productId);
  const [prodRows, imgRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productImages).where(inArray(productImages.productId, productIds)),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const imgMap = new Map<number, typeof productImages.$inferSelect>();
  for (const img of imgRows) {
    if (!imgMap.has(img.productId)) imgMap.set(img.productId, img);
  }

  let subtotal = 0;
  let itemCount = 0;
  const hydratedItems = items
    .map((item) => {
      const prod = prodMap.get(item.productId);
      if (!prod) return null;
      const unitPrice = prod.discountPriceInr ?? prod.priceInr;
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;
      itemCount += item.quantity;
      return {
        id: item.id,
        productId: prod.id,
        slug: prod.slug,
        name: prod.name,
        brand: prod.brand,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
        unitPriceInr: unitPrice,
        originalPriceInr: prod.priceInr,
        lineTotalInr: lineTotal,
        stockQuantity: prod.stockQuantity,
        image: imgMap.get(prod.id) ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  let appliedCoupon: typeof coupons.$inferSelect | null = null;
  if (userCart.couponCode) {
    const [c] = await db.select().from(coupons).where(eq(coupons.code, userCart.couponCode)).limit(1);
    if (c && c.active && subtotal >= c.minOrderInr) {
      appliedCoupon = c;
    }
  }

  const pricing = computePricing(subtotal, appliedCoupon);
  return {
    cartId: userCart.id,
    items: hydratedItems,
    coupon: appliedCoupon
      ? {
          code: appliedCoupon.code,
          description: appliedCoupon.description,
          discountType: appliedCoupon.discountType,
          discountValue: appliedCoupon.discountValue,
          minOrderInr: appliedCoupon.minOrderInr,
        }
      : null,
    ...pricing,
    itemCount,
  };
}

// Current user & profile
commerceRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    let [profile] = await db.select().from(profiles).where(eq(profiles.userId, dbUser.id)).limit(1);
    if (!profile) {
      [profile] = await db
        .insert(profiles)
        .values({
          userId: dbUser.id,
          fullName: req.user?.name ?? dbUser.email.split('@')[0] ?? 'KALA Member',
          avatarUrl: req.user?.picture ?? '',
        })
        .onConflictDoNothing()
        .returning();
    }
    res.json({
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        role: dbUser.role,
        emailVerified: dbUser.emailVerified,
      },
      profile,
    });
  } catch (error) {
    console.error('Failed to fetch user:', error);
    res.status(500).json({ error: 'Unable to load account details.' });
  }
});

const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).optional().default(''),
  preferredSize: z.string().trim().max(20).optional().default('M'),
  preferredColors: z.array(z.string().trim().max(40)).max(10).optional().default([]),
  styleNotes: z.string().trim().max(600).optional().default(''),
  measurements: z
    .object({
      heightCm: z.number().min(100).max(230).optional(),
      weightKg: z.number().min(20).max(200).optional(),
      chestCm: z.number().min(50).max(160).optional(),
      waistCm: z.number().min(40).max(150).optional(),
      hipsCm: z.number().min(50).max(165).optional(),
      fitPreference: z.enum(['slim', 'regular', 'relaxed']).optional(),
    })
    .optional(),
});

commerceRouter.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    const dbUser = req.dbUser!;
    const [updated] = await db
      .insert(profiles)
      .values({ userId: dbUser.id, ...parsed.data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();
    res.json({ profile: updated });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

// Cart routes
commerceRouter.get('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json(await buildCartResponse(req.dbUser!.id));
  } catch (error) {
    console.error('Cart fetch failed:', error);
    res.status(500).json({ error: 'Could not load bag.' });
  }
});

const addCartSchema = z.object({
  productId: z.number().int().positive(),
  size: z.string().trim().min(1).max(30),
  color: z.string().trim().min(1).max(40),
  quantity: z.number().int().min(1).max(10).default(1),
});

commerceRouter.post('/cart/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addCartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid item selection.' });
      return;
    }
    const [prod] = await db.select().from(products).where(eq(products.id, parsed.data.productId)).limit(1);
    if (!prod || prod.stockQuantity <= 0) {
      res.status(404).json({ error: 'Product unavailable or out of stock.' });
      return;
    }
    const userCart = await getOrCreateCart(req.dbUser!.id);
    const existing = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.cartId, userCart.id),
          eq(cartItems.productId, parsed.data.productId),
          eq(cartItems.size, parsed.data.size),
          eq(cartItems.color, parsed.data.color),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const nextQty = Math.min(10, prod.stockQuantity, existing[0].quantity + parsed.data.quantity);
      await db.update(cartItems).set({ quantity: nextQty }).where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({
        cartId: userCart.id,
        productId: parsed.data.productId,
        size: parsed.data.size,
        color: parsed.data.color,
        quantity: Math.min(parsed.data.quantity, prod.stockQuantity),
      });
    }
    res.status(201).json(await buildCartResponse(req.dbUser!.id));
  } catch (error) {
    console.error('Add to cart failed:', error);
    res.status(500).json({ error: 'Could not add item to bag.' });
  }
});

commerceRouter.patch('/cart/items/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(itemId) || !Number.isInteger(quantity) || quantity < 0 || quantity > 10) {
      res.status(400).json({ error: 'Invalid quantity.' });
      return;
    }
    const userCart = await getOrCreateCart(req.dbUser!.id);
    if (quantity === 0) {
      await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, userCart.id)));
    } else {
      await db
        .update(cartItems)
        .set({ quantity })
        .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, userCart.id)));
    }
    res.json(await buildCartResponse(req.dbUser!.id));
  } catch (error) {
    console.error('Update cart failed:', error);
    res.status(500).json({ error: 'Could not update bag.' });
  }
});

commerceRouter.delete('/cart/items/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const userCart = await getOrCreateCart(req.dbUser!.id);
    await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, userCart.id)));
    res.json(await buildCartResponse(req.dbUser!.id));
  } catch (error) {
    console.error('Delete cart item failed:', error);
    res.status(500).json({ error: 'Could not remove item.' });
  }
});

commerceRouter.post('/cart/coupon', requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const userCart = await getOrCreateCart(req.dbUser!.id);
    if (!code) {
      await db.update(cart).set({ couponCode: null, updatedAt: new Date() }).where(eq(cart.id, userCart.id));
      res.json(await buildCartResponse(req.dbUser!.id));
      return;
    }
    const [found] = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
    if (!found || !found.active) {
      res.status(400).json({ error: 'Invalid or expired coupon code.' });
      return;
    }
    const snapshot = await buildCartResponse(req.dbUser!.id);
    if (snapshot.subtotalInr < found.minOrderInr) {
      res.status(400).json({
        error: `Minimum order of ₹${found.minOrderInr.toLocaleString('en-IN')} required for ${found.code}.`,
      });
      return;
    }
    await db.update(cart).set({ couponCode: found.code, updatedAt: new Date() }).where(eq(cart.id, userCart.id));
    res.json(await buildCartResponse(req.dbUser!.id));
  } catch (error) {
    console.error('Apply coupon failed:', error);
    res.status(500).json({ error: 'Could not apply coupon.' });
  }
});

// Wishlist routes
commerceRouter.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(wishlist)
      .where(eq(wishlist.userId, req.dbUser!.id))
      .orderBy(desc(wishlist.createdAt));
    if (rows.length === 0) {
      res.json({ items: [] });
      return;
    }
    const prodRows = await db
      .select()
      .from(products)
      .where(inArray(products.id, rows.map((r) => r.productId)));
    const hydrated = await hydrateProducts(prodRows);
    res.json({ items: hydrated });
  } catch (error) {
    console.error('Wishlist fetch failed:', error);
    res.status(500).json({ error: 'Could not load wishlist.' });
  }
});

commerceRouter.post('/wishlist/:productId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(wishlist)
      .where(and(eq(wishlist.userId, req.dbUser!.id), eq(wishlist.productId, productId)))
      .limit(1);
    if (existing[0]) {
      await db.delete(wishlist).where(eq(wishlist.id, existing[0].id));
      res.json({ saved: false });
    } else {
      await db.insert(wishlist).values({ userId: req.dbUser!.id, productId }).onConflictDoNothing();
      res.json({ saved: true });
    }
  } catch (error) {
    console.error('Wishlist toggle failed:', error);
    res.status(500).json({ error: 'Could not update wishlist.' });
  }
});

// Addresses routes
const addressSchema = z.object({
  label: z.string().trim().min(1).max(30).default('Home'),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20),
  line1: z.string().trim().min(4).max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(4).max(15),
  country: z.string().trim().default('India'),
  isDefault: z.boolean().optional().default(false),
});

commerceRouter.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.dbUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({ addresses: rows });
  } catch (error) {
    console.error('Addresses fetch failed:', error);
    res.status(500).json({ error: 'Could not load addresses.' });
  }
});

commerceRouter.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.dbUser!.id));
    }
    const [created] = await db
      .insert(addresses)
      .values({ userId: req.dbUser!.id, ...parsed.data })
      .returning();
    res.status(201).json({ address: created });
  } catch (error) {
    console.error('Address create failed:', error);
    res.status(500).json({ error: 'Could not save address.' });
  }
});

commerceRouter.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Address delete failed:', error);
    res.status(500).json({ error: 'Could not remove address.' });
  }
});

// Notifications routes
commerceRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Notifications fetch failed:', error);
    res.status(500).json({ error: 'Could not load notifications.' });
  }
});

commerceRouter.post('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Notification mark read failed:', error);
    res.status(500).json({ error: 'Could not update notification.' });
  }
});

commerceRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Notifications mark all read failed:', error);
    res.status(500).json({ error: 'Could not update notifications.' });
  }
});

// Multi-Method Payment Gateway & Category-Wise Order Placement
const ALLOWED_METHODS = ['cod', 'upi_direct', 'bank_transfer', 'stripe', 'razorpay', 'pay_on_delivery', 'no_payment'] as const;

const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(80),
  paymentMethod: z.enum(ALLOWED_METHODS).optional().default('upi_direct'),
  shippingAddress: z.object({
    recipientName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(8).max(20),
    line1: z.string().trim().min(4).max(200),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    postalCode: z.string().trim().min(4).max(15),
    country: z.string().trim().default('India'),
  }),
});

export async function enrichOrdersWithCategories(orderRows: Array<typeof orders.$inferSelect>) {
  const allCategories = await db.select().from(categories).orderBy(categories.sortOrder);
  const categoryById = new Map(allCategories.map((c) => [c.id, c]));

  const breakdownMap = new Map<
    string,
    { slug: string; name: string; orderIds: Set<number>; unitsSold: number; revenueInr: number }
  >();
  for (const cat of allCategories) {
    breakdownMap.set(cat.slug, {
      slug: cat.slug,
      name: cat.name,
      orderIds: new Set<number>(),
      unitsSold: 0,
      revenueInr: 0,
    });
  }

  if (orderRows.length === 0) {
    return {
      orders: [] as Array<
        typeof orders.$inferSelect & {
          items: Array<typeof orderItems.$inferSelect & { categorySlug: string; categoryName: string }>;
          categorySlugs: string[];
        }
      >,
      categoryBreakdown: allCategories.map((c) => ({
        slug: c.slug,
        name: c.name,
        ordersCount: 0,
        unitsSold: 0,
        revenueInr: 0,
      })),
    };
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderRows.map((o) => o.id)));

  const productIds = Array.from(
    new Set(items.map((it) => it.productId).filter((id): id is number => id !== null && id > 0)),
  );
  const productRows =
    productIds.length > 0
      ? await db.select({ id: products.id, categoryId: products.categoryId }).from(products).where(inArray(products.id, productIds))
      : [];
  const productCatMap = new Map(productRows.map((p) => [p.id, categoryById.get(p.categoryId) ?? null]));

  const orderStatusMap = new Map(orderRows.map((o) => [o.id, o.status]));
  const itemsByOrder = new Map<
    number,
    Array<typeof orderItems.$inferSelect & { categorySlug: string; categoryName: string }>
  >();

  for (const item of items) {
    const cat = item.productId ? productCatMap.get(item.productId) ?? null : null;
    const slug = cat?.slug ?? 'other';
    const name = cat?.name ?? 'General';
    const enrichedItem = { ...item, categorySlug: slug, categoryName: name };
    const arr = itemsByOrder.get(item.orderId) ?? [];
    arr.push(enrichedItem);
    itemsByOrder.set(item.orderId, arr);

    const status = orderStatusMap.get(item.orderId);
    if (status !== 'cancelled' && status !== 'failed') {
      const bucket = breakdownMap.get(slug) ?? {
        slug,
        name,
        orderIds: new Set<number>(),
        unitsSold: 0,
        revenueInr: 0,
      };
      bucket.orderIds.add(item.orderId);
      bucket.unitsSold += item.quantity;
      bucket.revenueInr += item.lineTotalInr;
      breakdownMap.set(slug, bucket);
    }
  }

  const enrichedOrders = orderRows.map((o) => {
    const enrichedItems = itemsByOrder.get(o.id) ?? [];
    const categorySlugs = Array.from(new Set(enrichedItems.map((it) => it.categorySlug)));
    return {
      ...o,
      items: enrichedItems,
      categorySlugs,
    };
  });

  const categoryBreakdown = Array.from(breakdownMap.values()).map((b) => ({
    slug: b.slug,
    name: b.name,
    ordersCount: b.orderIds.size,
    unitsSold: b.unitsSold,
    revenueInr: b.revenueInr,
  }));

  return { orders: enrichedOrders, categoryBreakdown };
}

function getGatewayFlags() {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const merchantUpiId = process.env.MERCHANT_UPI_ID?.trim() || '';
  const merchantName = process.env.MERCHANT_NAME?.trim() || 'KALA Fashion House';
  return {
    stripeConfigured: stripeKey.startsWith('sk_'),
    razorpayConfigured: Boolean(razorpayKeyId && razorpayKeySecret),
    razorpayKeyId: razorpayKeyId && razorpayKeySecret ? razorpayKeyId : null,
    upiConfigured: Boolean(merchantUpiId),
    merchantUpiId: merchantUpiId || null,
    merchantName,
  };
}

function getOrigin(req: Request) {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) return appUrl.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

commerceRouter.get('/payments/config', (_req, res) => {
  const flags = getGatewayFlags();
  res.json({
    onlinePaymentEnabled: true,
    currency: 'INR',
    ...flags,
    methods: [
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
      {
        id: 'cod',
        label: 'Cash on Delivery (COD)',
        description: 'Confirm your order now and pay in cash or UPI upon doorstep delivery.',
        available: true,
        instant: true,
      },
      {
        id: 'stripe',
        label: 'Stripe Checkout (Cards & Global)',
        description: 'Visa, Mastercard, Amex & international cards processed securely via Stripe.',
        available: flags.stripeConfigured,
        instant: true,
      },
      {
        id: 'razorpay',
        label: 'Razorpay (UPI, Cards & Netbanking)',
        description: 'Server-verified Razorpay checkout for Indian cards, UPI, wallets & netbanking.',
        available: flags.razorpayConfigured,
        instant: true,
      },
    ],
  });
});

async function createStripeCheckoutSession(params: {
  orderNumber: string;
  totalInr: number;
  customerEmail: string;
  origin: string;
}) {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !secretKey.startsWith('sk_')) return null;

  const body = new URLSearchParams({
    mode: 'payment',
    success_url: `${params.origin}/order-success/${params.orderNumber}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.origin}/payment/${params.orderNumber}?cancelled=1`,
    customer_email: params.customerEmail,
    client_reference_id: params.orderNumber,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'inr',
    'line_items[0][price_data][unit_amount]': String(Math.round(params.totalInr * 100)),
    'line_items[0][price_data][product_data][name]': `KALA Order ${params.orderNumber}`,
    'metadata[orderNumber]': params.orderNumber,
  });

  const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
  const data = (await resp.json()) as { id?: string; url?: string; error?: { message?: string } };
  if (!resp.ok || !data.id || !data.url) {
    throw new Error(data.error?.message || 'Unable to start Stripe Checkout session.');
  }
  return { sessionId: data.id, checkoutUrl: data.url };
}

async function createRazorpayOrder(params: { orderNumber: string; totalInr: number }) {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const resp = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(params.totalInr * 100),
      currency: 'INR',
      receipt: params.orderNumber,
      notes: { orderNumber: params.orderNumber },
    }),
  });
  const data = (await resp.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
  if (!resp.ok || !data.id) {
    throw new Error(data.error?.description || 'Unable to create Razorpay order.');
  }
  return {
    keyId,
    razorpayOrderId: data.id,
    amountPaise: data.amount ?? Math.round(params.totalInr * 100),
    currency: data.currency ?? 'INR',
  };
}

commerceRouter.post('/orders/create', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete delivery details before placing order.' });
      return;
    }

    const dbUser = req.dbUser!;
    const rawMethod = parsed.data.paymentMethod;
    const method = rawMethod === 'pay_on_delivery' || rawMethod === 'no_payment' ? 'cod' : rawMethod;
    const flags = getGatewayFlags();

    const existingOrder = await db
      .select()
      .from(orders)
      .where(and(eq(orders.idempotencyKey, parsed.data.idempotencyKey), eq(orders.userId, dbUser.id)))
      .limit(1);
    if (existingOrder[0]) {
      const [existingPayment] = await db
        .select()
        .from(payments)
        .where(eq(payments.orderId, existingOrder[0].id))
        .limit(1);
      res.json({ order: existingOrder[0], payment: existingPayment ?? null });
      return;
    }

    if (method === 'stripe' && !flags.stripeConfigured) {
      res.status(503).json({
        error: 'Stripe Checkout is not configured yet. Please add STRIPE_SECRET_KEY in Secrets or choose Direct UPI, Bank Transfer, or COD.',
      });
      return;
    }

    if (method === 'razorpay' && !flags.razorpayConfigured) {
      res.status(503).json({
        error: 'Razorpay is not configured yet. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets or choose Direct UPI, Bank Transfer, or COD.',
      });
      return;
    }

    const snapshot = await buildCartResponse(dbUser.id);
    if (snapshot.items.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    const orderNumber = `KALA-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const trackingNumber = `TRK${crypto.randomInt(10000000, 99999999)}`;
    const estDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const initialOrderStatus = method === 'cod' ? 'confirmed' : 'pending_payment';
    const initialPaymentStatus = method === 'cod' ? 'cod_pending' : 'created';
    const paymentMethodLabel =
      method === 'cod'
        ? 'Cash on Delivery'
        : method === 'upi_direct'
        ? 'Direct UPI / QR Transfer'
        : method === 'bank_transfer'
        ? 'Bank Transfer (NEFT / IMPS)'
        : method === 'stripe'
        ? 'Stripe Checkout'
        : 'Razorpay';

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderNumber,
        userId: dbUser.id,
        idempotencyKey: parsed.data.idempotencyKey,
        status: initialOrderStatus,
        subtotalInr: snapshot.subtotalInr,
        discountInr: snapshot.discountInr,
        shippingInr: snapshot.shippingInr,
        totalInr: snapshot.totalInr,
        couponCode: snapshot.coupon?.code ?? null,
        paymentMethod: method,
        shippingAddress: parsed.data.shippingAddress,
        trackingNumber,
        estimatedDelivery: estDate,
      })
      .returning();

    for (const item of snapshot.items) {
      await db.insert(orderItems).values({
        orderId: createdOrder.id,
        productId: item.productId,
        productName: item.name,
        brand: item.brand,
        imageUrl: item.image?.url ?? '',
        size: item.size,
        color: item.color,
        unitPriceInr: item.unitPriceInr,
        quantity: item.quantity,
        lineTotalInr: item.lineTotalInr,
      });
    }

    let stripeSession: { sessionId: string; checkoutUrl: string } | null = null;
    let razorpayOrder: { keyId: string; razorpayOrderId: string; amountPaise: number; currency: string } | null = null;

    if (method === 'stripe') {
      stripeSession = await createStripeCheckoutSession({
        orderNumber,
        totalInr: createdOrder.totalInr,
        customerEmail: dbUser.email,
        origin: getOrigin(req),
      });
    } else if (method === 'razorpay') {
      razorpayOrder = await createRazorpayOrder({
        orderNumber,
        totalInr: createdOrder.totalInr,
      });
    }

    const [createdPayment] = await db
      .insert(payments)
      .values({
        orderId: createdOrder.id,
        gateway: method,
        gatewayOrderId: stripeSession?.sessionId ?? razorpayOrder?.razorpayOrderId ?? null,
        amountInr: createdOrder.totalInr,
        currency: 'INR',
        status: initialPaymentStatus,
        method: paymentMethodLabel,
      })
      .returning();

    await db.delete(cartItems).where(eq(cartItems.cartId, snapshot.cartId));
    await db.update(cart).set({ couponCode: null }).where(eq(cart.id, snapshot.cartId));

    await db.insert(notifications).values({
      userId: dbUser.id,
      title:
        method === 'cod'
          ? `Order ${createdOrder.orderNumber} confirmed`
          : `Order ${createdOrder.orderNumber} awaiting payment`,
      message:
        method === 'cod'
          ? `Confirmed for ₹${createdOrder.totalInr.toLocaleString('en-IN')} with Cash on Delivery.`
          : `Complete ${paymentMethodLabel} for ₹${createdOrder.totalInr.toLocaleString('en-IN')} to confirm dispatch.`,
      category: 'order',
      linkPath: method === 'cod' ? `/track-order/${createdOrder.orderNumber}` : `/payment/${createdOrder.orderNumber}`,
    });

    res.status(201).json({
      order: createdOrder,
      payment: createdPayment,
      stripeCheckoutUrl: stripeSession?.checkoutUrl ?? null,
      razorpayOrder,
      upiDetails:
        method === 'upi_direct'
          ? {
              upiId: flags.merchantUpiId,
              merchantName: flags.merchantName,
              amountInr: createdOrder.totalInr,
              note: createdOrder.orderNumber,
            }
          : null,
    });
  } catch (error) {
    console.error('Create order failed:', error);
    const msg = error instanceof Error ? error.message : 'Could not place order.';
    res.status(500).json({ error: msg });
  }
});

// Verify Stripe Checkout Session server-side
commerceRouter.post('/payments/verify-stripe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!orderNumber || !sessionId || !secretKey?.startsWith('sk_')) {
      res.status(400).json({ error: 'Stripe verification parameters missing or unavailable.' });
      return;
    }

    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const session = (await resp.json()) as {
      id?: string;
      payment_status?: string;
      payment_intent?: string;
      metadata?: { orderNumber?: string };
    };

    if (!resp.ok || session.payment_status !== 'paid' || session.metadata?.orderNumber !== orderNumber) {
      res.status(400).json({ error: 'Stripe payment has not completed yet.' });
      return;
    }

    await db
      .update(payments)
      .set({
        status: 'captured',
        gatewayPaymentId: session.payment_intent ?? session.id ?? sessionId,
        verifiedAt: new Date(),
      })
      .where(eq(payments.orderId, order.id));
    await db
      .update(orders)
      .set({ status: 'confirmed', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    await db.insert(notifications).values({
      userId: order.userId,
      title: `Payment verified for ${order.orderNumber}`,
      message: `Your Stripe payment of ₹${order.totalInr.toLocaleString('en-IN')} succeeded. Order confirmed.`,
      category: 'payment',
      linkPath: `/track-order/${order.orderNumber}`,
    });

    res.json({ verified: true, orderNumber: order.orderNumber });
  } catch (error) {
    console.error('Stripe verify failed:', error);
    res.status(500).json({ error: 'Unable to verify Stripe payment.' });
  }
});

// Verify Razorpay Payment HMAC SHA-256 signature server-side
const razorpayVerifySchema = z.object({
  orderNumber: z.string().trim().min(4).max(60),
  razorpayOrderId: z.string().trim().min(4).max(120),
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(10).max(200),
});

commerceRouter.post('/payments/verify-razorpay', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = razorpayVerifySchema.safeParse(req.body);
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!parsed.success || !keySecret) {
      res.status(400).json({ error: 'Invalid Razorpay verification payload.' });
      return;
    }

    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, parsed.data.orderNumber), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${parsed.data.razorpayOrderId}|${parsed.data.razorpayPaymentId}`)
      .digest('hex');

    const expBuf = Buffer.from(expected, 'utf8');
    const sigBuf = Buffer.from(parsed.data.razorpaySignature, 'utf8');
    if (expBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expBuf, sigBuf)) {
      res.status(400).json({ error: 'Razorpay signature verification failed.' });
      return;
    }

    await db
      .update(payments)
      .set({
        status: 'captured',
        gatewayOrderId: parsed.data.razorpayOrderId,
        gatewayPaymentId: parsed.data.razorpayPaymentId,
        verifiedAt: new Date(),
      })
      .where(eq(payments.orderId, order.id));
    await db
      .update(orders)
      .set({ status: 'confirmed', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    await db.insert(notifications).values({
      userId: order.userId,
      title: `Payment verified for ${order.orderNumber}`,
      message: `Your Razorpay payment of ₹${order.totalInr.toLocaleString('en-IN')} succeeded. Order confirmed.`,
      category: 'payment',
      linkPath: `/track-order/${order.orderNumber}`,
    });

    res.json({ verified: true, orderNumber: order.orderNumber });
  } catch (error) {
    console.error('Razorpay verify failed:', error);
    res.status(500).json({ error: 'Unable to verify Razorpay payment.' });
  }
});

// Submit Direct UPI UTR or Bank Transfer Reference for honest Admin Verification
const referenceSchema = z.object({
  orderNumber: z.string().trim().min(4).max(60),
  referenceNumber: z.string().trim().min(6).max(64),
  method: z.enum(['upi_direct', 'bank_transfer']).default('upi_direct'),
});

commerceRouter.post('/payments/submit-reference', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = referenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid 6–64 character UTR or transaction reference number.' });
      return;
    }

    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, parsed.data.orderNumber), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    await db
      .update(payments)
      .set({
        gateway: parsed.data.method,
        method: parsed.data.method === 'upi_direct' ? 'Direct UPI / QR Transfer' : 'Bank Transfer (NEFT / IMPS)',
        gatewayPaymentId: parsed.data.referenceNumber.toUpperCase(),
        status: 'pending_verification',
      })
      .where(eq(payments.orderId, order.id));

    await db.insert(notifications).values({
      userId: order.userId,
      title: `Reference submitted for ${order.orderNumber}`,
      message: `We received reference ${parsed.data.referenceNumber.toUpperCase()}. Our team will verify and confirm shortly.`,
      category: 'payment',
      linkPath: `/orders`,
    });

    res.json({
      submitted: true,
      status: 'pending_verification',
      referenceNumber: parsed.data.referenceNumber.toUpperCase(),
    });
  } catch (error) {
    console.error('Submit payment reference failed:', error);
    res.status(500).json({ error: 'Could not submit payment reference.' });
  }
});

commerceRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'all';
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));

    const { orders: enriched, categoryBreakdown } = await enrichOrdersWithCategories(userOrders);
    const filtered =
      categoryFilter && categoryFilter !== 'all'
        ? enriched.filter((o) => o.categorySlugs.includes(categoryFilter))
        : enriched;

    res.json({ orders: filtered, categoryBreakdown });
  } catch (error) {
    console.error('Orders fetch failed:', error);
    res.status(500).json({ error: 'Could not load orders.' });
  }
});

commerceRouter.get('/orders/:orderNumber', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, req.params.orderNumber), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const [{ orders: enriched }, paymentRows] = await Promise.all([
      enrichOrdersWithCategories([order]),
      db.select().from(payments).where(eq(payments.orderId, order.id)),
    ]);
    res.json({ order: { ...enriched[0], payment: paymentRows[0] ?? null } });
  } catch (error) {
    console.error('Order lookup failed:', error);
    res.status(500).json({ error: 'Could not load order.' });
  }
});
