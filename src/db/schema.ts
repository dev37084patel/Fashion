import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    role: text('role').notNull().default('customer'), // 'customer' | 'admin'
    emailVerified: boolean('email_verified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_role_idx').on(table.role)],
);

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').default(''),
  avatarUrl: text('avatar_url').default(''),
  preferredSize: text('preferred_size').default('M'),
  preferredColors: jsonb('preferred_colors').$type<string[]>().default([]),
  styleNotes: text('style_notes').default(''),
  measurements: jsonb('measurements').$type<{
    heightCm?: number;
    weightKg?: number;
    chestCm?: number;
    waistCm?: number;
    hipsCm?: number;
    fitPreference?: 'slim' | 'regular' | 'relaxed';
  }>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').default(''),
  heroImageUrl: text('hero_image_url').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const subcategories = pgTable(
  'subcategories',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('subcategories_category_slug_idx').on(table.categoryId, table.slug),
    index('subcategories_category_idx').on(table.categoryId),
  ],
);

export const emailOtps = pgTable(
  'email_otps',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('email_otps_email_idx').on(table.email)],
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    sku: text('sku').notNull().unique(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    brand: text('brand').notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    subcategory: text('subcategory').notNull().default('Apparel'),
    description: text('description').notNull(),
    priceInr: integer('price_inr').notNull(),
    discountPriceInr: integer('discount_price_inr'),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    rating: numeric('rating', { precision: 3, scale: 2 }).notNull().default('4.70'),
    reviewCount: integer('review_count').notNull().default(0),
    availableSizes: jsonb('available_sizes').$type<string[]>().notNull().default(['S', 'M', 'L', 'XL']),
    availableColors: jsonb('available_colors').$type<string[]>().notNull().default(['Obsidian']),
    specifications: jsonb('specifications').$type<Record<string, string>>().default({}),
    occasions: jsonb('occasions').$type<string[]>().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isBestseller: boolean('is_bestseller').notNull().default(false),
    isTrending: boolean('is_trending').notNull().default(false),
    isExclusive: boolean('is_exclusive').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_price_idx').on(table.priceInr),
  ],
);

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  altText: text('alt_text').notNull().default(''),
  color: text('color').default(''),
  focalPosition: text('focal_position').default('center'),
  imageFilter: text('image_filter').default('none'),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    skuSuffix: text('sku_suffix').notNull(),
    stockQuantity: integer('stock_quantity').notNull().default(10),
    priceDeltaInr: integer('price_delta_inr').notNull().default(0),
  },
  (table) => [
    uniqueIndex('product_variants_unique_idx').on(table.productId, table.size, table.color),
  ],
);

export const cart = pgTable('cart', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  couponCode: text('coupon_code'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => cart.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    quantity: integer('quantity').notNull().default(1),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cart_items_unique_idx').on(table.cartId, table.productId, table.size, table.color),
  ],
);

export const wishlist = pgTable(
  'wishlist',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlist_unique_idx').on(table.userId, table.productId)],
);

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  line1: text('line1').notNull(),
  line2: text('line2').default(''),
  city: text('city').notNull(),
  state: text('state').notNull(),
  postalCode: text('postal_code').notNull(),
  country: text('country').notNull().default('India'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
  discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'flat'
  discountValue: integer('discount_value').notNull(),
  minOrderInr: integer('min_order_inr').notNull().default(0),
  maxDiscountInr: integer('max_discount_inr'),
  active: boolean('active').notNull().default(true),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    idempotencyKey: text('idempotency_key').unique(),
    status: text('status').notNull().default('pending_payment'),
    // pending_payment | confirmed | packed | shipped | out_for_delivery | delivered | cancelled | failed
    subtotalInr: integer('subtotal_inr').notNull(),
    discountInr: integer('discount_inr').notNull().default(0),
    shippingInr: integer('shipping_inr').notNull().default(0),
    totalInr: integer('total_inr').notNull(),
    couponCode: text('coupon_code'),
    paymentMethod: text('payment_method').notNull().default('razorpay'),
    shippingAddress: jsonb('shipping_address')
      .$type<{
        recipientName: string;
        phone: string;
        line1: string;
        line2?: string;
        city: string;
        state: string;
        postalCode: string;
        country: string;
      }>()
      .notNull(),
    trackingNumber: text('tracking_number'),
    estimatedDelivery: text('estimated_delivery'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('orders_user_idx').on(table.userId), index('orders_status_idx').on(table.status)],
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  brand: text('brand').notNull(),
  imageUrl: text('image_url').default(''),
  size: text('size').notNull(),
  color: text('color').notNull(),
  unitPriceInr: integer('unit_price_inr').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotalInr: integer('line_total_inr').notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  gateway: text('gateway').notNull().default('razorpay'),
  gatewayOrderId: text('gateway_order_id').unique(),
  gatewayPaymentId: text('gateway_payment_id').unique(),
  gatewaySignature: text('gateway_signature'),
  amountInr: integer('amount_inr').notNull(),
  currency: text('currency').notNull().default('INR'),
  status: text('status').notNull().default('created'), // created | verified | failed | pending_cod
  method: text('method').default(''),
  errorReason: text('error_reason'),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  verifiedPurchase: boolean('verified_purchase').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  category: text('category').notNull().default('order'), // order | offer | style | system
  isRead: boolean('is_read').notNull().default(false),
  linkPath: text('link_path').default('/orders'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').default(''),
  ctaLabel: text('cta_label').default('Explore Collection'),
  ctaLink: text('cta_link').default('/shop'),
  imageUrl: text('image_url').notNull(),
  placement: text('placement').notNull().default('hero'), // hero | secondary | promo
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const aiGenerations = pgTable('ai_generations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), // 'stylist' | 'outfit' | 'image' | 'tryon'
  prompt: text('prompt').notNull(),
  resultJson: jsonb('result_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  cart: one(cart, { fields: [users.id], references: [cart.userId] }),
  addresses: many(addresses),
  orders: many(orders),
  wishlist: many(wishlist),
  notifications: many(notifications),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  images: many(productImages),
  variants: many(productVariants),
  reviews: many(reviews),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  items: many(orderItems),
  payments: many(payments),
}));
