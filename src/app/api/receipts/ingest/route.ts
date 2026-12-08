
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 256 * 1024;
const TIMESTAMP_TOLERANCE_SECONDS = 300;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ReceiptItem = {
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_free_item: boolean;
};

type ReceiptPayload = {
  source_order_id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string | null;
  event_id: string | null;
  event_name: string | null;
  order_created_at: string | null;
  completed_at: string;
  completed_by: string | null;
  payment_status: "PAID";
  order_status: "COMPLETED";
  total_items: number;
  subtotal: number;
  discount_total: number;
  discount_code: string | null;
  discount_name: string | null;
  discount_type: string | null;
  discount_description: string | null;
  total_amount: number;
  items: ReceiptItem[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAmount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function isValidDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 50 &&
    Number.isFinite(Date.parse(value))
  );
}

function optionalText(
  value: unknown,
  maxLength: number
): string | null | undefined {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string" || value.length > maxLength) {
    return undefined;
  }

  return value;
}

async function readLimitedBody(
  req: Request
): Promise<
  | { ok: true; raw: string }
  | { ok: false; tooLarge: boolean }
> {
  if (!req.body) {
    return { ok: true, raw: "" };
  }

  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let raw = "";
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, tooLarge: true };
      }

      raw += decoder.decode(value, { stream: true });
    }

    raw += decoder.decode();

    return { ok: true, raw };
  } catch {
    await reader.cancel().catch(() => {});
    return { ok: false, tooLarge: false };
  }
}

function validatePayload(value: unknown): ReceiptPayload | null {
  if (!isRecord(value)) return null;

  if (
    typeof value.source_order_id !== "string" ||
    !UUID_PATTERN.test(value.source_order_id) ||
    typeof value.order_code !== "string" ||
    !value.order_code.trim() ||
    value.order_code.length > 100 ||
    typeof value.customer_name !== "string" ||
    !value.customer_name.trim() ||
    value.customer_name.length > 200 ||
    value.order_status !== "COMPLETED" ||
    value.payment_status !== "PAID" ||
    !Number.isSafeInteger(value.total_items) ||
    (value.total_items as number) < 0 ||
    !isAmount(value.subtotal) ||
    !isAmount(value.total_amount) ||
    !isValidDate(value.completed_at) ||
    !Array.isArray(value.items) ||
    value.items.length === 0 ||
    value.items.length > 500
  ) {
    return null;
  }

  if (
    value.event_id !== undefined &&
    value.event_id !== null &&
    (typeof value.event_id !== "string" ||
      !UUID_PATTERN.test(value.event_id))
  ) {
    return null;
  }

  if (
    value.order_created_at !== undefined &&
    value.order_created_at !== null &&
    !isValidDate(value.order_created_at)
  ) {
    return null;
  }

  const customerPhone = optionalText(value.customer_phone, 50);
  const eventName = optionalText(value.event_name, 200);
  const completedBy = optionalText(value.completed_by, 200);
  const discountCode = optionalText(value.discount_code, 100);
  const discountName = optionalText(value.discount_name, 200);
  const discountType = optionalText(value.discount_type, 100);
  const discountDescription = optionalText(
    value.discount_description,
    1000
  );

  if (
    customerPhone === undefined ||
    eventName === undefined ||
    completedBy === undefined ||
    discountCode === undefined ||
    discountName === undefined ||
    discountType === undefined ||
    discountDescription === undefined
  ) {
    return null;
  }

  const items: ReceiptItem[] = [];
  let calculatedSubtotal = 0;
  let calculatedTotalItems = 0;

  for (const rawItem of value.items) {
    if (!isRecord(rawItem)) return null;

    const productId =
      rawItem.product_id === undefined || rawItem.product_id === null
        ? null
        : rawItem.product_id;

    if (
      (productId !== null &&
        (typeof productId !== "string" ||
          !UUID_PATTERN.test(productId))) ||
      typeof rawItem.product_name !== "string" ||
      !rawItem.product_name.trim() ||
      rawItem.product_name.length > 200 ||
      !Number.isSafeInteger(rawItem.quantity) ||
      (rawItem.quantity as number) <= 0 ||
      !isAmount(rawItem.unit_price) ||
      !isAmount(rawItem.line_total) ||
      (rawItem.is_free_item !== undefined &&
        typeof rawItem.is_free_item !== "boolean")
    ) {
      return null;
    }

    const quantity = rawItem.quantity as number;
    const unitPrice = rawItem.unit_price as number;
    const lineTotal = rawItem.line_total as number;

    if (
      !Number.isSafeInteger(quantity * unitPrice) ||
      quantity * unitPrice !== lineTotal
    ) {
      return null;
    }

    calculatedSubtotal += lineTotal;
    calculatedTotalItems += quantity;

    if (
      !Number.isSafeInteger(calculatedSubtotal) ||
      !Number.isSafeInteger(calculatedTotalItems)
    ) {
      return null;
    }

    items.push({
      product_id: productId as string | null,
      product_name: rawItem.product_name,
      quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      is_free_item: rawItem.is_free_item === true,
    });
  }

  if (
    calculatedSubtotal !== value.subtotal ||
    calculatedTotalItems !== value.total_items
  ) {
    return null;
  }

  // Kompatibilitas payload lama:
  // jika discount_total tidak tersedia, hitung dari subtotal - total.
  const discountTotal =
    value.discount_total === undefined ||
    value.discount_total === null
      ? value.subtotal - value.total_amount
      : value.discount_total;

  if (
    !isAmount(discountTotal) ||
    discountTotal > value.subtotal ||
    value.subtotal - discountTotal !== value.total_amount
  ) {
    return null;
  }

  return {
    source_order_id: value.source_order_id,
    order_code: value.order_code.trim(),
    customer_name: value.customer_name.trim(),
    customer_phone: customerPhone,
    event_id: (value.event_id as string | null | undefined) ?? null,
    event_name: eventName,
    order_created_at:
      (value.order_created_at as string | null | undefined) ?? null,
    completed_at: value.completed_at,
    completed_by: completedBy,
    payment_status: "PAID",
    order_status: "COMPLETED",
    total_items: value.total_items as number,
    subtotal: value.subtotal,
    discount_total: discountTotal,
    discount_code: discountCode,
    discount_name: discountName,
    discount_type: discountType,
    discount_description: discountDescription,
    total_amount: value.total_amount,
    items,
  };
}

export async function POST(req: Request) {
  const secret = process.env.RECEIPT_INGEST_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!secret || !url || !key) {
    return Response.json(
      { error: "Server belum dikonfigurasi" },
      { status: 500 }
    );
  }

  const contentLengthHeader = req.headers.get("content-length");

  if (
    contentLengthHeader &&
    /^\d+$/.test(contentLengthHeader) &&
    Number(contentLengthHeader) > MAX_BODY_BYTES
  ) {
    return Response.json(
      { error: "Payload terlalu besar" },
      { status: 413 }
    );
  }

  const bodyResult = await readLimitedBody(req);

  if (!bodyResult.ok) {
    return Response.json(
      {
        error: bodyResult.tooLarge
          ? "Payload terlalu besar"
          : "Request body tidak valid",
      },
      { status: bodyResult.tooLarge ? 413 : 400 }
    );
  }

  const raw = bodyResult.raw;

  const timestamp = req.headers.get("x-sruputt-timestamp") ?? "";
  const signature = req.headers.get("x-sruputt-signature") ?? "";
  const timestampNumber = Number(timestamp);

  if (
    !/^\d{10}$/.test(timestamp) ||
    !Number.isSafeInteger(timestampNumber) ||
    Math.abs(Date.now() / 1000 - timestampNumber) >
      TIMESTAMP_TOLERANCE_SECONDS
  ) {
    return Response.json(
      { error: "Timestamp invalid/expired" },
      { status: 401 }
    );
  }

  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return Response.json(
      { error: "Signature invalid" },
      { status: 401 }
    );
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${raw}`)
    .digest();

  const actual = Buffer.from(signature, "hex");

  if (
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  ) {
    return Response.json(
      { error: "Signature invalid" },
      { status: 401 }
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return Response.json(
      { error: "JSON invalid" },
      { status: 400 }
    );
  }

  const payload = validatePayload(parsed);

  if (!payload) {
    return Response.json(
      { error: "Payload invalid atau nominal tidak konsisten" },
      { status: 400 }
    );
  }

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await db.rpc("ingest_receipt", {
    p_payload: payload,
  });

  if (error) {
    return Response.json(
      { error: "Gagal menyimpan receipt" },
      { status: 500 }
    );
  }

  const result = Array.isArray(data) ? data[0] : data;

  if (!result || typeof result.receipt_id !== "string") {
    return Response.json(
      { error: "Respons penyimpanan tidak valid" },
      { status: 500 }
    );
  }

  return Response.json({
    ok: true,
    duplicate: result.duplicate === true,
    receipt_id: result.receipt_id,
  });
}
