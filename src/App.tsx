/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext.tsx';
import { Layout } from './components/Layout.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ProductListingPage, SearchPage } from './pages/CatalogPages.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ForgotPasswordPage, LoginPage, RegisterPage, VerifyEmailPage } from './pages/AuthPages.tsx';
import { AiStylistPage, VirtualTryOnPage } from './pages/AiPages.tsx';
import { CartPage, CheckoutPage, OrderReviewPage, OrderSuccessPage, PaymentPage, WishlistPage } from './pages/CommercePages.tsx';
import {
  AboutPage,
  AddressesPage,
  ContactPage,
  NotificationsPage,
  OffersPage,
  OrdersPage,
  ProfilePage,
  TrackOrderPage,
} from './pages/AccountPages.tsx';
import { ReturnsPolicyPage, SiteDirectoryPage, SizeGuidePage } from './pages/InfoPages.tsx';
import { AdminCategoriesPage, AdminCategoryOrdersPage, AdminDashboardPage, AdminProductsPage } from './pages/AdminPages.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <ScrollToTop />
        <Layout>
          <Routes>
            {/* 1. Home */}
            <Route path="/" element={<HomePage />} />

            {/* 2–5. Authentication */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />

            {/* 6–11. Collections & Listing */}
            <Route path="/men" element={<ProductListingPage category="men" />} />
            <Route path="/women" element={<ProductListingPage category="women" />} />
            <Route path="/kids" element={<ProductListingPage category="kids" />} />
            <Route path="/footwear" element={<ProductListingPage category="footwear" />} />
            <Route path="/accessories" element={<ProductListingPage category="accessories" />} />
            <Route path="/watches" element={<ProductListingPage category="watches" />} />
            <Route path="/shop" element={<ProductListingPage category="all" />} />

            {/* 12–13. Product Details & Search */}
            <Route path="/products/:slug" element={<ProductDetailPage />} />
            <Route path="/search" element={<SearchPage />} />

            {/* 14–15. AI Features */}
            <Route path="/ai-stylist" element={<AiStylistPage />} />
            <Route path="/virtual-try-on" element={<VirtualTryOnPage />} />

            {/* 16–20. Commerce & Multi-Method Payment Gateway Flow */}
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/payment" element={<PaymentPage />} />
            <Route path="/payment/:orderNumber" element={<PaymentPage />} />
            <Route path="/order-review" element={<OrderReviewPage />} />
            <Route path="/order-success/:orderNumber" element={<OrderSuccessPage />} />

            {/* 21–30. Account, Info & Editorial */}
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/track-order" element={<TrackOrderPage />} />
            <Route path="/track-order/:orderNumber" element={<TrackOrderPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/addresses" element={<AddressesPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/offers" element={<OffersPage />} />
            <Route path="/size-guide" element={<SizeGuidePage />} />
            <Route path="/returns" element={<ReturnsPolicyPage />} />
            <Route path="/pages" element={<SiteDirectoryPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />

            {/* 31–34. Admin Studio */}
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/orders" element={<AdminCategoryOrdersPage />} />
            <Route path="/admin/categories" element={<AdminCategoriesPage />} />
            <Route path="/admin/products" element={<AdminProductsPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </StoreProvider>
    </BrowserRouter>
  );
}
