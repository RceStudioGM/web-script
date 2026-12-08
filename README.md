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
