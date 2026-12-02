# Kalai Tuition Center – Management PWA

Mobile-first web application (React + Vite + Tailwind CSS + Vite PWA) backed by a Node.js + Express REST API with strict server-side Role-Based Access Control (RBAC).

## Quick Start

```bash
# 1. Install dependencies (already done if cloned/built)
npm install
npm --prefix server install
npm --prefix client install

# 2. Start both API (http://localhost:4000) and Web PWA (http://localhost:5173)
npm run dev
```

On first boot, `server/data/kalai-db.json` is automatically seeded with sample batches, students, attendance history, fees, daily points, black marks, and weekly tests. To re-seed manually:

```bash
npm run seed
```

### Default Login Credentials
| Role | Username | Password | Access |
|---|---|---|---|
| **Super Admin** | `kalai_owner` | `Kalai@2026` | Full access (all batches, students, fees, points, black marks, weekly tests, admins, reports, settings) |
| **Normal Admin** | `staff1` | `Staff@123` | Attendance & student registration form only (all other routes return `403 Forbidden`) |
| **Student** | `KAL-S-0001` | `Student@123` | Read-only Student Dashboard (own attendance, fee status, points, black marks & weekly test marks) |

## Key Features Implemented (PRD v1.0)
- **360px Mobile-First PWA**: 48px+ touch targets, light/dark mode, bottom navigation bar, skeleton loaders, installable via `vite-plugin-pwa`.
- **Auth & Security**: `bcryptjs` password hashing, JWT access + refresh tokens, inactivity auto-logout, 5-failed-attempt 10-minute login lockout, server-side RBAC (`403 Forbidden` for Normal Admin on non-attendance endpoints).
- **Daily Attendance**: One-tap `P / A / L`, "Mark All Present", duplicate prevention via upsert on `(date, studentId)`, suspended students greyed out and skipped, past-date rule configurable in Settings, monthly calendar & batch attendance %, WhatsApp/call absent notice.
- **Student Registration**: Step-by-step wizard for Spoken English (`Reading`, `Spoken`, `Advance`) and `Normal Tuition`, auto-generated IDs (`KAL-S-0001` / `KAL-N-0001`, editable by Super Admin), DOB auto-age, camera/gallery photo upload, strict minimal confirmation for Normal Admin.
- **Fees & Receipts**: Instalment/partial payments, auto-calculated balance (`Paid` / `Partial` / `Not Paid`), Pending Fees list sorted by highest due, printable/shareable PNG & PDF receipt + WhatsApp reminder.
- **Daily Points & Weekly Tests**: Separate Performance (`0–10`) and Discipline (`-5 to +5`) points with leaderboard & Star of the Week; Weekly test creation, `AB` absent entry, auto-rank/class average, 8-week Recharts progress chart, PDF/Excel-CSV/PNG exports.
- **Discipline & Black Marks**: Configurable thresholds (default: 3 = yellow warning, 5 = red alert, >5 = automatic suspension), Super Admin revoke & reinstate with audit trail, term reset.

## Connecting Google Sheets & Cloudinary (Production)

### Option A: Google Apps Script Web App Bridge (No Service Account Required)
1. Open your Google Spreadsheet and go to **Extensions → Apps Script**.
2. Paste [server/google-apps-script/Code.gs](server/google-apps-script/Code.gs) into `Code.gs` and Save.
3. Click **Deploy → Manage deployments → Edit → New version → Deploy** (Execute as: Me, Access: Anyone).
4. Set in `.env`:
   - `STORAGE_DRIVER=auto` (or `apps_script`)
   - `GOOGLE_SHEETS_ID=<your spreadsheet id>`
   - `GOOGLE_APPS_SCRIPT_URL=<your /exec url>`
5. Optionally migrate existing local data to your Google Sheet via **Settings → Sync Local to Sheet** or `npm run sync:sheets`.

### Option B: Google Sheets API v4 Service Account
Set `STORAGE_DRIVER=sheets`, `GOOGLE_SHEETS_ID=...`, `GOOGLE_SERVICE_ACCOUNT_EMAIL=...`, `GOOGLE_PRIVATE_KEY=...`.

### Cloudinary Student Photos
Set either unsigned preset (`CLOUDINARY_CLOUD_NAME=...`, `CLOUDINARY_UPLOAD_PRESET=...`) or signed keys (`CLOUDINARY_CLOUD_NAME=...`, `CLOUDINARY_API_KEY=...`, `CLOUDINARY_API_SECRET=...`). When omitted, uploads fall back to local `server/uploads/`.

All 12 tabs (`Students_Spoken`, `Students_Normal`, `Users`, `Attendance`, `Holidays`, `Points`, `BlackMarks`, `Tests`, `TestMarks`, `Fees`, `AuditLog`, `Settings`) stay in sync behind a serialized write queue and 30s server cache.

## Running Tests & Production Build

```bash
npm test          # Backend API, auth lockout, RBAC, attendance, black mark & test integration tests
npm run build     # Production Vite + PWA bundle into client/dist
npm start         # Serves API + built PWA from Node/Express
```
