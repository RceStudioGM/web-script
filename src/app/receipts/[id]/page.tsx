
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import PrintButton from "./print-button";

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n || 0);

export default async function ReceiptDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const { data: r, error: receiptError } = await supabase
    .from("receipts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (receiptError || !r) notFound();

  const { data: items, error: itemsError } = await supabase
    .from("receipt_items")
    .select("*")
    .eq("receipt_id", id);

  const discountTotal = Number(r.discount_total || 0);
  const subtotal = Number(r.subtotal || 0);
  const totalAmount = Number(r.total_amount || 0);

  const hasDiscount = discountTotal > 0;

  return (
    <main className="shell">
      <header className="topbar no-print">
        <Link href="/dashboard" className="brand">
          <span className="brand-mark small">S</span>
          <span>
            SRUPUTT
            <small>RECEIPT ADMIN</small>
          </span>
        </Link>

        <Link href="/dashboard" className="ghost-btn">
          ← Kembali
        </Link>
      </header>

      <section className="receipt-paper">
        <div className="receipt-title">
          <div className="brand-mark">S</div>
          <p className="eyebrow">SRUPUTT STORE</p>
          <h1>BUKTI TRANSAKSI</h1>
          <p className="muted">Dokumen internal</p>
        </div>

        <div className="receipt-code">
          <span>KODE TRANSAKSI</span>
          <strong>{r.order_code}</strong>
        </div>

        <div className="receipt-meta">
          <div>
            <span>Pelanggan</span>
            <strong>{r.customer_name}</strong>
          </div>

          <div>
            <span>WhatsApp</span>
            <strong>{r.customer_phone || "-"}</strong>
          </div>

          <div>
            <span>Diterbitkan</span>
            <strong>
              {r.issued_at
                ? new Date(r.issued_at).toLocaleString("id-ID", {
                    timeZone: "Asia/Jakarta",
                  })
                : "-"}
            </strong>
          </div>
          {r.completed_at && (
            <div>
              <span>Pesanan selesai</span>
              <strong>
                {new Date(r.completed_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}
              </strong>
            </div>
          )}

          <div>
            <span>Admin</span>
            <strong>{r.completed_by || "-"}</strong>
          </div>
        </div>

        {itemsError ? (
          <div className="empty">
            Gagal memuat rincian produk transaksi.
          </div>
        ) : (
          <table className="receipt-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th>Qty</th>
                <th>Harga</th>
                <th>Jumlah</th>
              </tr>
            </thead>

            <tbody>
              {(items ?? []).map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.product_name}</strong>
                    {item.is_free_item && (
                      <span className="status">GRATIS</span>
                    )}
                  </td>

                  <td>{item.quantity}</td>
                  <td>{idr(Number(item.unit_price))}</td>
                  <td>{idr(Number(item.line_total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="receipt-total">
          <div>
            <span>Subtotal</span>
            <strong>{idr(subtotal)}</strong>
          </div>

          {hasDiscount && (
            <>
              <div>
                <span>Promo</span>
                <strong>
                  {r.discount_name || r.discount_code || "Diskon"}
                </strong>
              </div>

              {r.discount_code && (
                <div>
                  <span>Kode promo</span>
                  <strong>{r.discount_code}</strong>
                </div>
              )}

              <div>
                <span>Total diskon</span>
                <strong>-{idr(discountTotal)}</strong>
              </div>
            </>
          )}

          <div className="receipt-grand-total">
            <span>Total pembayaran</span>
            <strong>{idr(totalAmount)}</strong>
          </div>
        </div>

        <div className="receipt-meta bottom-meta">
          <div>
            <span>Status pembayaran</span>
            <strong>{r.payment_status}</strong>
          </div>

          <div>
            <span>Status pesanan</span>
            <strong>{r.order_status}</strong>
          </div>
        </div>

        <p className="receipt-thanks">
          Terima kasih telah memilih SRUPUTT.
        </p>
      </section>

      <div className="print-control no-print">
        <PrintButton />
      </div>
    </main>
  );
}
