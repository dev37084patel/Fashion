export interface ProductImage {
  id: number;
  productId: number;
  url: string;
  altText: string;
  color?: string | null;
  focalPosition?: string | null;
  imageFilter?: string | null;
  sortOrder: number;
}

export interface Product {
  id: number;
  sku: string;
  slug: string;
  name: string;
  brand: string;
  categoryId: number;
  category: { id: number; slug: string; name: string } | null;
  subcategory: string;
  description: string;
  priceInr: number;
  discountPriceInr: number | null;
  stockQuantity: number;
  rating: number;
  reviewCount: number;
  availableSizes: string[];
  availableColors: string[];
  specifications: Record<string, string> | null;
  occasions: string[] | null;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestseller: boolean;
  isTrending: boolean;
  isExclusive: boolean;
  images: ProductImage[];
  primaryImage: ProductImage | null;
}

export interface Subcategory {
  id: number;
  categoryId: number;
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  productCount?: number;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  heroImageUrl?: string | null;
  heroImage?: string | null;
  sortOrder: number;
  productCount?: number;
  subcategories?: Subcategory[];
}

export interface CartItem {
  id: number;
  productId: number;
  slug: string;
  name: string;
  brand: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceInr: number;
  originalPriceInr: number;
  lineTotalInr: number;
  stockQuantity: number;
  image: ProductImage | null;
}

export interface CouponSummary {
  code: string;
  description: string;
  discountType: string;
  discountValue: number;
  minOrderInr: number;
}

export interface CartState {
  items: CartItem[];
  coupon: CouponSummary | null;
  subtotalInr: number;
  discountInr: number;
  shippingInr: number;
  totalInr: number;
  itemCount: number;
}

export interface UserAccount {
  id: number;
  uid: string;
  email: string;
  role: 'customer' | 'admin' | string;
  emailVerified: boolean;
}

export interface UserProfile {
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  preferredSize: string | null;
  preferredColors: string[] | null;
  styleNotes: string | null;
  measurements?: {
    heightCm?: number;
    weightKg?: number;
    chestCm?: number;
    waistCm?: number;
    hipsCm?: number;
    fitPreference?: 'slim' | 'regular' | 'relaxed';
  } | null;
}

export interface Address {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface Review {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface OrderItemRecord {
  id: number;
  productId: number | null;
  productName: string;
  brand: string;
  imageUrl: string | null;
  size: string;
  color: string;
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
  categorySlug?: string;
  categoryName?: string;
}

export interface CategoryOrderBreakdown {
  slug: string;
  name: string;
  ordersCount: number;
  unitsSold: number;
  revenueInr: number;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  status: string;
  subtotalInr: number;
  discountInr: number;
  shippingInr: number;
  totalInr: number;
  couponCode: string | null;
  paymentMethod: string;
  shippingAddress: {
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  trackingNumber: string | null;
  estimatedDelivery: string | null;
  createdAt: string;
  items?: OrderItemRecord[];
  categorySlugs?: string[];
  payment?: {
    status: string;
    gateway: string;
    gatewayOrderId: string | null;
    gatewayPaymentId: string | null;
  } | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  linkPath: string | null;
  createdAt: string;
}
