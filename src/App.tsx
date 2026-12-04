import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { CustomerAuthProvider } from './context/CustomerAuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { LanguageProvider } from './context/LanguageContext';
import { ProtectedRoute } from './components/admin/ProtectedRoute';
import { CustomerHome } from './pages/CustomerHome';
import { Login } from './pages/Login';
import { Account } from './pages/Account';
import { NotFound } from './pages/NotFound';
import { PolicyPage } from './pages/PolicyPage';
import { ResetPassword } from './pages/ResetPassword';
import { ProductDetail } from './pages/ProductDetail';
import { FestivalPage } from './pages/FestivalPage';

// Code-split admin components to keep the customer-facing bundle fast & lightweight
const AdminLogin = lazy(() =>
  import('./pages/admin/AdminLogin').then((m) => ({ default: m.AdminLogin }))
);
const AdminLayout = lazy(() =>
  import('./components/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminProductsList = lazy(() =>
  import('./pages/admin/AdminProductsList').then((m) => ({ default: m.AdminProductsList }))
);
const AdminProductForm = lazy(() =>
  import('./pages/admin/AdminProductForm').then((m) => ({ default: m.AdminProductForm }))
);
const AdminCategories = lazy(() =>
  import('./pages/admin/AdminCategories').then((m) => ({ default: m.AdminCategories }))
);
const AdminOrders = lazy(() =>
  import('./pages/admin/AdminOrders').then((m) => ({ default: m.AdminOrders }))
);
const AdminReviews = lazy(() =>
  import('./pages/admin/AdminReviews').then((m) => ({ default: m.AdminReviews }))
);
const AdminSettings = lazy(() =>
  import('./pages/admin/AdminSettings').then((m) => ({ default: m.AdminSettings }))
);
const AdminBulkEditor = lazy(() =>
  import('./pages/admin/AdminBulkEditor').then((m) => ({ default: m.AdminBulkEditor }))
);
const AdminCarts = lazy(() =>
  import('./pages/admin/AdminCarts').then((m) => ({ default: m.AdminCarts }))
);
const AdminLoyalty = lazy(() =>
  import('./pages/admin/AdminLoyalty').then((m) => ({ default: m.AdminLoyalty }))
);

const AdminLoadingFallback = () => (
  <div className="min-h-screen bg-[#071A36] text-white flex flex-col items-center justify-center p-4">
    <div className="w-10 h-10 border-2 border-[#C99A3E]/20 border-t-[#C99A3E] rounded-full animate-spin mb-3" />
    <span className="text-xs font-semibold uppercase tracking-widest text-[#C99A3E]">
      Loading Store Management...
    </span>
  </div>
);

export function App() {
  return (
    <LanguageProvider>
    <AdminAuthProvider>
      <CustomerAuthProvider>
      <CartProvider>
      <WishlistProvider>
        <BrowserRouter>
          <Routes>
            {/* 1. Public Customer Storefront (Instant direct bundle) */}
            <Route path="/" element={<CustomerHome />} />
            <Route path="/login" element={<Login />} />
            <Route path="/account" element={<Account />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/festival/:slug" element={<FestivalPage />} />
            <Route path="/privacy" element={<PolicyPage variant="privacy" />} />
            <Route path="/terms" element={<PolicyPage variant="terms" />} />
            <Route path="/refund" element={<PolicyPage variant="refund" />} />
            <Route path="/delivery" element={<PolicyPage variant="delivery" />} />

            {/* 2. Admin Authentication (Code-split on demand) */}
            <Route
              path="/admin/login"
              element={
                <Suspense fallback={<AdminLoadingFallback />}>
                  <AdminLogin />
                </Suspense>
              }
            />

            {/* 3. Protected Admin Panel (Code-split on demand) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminLayout />
                  </Suspense>
                </ProtectedRoute>
              }
            >
              {/* Dashboard Home */}
              <Route index element={<AdminDashboard />} />

              {/* Product Management */}
              <Route path="products" element={<AdminProductsList />} />
              <Route path="products/new" element={<AdminProductForm mode="create" />} />
              <Route path="products/edit/:id" element={<AdminProductForm mode="edit" />} />

              {/* Category & Subcategory Management */}
              <Route path="categories" element={<AdminCategories />} />

              {/* Orders */}
              <Route
                path="orders"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminOrders />
                  </Suspense>
                }
              />

              {/* Review moderation */}
              <Route
                path="reviews"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminReviews />
                  </Suspense>
                }
              />

              {/* Store settings (offers banner) */}
              <Route
                path="settings"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminSettings />
                  </Suspense>
                }
              />

              <Route
                path="bulk"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminBulkEditor />
                  </Suspense>
                }
              />
              <Route
                path="loyalty"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminLoyalty />
                  </Suspense>
                }
              />
              <Route
                path="carts"
                element={
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminCarts />
                  </Suspense>
                }
              />

              {/* Fallback inside admin */}
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>

            {/* 4. Customer-Friendly 404 Not Found Handling */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </WishlistProvider>
      </CartProvider>
      </CustomerAuthProvider>
    </AdminAuthProvider>
    </LanguageProvider>
  );
}

export default App;
