
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import LogoutButton from "./logout-button";

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n || 0);

export default async function Dashboard() {
  const { supabase, profile } = await requireAdmin();

  const { data, error } = await supabase
    .from("receipts")
    .select(
      "id,order_code,customer_name,completed_at,total_items,subtotal,discount_total,discount_code,discount_name,total_amount,payment_status"
    )
    .order("completed_at", { ascending: false })
    .limit(100);

  const rows = data ?? [];

  const totalSubtotal = rows.reduce(
    (sum, row) => sum + Number(row.subtotal || 0),
    0
  );

  const totalDiscount = rows.reduce(
    (sum, row) => sum + Number(row.discount_total || 0),
    0
  );

  const totalAmount = rows.reduce(
    (sum, row) => sum + Number(row.total_amount || 0),
    0
  );

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand">
          <span className="brand-mark small">S</span>
          <span>
            SRUPUTT
            <small>RECEIPT ADMIN</small>
          </span>
        </Link>

        <div className="user-area">
          {profile.full_name}
          <LogoutButton />
        </div>
      </header>

      <section className="page-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Arsip Transaksi</h1>
          <p className="muted">
            Riwayat struk yang berhasil disinkronkan.
          </p>
        </div>
        <Link href="/catalog" className="primary-btn">
          Manajemen Katalog →
        </Link>
      </section>

      <section className="stats">
        <article className="stat">
          <span>Total struk terbaru</span>
          <strong>{rows.length}</strong>
          <small>Maksimal 100 data terakhir</small>
        </article>

        <article className="stat">
          <span>Subtotal transaksi</span>
          <strong>{idr(totalSubtotal)}</strong>
          <small>Sebelum potongan diskon</small>
        </article>

        <article className="stat">
          <span>Total diskon</span>
          <strong>{idr(totalDiscount)}</strong>
          <small>Akumulasi potongan promo</small>
        </article>

        <article className="stat">
          <span>Total setelah diskon</span>
          <strong>{idr(totalAmount)}</strong>
          <small>Nilai transaksi tampil</small>
        </article>
      </section>

      <section className="panel">
        <h2>Riwayat struk</h2>
        <p className="muted">
          Pilih kode transaksi untuk membuka detail.
        </p>

        {error ? (
          <div className="empty">
            Gagal memuat data transaksi. Silakan muat ulang halaman.
          </div>
        ) : !rows.length ? (
          <div className="empty">
            Belum ada struk transaksi.
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Pelanggan</th>
                  <th>Selesai</th>
                  <th>Item</th>
                  <th>Subtotal</th>
                  <th>Promo</th>
                  <th>Diskon</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        className="table-link"
                        href={`/receipts/${r.id}`}
                      >
                        {r.order_code}
                      </Link>
                    </td>

                    <td>{r.customer_name}</td>

                    <td>
                      {r.completed_at
                        ? new Date(r.completed_at).toLocaleString("id-ID")
                        : "-"}
                    </td>

                    <td>{r.total_items}</td>

                    <td>{idr(Number(r.subtotal || 0))}</td>

                    <td>
                      {r.discount_name || r.discount_code || "-"}
                    </td>

                    <td>
                      {idr(Number(r.discount_total || 0))}
                    </td>

                    <td>
                      <strong>{idr(Number(r.total_amount || 0))}</strong>
                    </td>

                    <td>
                      <span className="status">{r.payment_status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="footer">
        SRUPUTT Receipt System · Internal use only
      </footer>
    </main>
  );
}
