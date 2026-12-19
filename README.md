# Wholesale CRM

A production-ready Wholesale Business Management CRM built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn UI**, and **Google Sheets** as the primary database.

Designed for a single wholesale business administrator to manage daily purchases, sales, and expenses in **INR (₹)** using the **Asia/Kolkata (IST)** timezone.

---

## Features

- **Dashboard Analytics**:
  - Dynamic summary cards: Total Sales, Total Purchases, Total Expenses, Trading Difference (`Sales - Purchases`), Total Sales PCS, and Total Purchase PCS.
  - Financial Summary with Cash-style Surplus (`Sales - Purchases - Expenses`) and average sale/purchase rates.
  - Date filters: Today, Yesterday, This Week, This Month, This Year, and Custom Date Range.
  - Interactive Recharts visualizations: Daily Bar Chart, Weekly Trend, Monthly Comparison, Yearly Performance, Expense Breakdown by Category, and Expense Trend.
  - Recent Purchases, Sales, and Expenses overview.
- **Purchase & Sales Management**:
  - Add, edit, and soft-delete entries with confirmation dialogs.
  - Live auto-calculation (`Rate × PCS = Total Amount`).
  - Product Name autocomplete suggestions (whitespace-normalized, case-insensitive matching, free-text entry always allowed).
  - Search, product filter, date range filter, sorting, pagination, and Excel/PDF export.
- **Expense Management**:
  - Track daily expenses by category (Transport, Labour, Rent, Electricity, Packaging, Food, Miscellaneous — customizable in Settings).
  - Filter by date range, category, and search query; export to Excel/PDF.
- **Reports Module**:
  - Daily, Weekly, Monthly, Yearly, and Custom Date Range reports.
  - Detailed Purchase, Sales, Expense, and Daily Summary tables.
  - Export full report to Excel (`.xlsx`), PDF (`.pdf`), or Print.
- **Google Sheets Database & Audit Trail**:
  - Auto-initializes missing tabs (`Purchases`, `Sales`, `Expenses`, `Settings`, `Audit_Log`) and headers.
  - UUID primary keys, ISO dates (`YYYY-MM-DD`), soft deletes (`is_deleted`), serialized server-side writes, and full `Audit_Log` tracking.
- **Security**:
  - Single-admin authentication with `bcryptjs` password hashing, HMAC-SHA256 HTTP-only session cookies, route protection (`src/proxy.ts`), API auth guards, CSRF origin checks, and login rate limiting.

---

## Google Sheets Setup

1. Create a Google Cloud Project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Sheets API**.
3. Create a **Service Account** and download its JSON key file.
4. Create a new Google Spreadsheet named `Wholesale_CRM_Database`.
5. Share the spreadsheet as **Editor** with the Service Account's `client_email` (e.g., `wholesale-crm@your-project.iam.gserviceaccount.com`).
6. Copy the Spreadsheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
7. Do **not** manually create the tabs—the application automatically creates `Purchases`, `Sales`, `Expenses`, `Settings`, and `Audit_Log` with their exact headers on first request.

---

## Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Generate a bcrypt hash for your admin password:

```bash
node -e "const b=require('bcryptjs'); console.log(b.hashSync('YourStrongPassword', 10))"
```

Fill in `.env.local`:

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=$2b$10$...
SESSION_SECRET=your-long-random-secret-at-least-32-characters

GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_SHEETS_SPREADSHEET_ID=your-spreadsheet-id
```

---

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in at `/login`.

---

## Testing & Verification

```bash
# TypeScript check
npx tsc --noEmit

# Run unit & integration tests (Vitest)
npm test

# Production build
npm run build

# Lint
npm run lint
```

---

## Deployment

1. Deploy to **Vercel** (or any Node.js hosting platform).
2. Add all environment variables from `.env.example` in your hosting provider's dashboard.
3. Ensure `GOOGLE_PRIVATE_KEY` preserves `\n` newline escapes.
4. Run `npm run build` and `npm start`.
