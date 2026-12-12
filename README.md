# SRUPUTT Receipt Admin

Website internal untuk arsip struk transaksi. Terpisah dari website pemesanan dan memakai Supabase Project B.

## Jalankan
1. Install Node.js 20.9+.
2. Salin `.env.example` menjadi `.env.local`, isi kredensial Project B.
3. Jalankan `npm install` lalu `npm run dev`.
4. Buka http://localhost:3000.

## Supabase
Jalankan `supabase/migrations/001_receipt_schema.sql` di SQL Editor Project B. Buat user admin secara manual di Supabase Auth, lalu masukkan UUID-nya:
```sql
insert into public.admin_profiles (id, full_name, role)
values ('UUID_AUTH_USER', 'Admin SRUPUTT', 'ADMIN');
```
Jangan aktifkan public signup. Jangan pernah expose `SUPABASE_SECRET_KEY` ke browser.

## Integrasi Project A
`POST /api/receipts/ingest` menerima snapshot order selesai dan lunas. Header `x-sruputt-timestamp` berisi Unix seconds dan `x-sruputt-signature` berisi HMAC-SHA256 hex dari `${timestamp}.${rawBody}` memakai `RECEIPT_INGEST_SECRET`. Endpoint melakukan validasi timestamp, signature, dan idempotensi `source_order_id`.

Belum deploy dan belum menjalankan migration. Hubungkan environment Project B sebelum digunakan.

## Latest Project Documentation

### Overview
Project B is the internal administration, cashier, and receipt management application.

### Main Features
- Admin dashboard.
- Receipt listing and receipt detail.
- Print receipt / save as PDF.
- Receipt ingestion API with request validation.
- Staff role-based access.
- Banner management.
- Promotion and voucher management interface.
- Integration with Project A data through a server-side Supabase connection.

### Staff Roles
- ADMIN
- CASHIER
- PRODUCTION

The superadmin account `rceforce@gmail.com` is intended to retain full access to all application areas.

### Promotion Management
The `/promos` page provides promotion management.

Supported promotion types:
- PERCENTAGE
- FIXED_AMOUNT
- PRODUCT
- MIN_PURCHASE
- BUY_X_GET_Y

Management operations:
- Create promotions.
- Edit promotions.
- Associate promotions with products.
- Archive promotions.

Promotion CRUD and production database connectivity must be tested before considering the feature fully verified.

### Architecture
- Framework: Next.js 16
- Language: TypeScript
- Database: Supabase
- Deployment: Vercel
- Repository: https://github.com/RceStudioGM/web-script

### Environment Variables
Configure these variables in the appropriate local or Vercel server environment:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `RECEIPT_INGEST_SECRET`
- `PROMO_SUPABASE_SERVICE_ROLE_KEY`

Never expose secret keys in client-side code, commit them to Git, or include their values in documentation.

### Promotion Database Connection
The promotion API uses a server-side service-role key to access Project A's Supabase database.

The key must be configured in Vercel Production and any other environment where the promotion API is expected to run.

### Order Flow
1. Customer submits an order from Project A.
2. The system generates an order code.
3. The order is delivered to the internal cashier workflow.
4. Cashier verifies the order and handles offline payment.
5. Receipt and order processing continue through Project B.
