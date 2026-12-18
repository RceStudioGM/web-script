import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import PDFDocument from "pdfkit";
import JSZip from "jszip";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "receipt-archives";
const MAX_ARCHIVE_SIZE = 100 * 1024 * 1024;
const PAGE_SIZE = 500;

type Receipt = {
  id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string | null;
  event_name: string | null;
  order_created_at: string | null;
  issued_at: string;
  completed_at: string | null;
  completed_by: string | null;
  total_items: number;
  subtotal: number;
  discount_total: number;
  discount_code: string | null;
  discount_name: string | null;
  total_amount: number;
  payment_status: string;
  order_status: string;
};

type ReceiptItem = {
  id: string;
  receipt_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_free_item: boolean;
  extra_shot_qty: number;
  extra_shot_unit_price: number;
};

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("SUPABASE_SECRET_KEY belum dikonfigurasi.");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function rupiah(value: number): string {
  return "Rp" + Math.round(Number(value || 0)).toLocaleString("id-ID");
}

function dateText(value: string | null): string {
  if (!value) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function safeFileName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-|-$/g, "");
}

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

async function loadReceipts(
  db: ReturnType<typeof adminClient>,
  cutoff: string
): Promise<Receipt[]> {
  const result: Receipt[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await db
      .from("receipts")
      .select(`
        id,order_code,customer_name,customer_phone,
        event_name,order_created_at,issued_at,
        completed_at,completed_by,total_items,subtotal,
        discount_total,discount_code,discount_name,
        total_amount,payment_status,order_status
      `)
      .lte("issued_at", cutoff)
      .order("issued_at", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error("Gagal membaca arsip struk: " + error.message);
    }

    const batch = (data ?? []) as Receipt[];
    result.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return result;
}

async function loadReceiptItems(
  db: ReturnType<typeof adminClient>,
  receipts: Receipt[]
): Promise<Map<string, ReceiptItem[]>> {
  const grouped = new Map<string, ReceiptItem[]>();

  for (const receipt of receipts) {
    grouped.set(receipt.id, []);
  }

  // Batasi jumlah ID per request agar URL PostgREST tidak terlalu panjang.
  for (let index = 0; index < receipts.length; index += 50) {
    const ids = receipts
      .slice(index, index + 50)
      .map((receipt) => receipt.id);

    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db
        .from("receipt_items")
        .select(`
          id,receipt_id,product_name,quantity,
          unit_price,line_total,is_free_item,
          extra_shot_qty,extra_shot_unit_price
        `)
        .in("receipt_id", ids)
        .order("created_at", { ascending: true })
        .range(offset, offset + 999);

      if (error) {
        throw new Error("Gagal membaca item struk: " + error.message);
      }

      const batch = (data ?? []) as ReceiptItem[];

      for (const item of batch) {
        grouped.get(item.receipt_id)?.push(item);
      }

      if (batch.length < 1000) break;
    }
  }

  return grouped;
}

function buildReceiptPdf(
  receipt: Receipt,
  items: ReceiptItem[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A5",
      margin: 36,
      info: {
        Title: `Struk ${receipt.order_code}`,
        Author: "SRUPUTT Store",
        Subject: "Arsip transaksi SRUPUTT",
      },
    });

    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Uint8Array) => {
      chunks.push(Buffer.from(chunk));
    });

    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const separator = () => {
      const y = doc.y + 5;
      doc.moveTo(36, y)
        .lineTo(doc.page.width - 36, y)
        .strokeColor("#d8c5ad")
        .stroke();
      doc.moveDown(1);
    };

    doc.font("Helvetica-Bold")
      .fontSize(20)
      .text("SRUPUTT STORE", { align: "center" });

    doc.font("Helvetica")
      .fontSize(9)
      .text("BUKTI TRANSAKSI", { align: "center" });

    doc.moveDown(1);
    separator();

    doc.font("Helvetica-Bold").fontSize(11).text(receipt.order_code);

    doc.font("Helvetica").fontSize(9);
    doc.text(`Pelanggan: ${receipt.customer_name}`);
    doc.text(`WhatsApp: ${receipt.customer_phone || "-"}`);
    doc.text(`Event: ${receipt.event_name || "-"}`);
    doc.text(`Dipesan: ${dateText(receipt.order_created_at)}`);
    doc.text(`Diterbitkan: ${dateText(receipt.issued_at)}`);

    if (receipt.completed_at) {
      doc.text(`Selesai: ${dateText(receipt.completed_at)}`);
    }

    separator();

    doc.font("Helvetica-Bold").fontSize(10).text("RINCIAN PRODUK");
    doc.moveDown(0.5);

    for (const item of items) {
      doc.font("Helvetica-Bold")
        .fontSize(9)
        .text(`${item.product_name} × ${item.quantity}`);

      doc.font("Helvetica")
        .fontSize(8)
        .text(`Harga satuan: ${rupiah(item.unit_price)}`);

      const shots = Number(item.extra_shot_qty || 0);
      const shotPrice = Number(item.extra_shot_unit_price || 5000);

      if (shots > 0) {
        doc.text(
          `Extra Shot: ${shots} per cup × ${item.quantity} cup(s) ` +
          `(${rupiah(shotPrice)} / shot)`
        );
      }

      if (item.is_free_item) {
        doc.text("ITEM GRATIS");
      }

      doc.font("Helvetica-Bold")
        .fontSize(9)
        .text(`Jumlah: ${rupiah(item.line_total)}`, { align: "right" });

      doc.moveDown(0.7);
    }

    separator();

    doc.font("Helvetica").fontSize(9);
    doc.text(`Jumlah item: ${receipt.total_items}`);
    doc.text(`Subtotal: ${rupiah(receipt.subtotal)}`);

    if (Number(receipt.discount_total || 0) > 0) {
      doc.text(
        `Promo: ${receipt.discount_name || receipt.discount_code || "Diskon"}`
      );
      doc.text(`Diskon: -${rupiah(receipt.discount_total)}`);
    }

    doc.moveDown(0.5);
    doc.font("Helvetica-Bold")
      .fontSize(13)
      .text(`TOTAL: ${rupiah(receipt.total_amount)}`, {
        align: "right",
      });

    doc.moveDown(1);
    doc.font("Helvetica")
      .fontSize(8)
      .text("STATUS PEMBAYARAN: " + receipt.payment_status);

    doc.text("Terima kasih telah memilih SRUPUTT.");
    doc.text("Dokumen arsip internal SRUPUTT.", { align: "center" });

    doc.end();
  });
}

async function createArchive(mode: "CURRENT" | "FINAL", userId: string) {
  const db = adminClient();
  const currentDate = todayWib();
  let archiveDate = currentDate;
  let cutoff = new Date().toISOString();

  if (mode === "FINAL") {
    const { data: lastEvent, error: eventError } = await db
      .from("incoming_orders")
      .select("event_date")
      .not("event_date", "is", null)
      .order("event_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (eventError) {
      throw new Error("Gagal membaca tanggal akhir event: " + eventError.message);
    }

    const lastEventDate = lastEvent?.event_date as string | undefined;

    if (!lastEventDate) {
      throw new Error("Tanggal akhir event belum tersedia.");
    }

    if (currentDate <= lastEventDate) {
      throw new Error(
        `Arsip final baru dapat dibuat setelah hari event berakhir (${lastEventDate}).`
      );
    }

    archiveDate = lastEventDate;
    cutoff = new Date(
      `${lastEventDate}T23:59:59.999+07:00`
    ).toISOString();
  }

  const receipts = await loadReceipts(db, cutoff);

  if (!receipts.length) {
    throw new Error("Belum ada struk untuk dimasukkan ke ZIP.");
  }

  const groupedItems = await loadReceiptItems(db, receipts);
  const zip = new JSZip();

  const manifest = [
    [
      "Kode Pesanan",
      "Pelanggan",
      "Tanggal Terbit",
      "Jumlah Item",
      "Subtotal",
      "Diskon",
      "Total",
      "Status Pembayaran",
    ].map(csvCell).join(","),
  ];

  for (const receipt of receipts) {
    const items = groupedItems.get(receipt.id) ?? [];
    const pdf = await buildReceiptPdf(receipt, items);

    zip.file(
      `struk/${safeFileName(receipt.order_code)}.pdf`,
      pdf
    );

    manifest.push([
      receipt.order_code,
      receipt.customer_name,
      dateText(receipt.issued_at),
      receipt.total_items,
      receipt.subtotal,
      receipt.discount_total,
      receipt.total_amount,
      receipt.payment_status,
    ].map(csvCell).join(","));
  }

  zip.file("DAFTAR-SEMUA-STRUK.csv", manifest.join("\n"));

  zip.file(
    "INFO-ARSIP.txt",
    [
      "ARSIP STRUK SRUPUTT STORE",
      `Jenis arsip: ${mode}`,
      `Jumlah struk: ${receipts.length}`,
      `Mulai: ${receipts[0].issued_at}`,
      `Batas arsip: ${cutoff}`,
      "Zona waktu: Asia/Jakarta",
      "Setiap transaksi tersedia dalam PDF di folder struk/.",
    ].join("\n")
  );

  const zipBuffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  if (zipBuffer.byteLength > MAX_ARCHIVE_SIZE) {
    throw new Error(
      "Ukuran ZIP melebihi batas 100 MB. Arsip perlu dibagi menjadi beberapa bagian."
    );
  }

  const fileName =
    `arsip-struk-${mode.toLowerCase()}-${archiveDate}.zip`;

  const storagePath =
    `${mode.toLowerCase()}/${archiveDate}/${randomUUID()}-${fileName}`;

  const { error: uploadError } = await db.storage
    .from(BUCKET)
    .upload(storagePath, zipBuffer, {
      contentType: "application/zip",
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    throw new Error("Gagal menyimpan ZIP ke Supabase: " + uploadError.message);
  }

  const { data: archive, error: insertError } = await db
    .from("receipt_archives")
    .insert({
      archive_type: mode,
      file_name: fileName,
      storage_path: storagePath,
      receipt_count: receipts.length,
      period_start: receipts[0].issued_at,
      period_end: cutoff,
      created_by: userId,
    })
    .select("id")
    .single();

  if (insertError) {
    await db.storage.from(BUCKET).remove([storagePath]);
    throw new Error("Gagal mencatat arsip: " + insertError.message);
  }

  const { data: signed, error: signedError } = await db.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, 3600, { download: fileName });

  if (signedError || !signed?.signedUrl) {
    throw new Error("ZIP tersimpan, tetapi link unduhan gagal dibuat.");
  }

  return {
    id: archive.id,
    fileName,
    receiptCount: receipts.length,
    archiveDate,
    downloadUrl: signed.signedUrl,
  };
}

export async function GET() {
  const { supabase } = await requireAdmin();

  try {
    const db = adminClient();

    const { data, error } = await supabase
      .from("receipt_archives")
      .select(`
        id,archive_type,file_name,storage_path,
        receipt_count,period_start,period_end,created_at
      `)
      .order("created_at", { ascending: false })
      .limit(15);

    if (error) {
      return Response.json(
        { error: "Gagal memuat riwayat arsip." },
        { status: 500 }
      );
    }

    const archives = await Promise.all(
      (data ?? []).map(async (archive) => {
        const { data: signed } = await db.storage
          .from(BUCKET)
          .createSignedUrl(
            archive.storage_path,
            3600,
            { download: archive.file_name }
          );

        return {
          ...archive,
          download_url: signed?.signedUrl ?? null,
        };
      })
    );

    return Response.json(
      { ok: true, archives },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error
          ? error.message
          : "Gagal memuat arsip.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { profile } = await requireAdmin();

  try {
    const body = await request.json().catch(() => ({}));
    const mode = body?.mode;

    if (mode !== "CURRENT" && mode !== "FINAL") {
      return Response.json(
        { error: "Jenis arsip tidak valid." },
        { status: 400 }
      );
    }

    const result = await createArchive(mode, profile.id);

    return Response.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error
          ? error.message
          : "Pembuatan ZIP gagal.",
      },
      { status: 400 }
    );
  }
}
