import crypto from 'crypto';
import { Router, type Request } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  addresses,
  cart,
  cartItems,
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

// Orders & Multi-Method Payment Gateway (Stripe Checkout, Direct UPI / QR, Bank Transfer, COD)
const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(80),
  paymentMethod: z.enum(['stripe', 'upi_direct', 'bank_transfer', 'cod']).default('upi_direct'),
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

function getPaymentGatewayConfig() {
  const stripeSecret = process.env['STRIPE_SECRET_KEY']?.trim() || '';
  const upiId = process.env['MERCHANT_UPI_ID']?.trim() || 'kala.atelier@upi';
  const merchantName = process.env['MERCHANT_NAME']?.trim() || 'KALA Atelier';
  return {
    stripeConfigured: Boolean(stripeSecret && stripeSecret.startsWith('sk_')),
    stripeSecret,
    upiId,
    merchantName,
    bankDetails: {
      accountName: merchantName,
      bankName: 'HDFC Bank — Mumbai Fort Branch',
      accountNumber: 'Configure MERCHANT_BANK_DETAILS in Settings',
      ifsc: 'HDFC0000060',
    },
  };
}

commerceRouter.get('/payments/config', (_req, res) => {
  const cfg = getPaymentGatewayConfig();
  res.json({
    methods: [
      { id: 'cod', label: 'Cash on Delivery', enabled: true, instant: true },
      { id: 'upi_direct', label: 'UPI / QR Transfer', enabled: true, instant: false },
      { id: 'bank_transfer', label: 'Bank Transfer (NEFT / IMPS)', enabled: true, instant: false },
      { id: 'stripe', label: 'Stripe Cards & Wallets', enabled: cfg.stripeConfigured, instant: true },
    ],
    stripeConfigured: cfg.stripeConfigured,
    upiId: cfg.upiId,
    merchantName: cfg.merchantName,
    bankDetails: cfg.bankDetails,
    currency: 'INR',
  });
});

commerceRouter.post('/orders/create', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete delivery details before placing order.' });
      return;
    }

    const dbUser = req.dbUser!;
    const cfg = getPaymentGatewayConfig();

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
      res.json({
        order: existingOrder[0],
        payment: existingPayment ?? null,
        stripeConfigured: cfg.stripeConfigured,
        upiLink: `upi://pay?pa=${encodeURIComponent(cfg.upiId)}&pn=${encodeURIComponent(cfg.merchantName)}&am=${existingOrder[0].totalInr}&cu=INR&tn=${encodeURIComponent(existingOrder[0].orderNumber)}`,
        upiId: cfg.upiId,
        merchantName: cfg.merchantName,
      });
      return;
    }

    const snapshot = await buildCartResponse(dbUser.id);
    if (snapshot.items.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    const isCod = parsed.data.paymentMethod === 'cod';
    const isStripe = parsed.data.paymentMethod === 'stripe';

    if (isStripe && !cfg.stripeConfigured) {
      res.status(503).json({
        error: 'Stripe card checkout requires STRIPE_SECRET_KEY in Settings > Secrets. Please choose UPI / QR Transfer, Bank Transfer, or Cash on Delivery.',
      });
      return;
    }

    const orderNumber = `KALA-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const trackingNumber = `TRK${crypto.randomInt(10000000, 99999999)}`;
    const estDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderNumber,
        userId: dbUser.id,
        idempotencyKey: parsed.data.idempotencyKey,
        status: isCod ? 'confirmed' : 'pending_payment',
        subtotalInr: snapshot.subtotalInr,
        discountInr: snapshot.discountInr,
        shippingInr: snapshot.shippingInr,
        totalInr: snapshot.totalInr,
        couponCode: snapshot.coupon?.code ?? null,
        paymentMethod: parsed.data.paymentMethod,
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

    let stripeCheckoutUrl: string | null = null;
    let gatewayOrderId: string | null = null;

    if (isStripe && cfg.stripeConfigured) {
      const origin = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
      const params = new URLSearchParams();
      params.append('mode', 'payment');
      params.append('success_url', `${origin}/payment?stripe_session_id={CHECKOUT_SESSION_ID}&order=${encodeURIComponent(createdOrder.orderNumber)}`);
      params.append('cancel_url', `${origin}/checkout`);
      params.append('client_reference_id', String(createdOrder.id));
      params.append('customer_email', dbUser.email);
      params.append('line_items[0][price_data][currency]', 'inr');
      params.append('line_items[0][price_data][unit_amount]', String(createdOrder.totalInr * 100));
      params.append('line_items[0][price_data][product_data][name]', `KALA Atelier Order ${createdOrder.orderNumber}`);
      params.append('line_items[0][quantity]', '1');

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.stripeSecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      if (!stripeRes.ok) {
        const errBody = await stripeRes.text();
        console.error('Stripe session creation failed:', errBody);
        await db.update(orders).set({ status: 'failed' }).where(eq(orders.id, createdOrder.id));
        res.status(502).json({ error: 'Stripe Checkout could not be created. Check STRIPE_SECRET_KEY in Settings > Secrets.' });
        return;
      }
      const session = (await stripeRes.json()) as { id: string; url?: string };
      gatewayOrderId = session.id;
      stripeCheckoutUrl = session.url ?? null;
    }

    const [createdPayment] = await db
      .insert(payments)
      .values({
        orderId: createdOrder.id,
        gateway: parsed.data.paymentMethod,
        gatewayOrderId,
        amountInr: createdOrder.totalInr,
        currency: 'INR',
        status: isCod ? 'pending_cod' : 'created',
        method: parsed.data.paymentMethod,
      })
      .returning();

    if (isCod) {
      await db.delete(cartItems).where(eq(cartItems.cartId, snapshot.cartId));
      await db.update(cart).set({ couponCode: null }).where(eq(cart.id, snapshot.cartId));
      await db.insert(notifications).values({
        userId: dbUser.id,
        title: `Order ${createdOrder.orderNumber} confirmed`,
        message: `Cash on Delivery order for ₹${createdOrder.totalInr.toLocaleString('en-IN')} is confirmed and preparing dispatch.`,
        category: 'order',
        linkPath: `/track-order/${createdOrder.orderNumber}`,
      });
    }

    const upiLink = `upi://pay?pa=${encodeURIComponent(cfg.upiId)}&pn=${encodeURIComponent(cfg.merchantName)}&am=${createdOrder.totalInr}&cu=INR&tn=${encodeURIComponent(createdOrder.orderNumber)}`;

    res.status(201).json({
      order: createdOrder,
      payment: createdPayment,
      stripeCheckoutUrl,
      stripeConfigured: cfg.stripeConfigured,
      upiLink,
      upiId: cfg.upiId,
      merchantName: cfg.merchantName,
      bankDetails: cfg.bankDetails,
    });
  } catch (error) {
    console.error('Create order failed:', error);
    res.status(500).json({ error: 'Could not create order.' });
  }
});

// Submit customer UTR / transaction reference for Direct UPI or Bank Transfer
const submitReferenceSchema = z.object({
  orderId: z.number().int().positive(),
  referenceId: z.string().trim().min(6).max(80),
  payerNote: z.string().trim().max(120).optional().default(''),
});

commerceRouter.post('/payments/submit-reference', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = submitReferenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid 6+ character UPI UTR or bank reference number.' });
      return;
    }
    const dbUser = req.dbUser!;
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, parsed.data.orderId), eq(orders.userId, dbUser.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .limit(1);
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    await db
      .update(payments)
      .set({
        gatewayPaymentId: parsed.data.referenceId,
        status: 'pending_verification',
        method: parsed.data.payerNote ? `${payment.gateway} (${parsed.data.payerNote})` : payment.gateway,
      })
      .where(eq(payments.id, payment.id));

    await db
      .update(orders)
      .set({ status: 'pending_payment', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    const userCart = await getOrCreateCart(dbUser.id);
    await db.delete(cartItems).where(eq(cartItems.cartId, userCart.id));
    await db.update(cart).set({ couponCode: null }).where(eq(cart.id, userCart.id));

    await db.insert(notifications).values({
      userId: dbUser.id,
      title: `Payment reference submitted for ${order.orderNumber}`,
      message: `Reference ${parsed.data.referenceId} is queued for verification by our accounts desk.`,
      category: 'order',
      linkPath: `/track-order/${order.orderNumber}`,
    });

    res.json({ submitted: true, orderNumber: order.orderNumber, status: 'pending_verification' });
  } catch (error) {
    console.error('Submit reference error:', error);
    res.status(500).json({ error: 'Could not submit payment reference.' });
  }
});

// Verify Stripe Checkout Session callback strictly server-side
commerceRouter.post('/payments/verify-stripe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    if (!sessionId || !orderNumber) {
      res.status(400).json({ error: 'Missing Stripe session or order reference.' });
      return;
    }
    const cfg = getPaymentGatewayConfig();
    if (!cfg.stripeConfigured) {
      res.status(503).json({ error: 'Stripe is not configured on the server.' });
      return;
    }
    const dbUser = req.dbUser!;
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, dbUser.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${cfg.stripeSecret}` },
    });
    if (!stripeRes.ok) {
      res.status(400).json({ error: 'Could not verify Stripe session.' });
      return;
    }
    const session = (await stripeRes.json()) as { payment_status?: string; payment_intent?: string };
    if (session.payment_status !== 'paid') {
      res.status(400).json({ error: 'Payment has not completed yet.' });
      return;
    }
    await db
      .update(payments)
      .set({
        status: 'verified',
        gatewayPaymentId: session.payment_intent ?? sessionId,
        verifiedAt: new Date(),
      })
      .where(eq(payments.orderId, order.id));
    await db
      .update(orders)
      .set({ status: 'confirmed', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    const userCart = await getOrCreateCart(dbUser.id);
    await db.delete(cartItems).where(eq(cartItems.cartId, userCart.id));
    await db.update(cart).set({ couponCode: null }).where(eq(cart.id, userCart.id));

    res.json({ verified: true, orderNumber: order.orderNumber });
  } catch (error) {
    console.error('Stripe verify error:', error);
    res.status(500).json({ error: 'Stripe verification failed.' });
  }
});

commerceRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));
    if (userOrders.length === 0) {
      res.json({ orders: [] });
      return;
    }
    const items = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, userOrders.map((o) => o.id)));
    const itemMap = new Map<number, Array<typeof orderItems.$inferSelect>>();
    for (const item of items) {
      const arr = itemMap.get(item.orderId) ?? [];
      arr.push(item);
      itemMap.set(item.orderId, arr);
    }
    res.json({
      orders: userOrders.map((o) => ({ ...o, items: itemMap.get(o.id) ?? [] })),
    });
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
    const [items, paymentRows] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db.select().from(payments).where(eq(payments.orderId, order.id)),
    ]);
    res.json({ order: { ...order, items, payment: paymentRows[0] ?? null } });
  } catch (error) {
    console.error('Order lookup failed:', error);
    res.status(500).json({ error: 'Could not load order.' });
  }
});
