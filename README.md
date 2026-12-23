# Wholesale CRM — Frontend

Modern **Wholesale Business Management & Accounting CRM** built with **Next.js 16**, **React 19**, **Tailwind CSS 4**, and **Recharts**, supporting both **PostgreSQL (via NestJS Backend)** and **Google Sheets** fallback.

---

## Key Features

- **Multi-Shop Management**: Switch between `All Shops` or individual shops with custom per-shop branding (Business Name, Logo, Address, Multiple Mobile Numbers, Expense Categories).
- **Purchases & Sales**:
  - Bidirectional Rate × PCS ↔ Total Amount calculation.
  - Real-time shop **Balance PCS** tracking and oversell prevention.
  - **Advance Payment** detection & confirmation when paying extra above payable, plus automatic advance deduction on future bills.
- **Customers & Buyers Ledger**:
  - Live **Balance Due** and **Advance Balance** badges, filters (`With Balance Due`, `With Advance`, `Settled`), and full running-balance ledger history.
  - Auto-synced with Sale/Purchase edits and deletes.
- **Professional PDF & Excel Exports**:
  - Branded **Sales Invoices**, **Purchase Bills**, **Reports**, **Expenses**, and **Savings** PDFs with business **Logo**, **Header**, **Address**, **Multiple Mobile Numbers**, and **Footer**.
- **One-Click WhatsApp Sharing**:
  - Send formatted **Sales Invoices**, **Purchase Bills**, and **Account Balance Reminders** directly to Customer/Buyer WhatsApp numbers.
- **Expenses, Bank Savings, Dashboard & Reports**:
  - Daily/weekly/monthly analytics charts, date-range filtering, and financial summaries.

---

## 1. Environment Variables (`.env`)

Copy `.env.example` to `.env`:

```env
# Admin Login
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your_secure_password
SESSION_SECRET=your_long_random_secret

# NestJS + PostgreSQL Backend (Recommended for Production)
BACKEND_API_URL=http://127.0.0.1:4000
BACKEND_API_KEY=

# Optional Google Sheets Fallback (used only if BACKEND_API_URL is empty)
GOOGLE_SHEETS_SPREADSHEET_ID=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_PRIVATE_KEY=
```

---

## 2. Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## 3. Hostinger hPanel / Production Deployment

1. **Deploy `wholesale-crm-backend` first** and note its URL (e.g. `https://api.yourdomain.com` or `http://127.0.0.1:4000` if hosted on the same VPS/Hostinger server).
2. **Create Node.js App** in Hostinger hPanel (Node 20+):
   - **Build command**: `npm install && npm run build`
   - **Start command**: `npm run start`
3. **Set Environment Variables** in hPanel (or Vercel):
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`
   - `BACKEND_API_URL` (pointing to your deployed NestJS backend)
   - `BACKEND_API_KEY` (matching the backend's `BACKEND_API_KEY`)
4. **Verify**: Log in at `https://yourdomain.com` and check **Settings** and **Dashboard** to confirm live PostgreSQL connectivity.
