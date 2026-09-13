# 🎉 Shri Shyam Celebrations

Shri Shyam Celebrations is a modern, responsive local celebration and party-items shopping website engineered to help customers explore a diverse, curated catalog of party supplies and seamlessly enquire about items directly through WhatsApp.

The catalog is organized across three primary celebration departments:
- 🎂 **Cake Items**: Cake toppers, designer candles, decorative sparklers, and bakery accessories.
- 🎈 **Birthday & Party Items**: Theme foil balloons, metallic chrome balloon sets, LED marquee numbers, backdrops, and celebration props.
- 🍽️ **Disposable Items**: Eco-friendly palm leaf tableware, designer napkins, party cups, and paper banquet supplies.

The platform provides a consumer-facing digital storefront along with a secure, authenticated administration dashboard for real-time inventory and catalog management.

---

# ✨ Website Overview

Shri Shyam Celebrations bridges the gap between traditional local storefront browsing and modern web convenience. The system operates through two cohesive sides:

1. **Customer Storefront**: An intuitive web experience where customers can discover celebration products, search and filter across departments, inspect detailed product specifications, add multiple items to a persistent cart, and submit a clean, human-readable quotation enquiry via WhatsApp.
2. **Secure Admin Management Panel**: A protected management workspace that allows store owners to oversee catalog items, track inventory availability, update pricing, assign featured products, organize categories/subcategories, and upload product imagery.

---

# 🛍️ Customer Website Features

### 🏠 Modern Storefront
- **Celebration Visual Theme**: Immersive Dark Navy (`#071A36`), Metallic Gold (`#C99A3E`), and Celebration Pink (`#C2185B`) design palette.
- **Sticky Navigation**: Branded navigation header with real-time cart indicator badge and instant search shortcut.
- **Dynamic Hero Section**: High-priority above-the-fold banner with quick WhatsApp enquiry trigger.
- **Department Quick Paths**: Visual category cards directing shoppers to Cake Items, Birthday & Party Supplies, or Disposable Tableware.
- **Featured Products Carousel**: Dynamic showcase highlighting store-curated featured products.
- **Celebration Themes**: Curated quick shopping pathways (Kids Birthdays, Anniversaries, Cake Decorating, and Bulk Setup).
- **Store Landmark Information**: Clear physical orientation displaying store landmark (*Opposite Agarwal & Sons Grocery*).
- **Why Choose Us**: Value proposition cards highlighting genuine party supplies, friendly local assistance, and quick WhatsApp enquiries.

### 🔎 Product Search & Discovery
- **Instant Client-Side Search**: Search across product titles, descriptions, categories, and subcategories.
- **Department Filtering**: Isolate specific departments (Cake Items, Birthday & Party Items, Disposable Items).
- **Subcategory Filtering**: Deep filtering across 20 distinct subcategories with an instant "All Items" clear state.
- **Price Sorting**: Ascending and descending price sorting that places "Price on Request" products at the end without assigning misleading ₹0 values.
- **Featured Badging**: Visual highlights with featured product badges.

### 📦 Product Catalog
- **113 Total Products**: Complete inventory covering 21 Cake Items, 80 Birthday & Party Items, and 12 Disposable Items.
- **20 Curated Subcategories**: Well-defined taxonomy preventing product misclassification.
- **Transparent Pricing**: Numerical prices displayed where verified; unpriced items clearly designated as **"Price on Request"** to prevent misleading zero-cost expectations.
- **Product Attributes**: Name, descriptive details, department, subcategory, local image asset, packaging unit/specifications, and availability status.

### 🖼️ Product Details
- **Interactive Product Cards**: High-clarity imagery, availability badges, and direct "Add to Cart" triggers.
- **Detailed Product Modal**: Accessible modal popup (`role="dialog"`, `aria-modal="true"`) displaying full product descriptions, units, category breadcrumbs, and quantity selection controls.
- **Keyboard Dismissal**: Closes easily on Escape key press or backdrop tap.

### 🛒 Shopping Cart
- **Intuitive Drawer Interface**: Slide-out cart drawer with item entries and subtotal calculation.
- **Quantity Controls**: Increment and decrement buttons (strictly minimum 1) and quick row removal.
- **Persistent Storage**: Cart state is preserved in browser `localStorage`, with defensive error-handling that gracefully falls back to an empty cart if stored data is corrupted.
- **Multi-Product Aggregation**: Customers can add items from different departments into a single unified enquiry.

### 📱 WhatsApp Enquiry Workflow
- **Complete Workflow**:
  1. Customer browses products.
  2. Adds desired items and selects required quantities.
  3. Reviews item breakdown in the slide-out cart drawer.
  4. Clicks "Send Enquiry via WhatsApp".
  5. Opens WhatsApp pre-filled with an itemized message sent directly to the store.
- **Itemized WhatsApp Message Format**:
  - Store greeting.
  - Numbered list of items with quantities, units, and categories.
  - Transparent item prices and "Price on Request" indications.
  - Subtotal for verified items + count of items requiring price confirmation.
  - Landmark location reference for order pickup or delivery coordination.
- **Enquiry-Based Model**: The website is designed for product discovery and quotation generation; it does not process online transactions or online payments. Final confirmation of order details, custom requests, and payment is coordinated directly with the store via WhatsApp.

### 📱 Responsive Design
- Fully fluid layout adapting seamlessly from small smartphones to large desktop screens (tested across 320px, 375px, 414px, 1366px, 1440px, and 1920px).
- Zero horizontal layout shift or overflow at any viewport size.

---

# 🔐 Admin Panel

A secured administrative management portal accessible via `/admin`.

### 🛡️ Authentication & Protected Routes
- Powered by Supabase Authentication.
- Unauthorized route interception automatically redirects guests to `/admin/login`.
- Persistent session handling across browser tabs and page refreshes.
- Clean logout workflow invalidating local credentials.

### 📊 Admin Dashboard (`/admin`)
- **Live Catalog Statistics**:
  - Total product count (113)
  - Department breakdown (Cake Items, Birthday & Party Items, Disposable Items)
  - Stock availability counts (In Stock, Available on Order, Out of Stock)
  - "Price on Request" item count
  - Featured products tally
- **Quick Action Shortcuts**: One-click paths to add new products, manage categories, or return to the storefront.

### 🧾 Product Management (`/admin/products`, `/admin/products/new`, `/admin/products/edit/:id`)
- **Interactive Data Table**: Real-time filtering by department, subcategory, availability status, price type, and featured status.
- **Safe Product Creation & Updates**: Form with dynamic category and subcategory dropdowns, pricing controls, unit inputs, and availability toggles.
- **Null-Price Preservation**: Leaving the price empty safely stores `NULL` in the database without inventing ₹0.
- **Delete Confirmation**: Deletion requires explicit user modal confirmation to prevent accidental loss.
- **Image Management**: Support for previewing product images and uploading to Supabase Storage.

### 🗂️ Category Management (`/admin/categories`)
- Live overview of all 3 main departments and 20 subcategories.
- Real-time product counts aggregated per category.
- Orphan protection: Categories and subcategories with assigned products cannot be accidentally deleted.

---

# 🗄️ Database & Backend

The application integrates with **Supabase** for relational data persistence, authentication, and asset storage:

### Core Database Entities
- `categories`: Top-level store departments (`id`, `name`, `slug`, `description`, `image_url`).
- `subcategories`: Granular product groups (`id`, `category_id`, `name`, `slug`).
- `products`: Catalog items (`id`, `name`, `description`, `price`, `price_on_request`, `unit`, `availability`, `category_id`, `subcategory_id`, `image_url`, `is_best_seller`). In the database schema, the boolean column `is_best_seller` represents products flagged as featured items in the application.
- `admin_users`: Internal administrative record mapping.

### Storage
- `store-images`: Public Supabase Storage bucket dedicated specifically to uploaded product photos, guarded by Row Level Security policies allowing public read access and authenticated-only upload/delete access.

---

# 🛡️ Security

- **Row Level Security (RLS)**: Specifically implemented and enforced on verified catalog tables (`products`, `categories`, `subcategories`). Public anonymous traffic has read-only (`SELECT`) permissions; all mutations (`INSERT`, `UPDATE`, `DELETE`) are strictly rejected by the database engine for unauthenticated requests.
- **No Client-Side Secrets**: Only public anon keys are used in the frontend; `service_role` keys and private JWTs are strictly omitted from code and bundles.
- **Environment Isolation**: Runtime configuration is injected via `.env` which is excluded from version control via `.gitignore`. A sanitized `.env.example` is maintained for setup reference.
- **Crawler Protection**: Admin routes (`/admin/*`) are protected with `noindex, nofollow` meta tags via `SeoHead` and blocked in `robots.txt` and `sitemap.xml`.

---

# 🎨 Design & User Experience

- **Color Palette**:
  - Deep Navy: `#071A36`
  - Metallic Gold: `#C99A3E`
  - Celebration Pink: `#C2185B`
- **Accessibility & Interaction**:
  - Focus-visible outlines on interactive inputs and buttons (`:focus-visible`).
  - Dialog semantics: `role="dialog"`, `aria-modal="true"`, and Escape key dismissal on modals.
  - Motion sensitivity: Media query support for `@media (prefers-reduced-motion: reduce)`.
  - Lazy image loading with asynchronous decoding for optimized performance.

---

# ⚙️ Technology Stack

| Technology | Role in Project |
| :--- | :--- |
| **React** | Core UI library for component-driven architecture |
| **TypeScript** | Static typing across catalog models, state, and API contracts |
| **Vite** | Modern frontend build tool and development server |
| **Tailwind CSS** | Utility-first styling framework with theme tokens |
| **Supabase JS** | Database client for real-time querying, auth, and storage |
| **React Router DOM** | Client-side SPA routing and protected route guards |
| **Lucide React** | Clean, accessible vector icons for UI actions |
| **Canvas Confetti** | Celebration visual effects on user engagement |

---

# 📁 Project Structure

```
.
├── public/                     # Static assets directly served
│   ├── assets/                 # Local images & product assets
│   ├── favicon.svg             # Store favicon
│   ├── icons.svg               # SVG sprite map
│   ├── robots.txt              # Search engine crawler instructions
│   └── sitemap.xml             # Storefront XML sitemap
├── src/
│   ├── assets/                 # Bundled static icons and graphics
│   ├── components/             # Reusable UI components
│   │   ├── admin/              # Admin layouts and route guards
│   │   ├── CartDrawer.tsx      # Slide-out shopping cart & WhatsApp trigger
│   │   ├── Hero.tsx            # Above-the-fold banner section
│   │   ├── Navbar.tsx          # Store header with search & cart badge
│   │   ├── ProductCard.tsx     # Individual product display card
│   │   ├── ProductModal.tsx    # Accessible product detail modal
│   │   ├── SeoHead.tsx         # Dynamic page title and meta tags
│   │   └── ShopSection.tsx     # Catalog grid, search, filter, and sort
│   ├── context/                # Global state (CartContext, AdminAuthContext)
│   ├── data/                   # Verified catalog definitions and backups
│   ├── lib/                    # Supabase client initialization
│   ├── pages/                  # Top-level view routes
│   │   ├── admin/              # Admin Dashboard, Products, Categories, Login
│   │   ├── CustomerHome.tsx    # Customer-facing storefront
│   │   └── NotFound.tsx        # 404 fallback page
│   ├── services/               # API service layer (productService.ts)
│   ├── types/                  # TypeScript data interfaces & Supabase types
│   ├── App.tsx                 # Root application routes and layout
│   ├── index.css               # Tailwind CSS entry & custom utilities
│   └── main.tsx                # Application entrypoint
├── scripts/                    # Catalog import and migration utilities
├── supabase/                   # SQL schemas, RLS policies, and migrations
├── .env.example                # Safe environment variable placeholders
├── package.json                # Project dependencies and npm scripts
├── tsconfig.json               # TypeScript compiler configuration
├── vercel.json                 # Vercel deployment and SPA routing rewrite rules
└── vite.config.ts              # Vite configuration with Tailwind plugin
```

---

# 🚀 Getting Started

Follow these steps to run Shri Shyam Celebrations locally:

### 1. Clone the repository
```bash
git clone https://github.com/AG-BOSS/shri-shyam-celebrations.git
cd shri-shyam-celebrations
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
Create a `.env` file in the project root:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```
*(Never commit `.env` or real API keys to version control).*

### 4. Start the development server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 5. Build for production
```bash
npm run build
```

---

# ☁️ Vercel Deployment

Shri Shyam Celebrations is configured for direct deployment on **Vercel**:

- **Framework Preset**: Vite
- **Root Directory**: `./` (Leave as default repository root; do **not** specify a subdirectory)
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

### Required Environment Variables in Vercel Project Settings:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### SPA Routing & Asset Protection
The included `vercel.json` ensures client-side routing works for all URLs while strictly excluding static assets (`/assets/*`, `favicon.svg`, `robots.txt`, `sitemap.xml`) from HTML fallback rewriting.

---

# 🔎 SEO & Production Features

- **Semantic HTML5**: Structured headings, landmarks, and ARIA labels.
- **Open Graph & Twitter Cards**: Social preview metadata referencing `/assets/logo_banner.jpg`.
- **JSON-LD Schema**: Structured `Store` data containing accurate store name and landmark description.
- **Robots & Sitemap**: Allows public storefront indexing; forbids crawler indexing of `/admin/*` routes.
- **Custom 404 Page**: Branded, user-friendly fallback directing lost visitors back to the storefront.

---

# 🧪 Testing & Quality Verification

The project has passed end-to-end production readiness audits:

- ✅ **Build & Compilation**: `tsc -b && vite build` completes with 0 errors.
- ✅ **CSS Bundle Size**: Full Tailwind styling bundle generated (`~84 kB`).
- ✅ **Catalog Integrity**: 113 products verified with 0 broken images and 0 external hotlinks.
- ✅ **Customer Journey**: 13 automated checks passed (navigation, filtering, modal, drawer, persistence).
- ✅ **Cart Flow**: 16 automated checks passed (multi-item batching, quantity limits, WhatsApp encoding).
- ✅ **Admin Management**: 15 automated checks passed (dashboard metrics, CRUD, RLS protection).
- ✅ **SEO & Polish**: 35 automated checks passed (meta tags, robots, sitemap, accessibility, code splitting).

---

# 📊 Current Catalog Statistics

| Department | Products |
| :--- | :---: |
| 🎂 Cake Items | 21 |
| 🎈 Birthday & Party Items | 80 |
| 🍽️ Disposable Items | 12 |
| **Total Catalog** | **113** |

### Inventory Status Breakdown
- **Verified Numeric Prices**: 39 items
- **Price on Request**: 74 items
- **In Stock**: 37 items
- **Available on Order**: 76 items
- **Out of Stock**: 0 items

---

# 📍 Store Information

- **Business Name**: Shri Shyam Celebrations
- **Store Landmark**: Opposite Agarwal & Sons Grocery
- **Customer Channel**: Direct WhatsApp Quotations & Order Enquiries

---

# 📞 Customer Enquiries

Customer enquiries are initiated through WhatsApp. When a shopper finalizes their selection in the cart drawer, the application formats an itemized quotation request. This eliminates the barrier of complicated checkout forms while allowing store staff to confirm customized quantities, theme colors, and immediate availability directly with the customer.

---

# 🔄 Website Flow

```
CUSTOMER FLOW:
Storefront Visitor
  └─► Homepage (Hero & Departments)
        └─► Search & Filter Catalog
              └─► Inspect Product Modal
                    └─► Add Items to Cart
                          └─► Review Cart Drawer
                                └─► Send WhatsApp Quotation Enquiry
                                      └─► Finalize Order with Store Staff

ADMINISTRATIVE FLOW:
Store Administrator
  └─► /admin/login (Supabase Auth)
        └─► Admin Dashboard (Real-time Metrics)
              ├─► Product Management (Create / Edit / Toggle Featured / Delete)
              └─► Category Management (Inspect Department Counts)
                    └─► Updates Immediately Reflected on Storefront
```

---

# 🌟 Key Highlights

- 🛍️ **113-Product Catalog**: Curated across cakes, party supplies, and disposables.
- 📱 **WhatsApp Quotation Enquiry**: Multi-item cart to instant WhatsApp quotation.
- 🎨 **Celebration Aesthetics**: Premium Dark Navy, Gold, and Pink styling.
- ⚡ **High Performance**: Fast Vite build, lazy-loaded local images, and zero external hotlink delays.
- 🔐 **Secure Admin**: Supabase Auth and Row Level Security guarding catalog data.
- 🚀 **Vercel-Ready**: Clean SPA routing, TypeScript-verified, and production-tested.

---

# 📌 Project Status

**Production-Ready for Vercel Deployment.** All catalog items, cart workflows, administrative CRUD interfaces, and security policies have been verified.
