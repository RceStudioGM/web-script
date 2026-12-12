import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPER_ADMIN_ID = "9fd8324e-892e-4427-8f16-f72a922ee314";
const PROJECT_A_URL = "https://kiaqdpvlwfjtfhzlmmua.supabase.co";

async function getAdmin() {
  const authClient = await createClient();
  const { data: { user }, error } = await authClient.auth.getUser();

  if (error || !user || user.id !== SUPER_ADMIN_ID || user.email !== "rceforce@gmail.com") {
    return null;
  }

  const key = process.env.PROMO_SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("PROMO_SUPABASE_SERVICE_ROLE_KEY belum tersedia.");

  return createAdminClient(PROJECT_A_URL, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function GET() {
  try {
    const db = await getAdmin();
    if (!db) return fail("Akses hanya untuk superadmin.", 403);

    const [promos, products, links] = await Promise.all([
      db.from("promotions").select("*").order("created_at", { ascending: false }),
      db.from("products").select("id,name,price,is_active").order("name"),
      db.from("promotion_products").select("promotion_id,product_id"),
    ]);

    if (promos.error) throw promos.error;
    if (products.error) throw products.error;
    if (links.error) throw links.error;

    const productMap = new Map<string, string[]>();
    for (const link of links.data ?? []) {
      const current = productMap.get(link.promotion_id) ?? [];
      current.push(link.product_id);
      productMap.set(link.promotion_id, current);
    }

    return NextResponse.json({
      ok: true,
      promotions: (promos.data ?? []).map((p) => ({
        ...p,
        product_ids: productMap.get(p.id) ?? [],
      })),
      products: products.data ?? [],
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Gagal memuat promo.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const db = await getAdmin();
    if (!db) return fail("Akses hanya untuk superadmin.", 403);

    const body = await request.json();

    if (body.action === "ARCHIVE") {
      if (typeof body.id !== "string") return fail("ID promo tidak valid.");

      const { error } = await db
        .from("promotions")
        .update({ is_active: false, archived_at: new Date().toISOString() })
        .eq("id", body.id);

      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    const types = ["PERCENTAGE", "FIXED_AMOUNT", "PRODUCT", "MIN_PURCHASE", "BUY_X_GET_Y"];
    if (!types.includes(body.type)) return fail("Jenis promo tidak valid.");

    const name = String(body.name ?? "").trim();
    if (name.length < 2 || name.length > 150) return fail("Nama promo harus 2–150 karakter.");

    const type = body.type;
    const method =
      type === "PERCENTAGE" ? "PERCENTAGE" :
      type === "FIXED_AMOUNT" ? "FIXED_AMOUNT" :
      type === "BUY_X_GET_Y" ? null :
      body.discount_method;

    if (type !== "BUY_X_GET_Y" && !["PERCENTAGE", "FIXED_AMOUNT"].includes(method)) {
      return fail("Metode diskon tidak valid.");
    }

    const value = type === "BUY_X_GET_Y" ? null : Number(body.discount_value);
    if (value !== null && (!Number.isSafeInteger(value) || value <= 0)) {
      return fail("Nilai diskon harus bilangan bulat positif.");
    }
    if (method === "PERCENTAGE" && value !== null && value > 100) {
      return fail("Diskon persentase maksimal 100%.");
    }

    const productIds: string[] = Array.isArray(body.product_ids)
      ? [...new Set<string>(
          body.product_ids.filter((v: unknown): v is string => typeof v === "string")
        )]
      : [];

    if ((type === "PRODUCT" || type === "BUY_X_GET_Y") && productIds.length === 0) {
      return fail("Pilih produk pemicu promo terlebih dahulu.");
    }

    const startsAt = new Date(body.starts_at);
    const endsAt = new Date(body.ends_at);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
      return fail("Periode promo tidak valid.");
    }

    const code = String(body.code ?? "").trim().toUpperCase() || null;
    if (code && !/^[A-Z0-9_-]{3,32}$/.test(code)) {
      return fail("Kode promo harus 3–32 karakter: huruf, angka, _ atau -.");
    }

    const payload = {
      name,
      code,
      description: String(body.description ?? "").trim() || null,
      type,
      discount_method: method,
      discount_value: value,
      min_purchase: Math.max(0, Number(body.min_purchase) || 0),
      max_discount: body.max_discount ? Number(body.max_discount) : null,
      quota: body.quota ? Number(body.quota) : null,
      per_customer_limit: body.per_customer_limit ? Number(body.per_customer_limit) : null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      is_active: body.is_active !== false,
      archived_at: null,
      buy_qty: type === "BUY_X_GET_Y" ? Number(body.buy_qty) : null,
      get_qty: type === "BUY_X_GET_Y" ? Number(body.get_qty) : null,
      get_product_id: type === "BUY_X_GET_Y" ? body.get_product_id : null,
    };

    if (
      type === "BUY_X_GET_Y" &&
      (!Number.isSafeInteger(payload.buy_qty) || payload.buy_qty! <= 0 ||
       !Number.isSafeInteger(payload.get_qty) || payload.get_qty! <= 0 ||
       typeof payload.get_product_id !== "string")
    ) {
      return fail("Pengaturan Buy X Get Y belum lengkap.");
    }

    if (type === "MIN_PURCHASE" && payload.min_purchase <= 0) {
      return fail("Minimal pembelian harus lebih dari nol.");
    }

    const id = typeof body.id === "string" ? body.id : null;
    let savedId: string;

    if (id) {
      const { data, error } = await db
        .from("promotions")
        .update(payload)
        .eq("id", id)
        .select("id")
        .single();

      if (error) throw error;
      savedId = data.id;
    } else {
      const { data, error } = await db
        .from("promotions")
        .insert(payload)
        .select("id")
        .single();

      if (error) throw error;
      savedId = data.id;
    }

    const { error: deleteError } = await db
      .from("promotion_products")
      .delete()
      .eq("promotion_id", savedId);

    if (deleteError) throw deleteError;

    if (productIds.length) {
      const { error: insertError } = await db
        .from("promotion_products")
        .insert(productIds.map((product_id: string) => ({
          promotion_id: savedId,
          product_id,
        })));

      if (insertError) throw insertError;
    }

    return NextResponse.json({ ok: true, id: savedId });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Gagal menyimpan promo.", 500);
  }
}
