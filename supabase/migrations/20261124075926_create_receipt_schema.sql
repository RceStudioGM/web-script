create extension if not exists pgcrypto;
create table if not exists public.admin_profiles(id uuid primary key references auth.users(id) on delete cascade,full_name text not null,role text not null default 'ADMIN' check(role='ADMIN'),created_at timestamptz not null default now());
create table if not exists public.receipts(id uuid primary key default gen_random_uuid(),source_order_id uuid not null unique,order_code text not null unique,customer_name text not null,customer_phone text,event_id uuid,event_name text,order_created_at timestamptz,completed_at timestamptz not null,completed_by text,total_items integer not null default 0 check(total_items>=0),subtotal numeric(12,2) not null default 0,total_amount numeric(12,2) not null default 0,payment_status text not null check(payment_status='PAID'),order_status text not null check(order_status='COMPLETED'),created_at timestamptz not null default now());
create table if not exists public.receipt_items(id uuid primary key default gen_random_uuid(),receipt_id uuid not null references public.receipts(id) on delete cascade,product_id uuid,product_name text not null,quantity integer not null check(quantity>0),unit_price numeric(12,2) not null check(unit_price>=0),line_total numeric(12,2) not null check(line_total>=0),created_at timestamptz not null default now());
create table if not exists public.sync_logs(id uuid primary key default gen_random_uuid(),source_order_id uuid not null,event_type text not null,status text not null check(status in('SUCCESS','FAILED')),attempts integer not null default 1,error_message text,synced_at timestamptz,created_at timestamptz not null default now());
create index if not exists receipts_completed_at_idx on public.receipts(completed_at desc);
create index if not exists receipt_items_receipt_id_idx on public.receipt_items(receipt_id);
create or replace function public.is_sruputt_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_profiles
    where id = (select auth.uid())
      and role = 'ADMIN'
  );
$$;
alter table public.admin_profiles enable row level security; alter table public.receipts enable row level security; alter table public.receipt_items enable row level security; alter table public.sync_logs enable row level security;
drop policy if exists "Admin profile self read" on public.admin_profiles;
create policy "Admin profile self read" on public.admin_profiles for select to authenticated using(id=(select auth.uid()));
drop policy if exists "Admin read receipts" on public.receipts;
create policy "Admin read receipts" on public.receipts for select to authenticated using(public.is_sruputt_admin());
drop policy if exists "Admin read receipt items" on public.receipt_items;
create policy "Admin read receipt items" on public.receipt_items for select to authenticated using(public.is_sruputt_admin());
drop policy if exists "Admin read sync logs" on public.sync_logs;
create policy "Admin read sync logs" on public.sync_logs for select to authenticated using(public.is_sruputt_admin());
-- No public/authenticated write policies. Ingest API uses server-only Project B secret key.
