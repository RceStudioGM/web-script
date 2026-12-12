"use client";

import { useCallback, useEffect, useState } from "react";
import AppNav from "../app-nav";

type Product = { id: string; name: string; price: number; is_active: boolean };
type Promo = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  type: string;
  discount_method: string | null;
  discount_value: number | null;
  min_purchase: number;
  max_discount: number | null;
  quota: number | null;
  per_customer_limit: number | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  archived_at: string | null;
  used_count: number;
  buy_qty: number | null;
  get_qty: number | null;
  get_product_id: string | null;
  product_ids: string[];
};

const blank = () => ({
  id: "",
  name: "",
  code: "",
  description: "",
  type: "PERCENTAGE",
  discount_method: "PERCENTAGE",
  discount_value: "10",
  min_purchase: "0",
  max_discount: "",
  quota: "",
  per_customer_limit: "",
  starts_at: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  ends_at: new Date(Date.now() + 7 * 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  buy_qty: "5",
  get_qty: "1",
  get_product_id: "",
  is_active: true,
});

export default function PromoManager({ profileName }: { profileName: string }) {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState(blank());
  const [productIds, setProductIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/promotions", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Gagal memuat promo.");
      setPromos(result.promotions ?? []);
      setProducts(result.products ?? []);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal memuat promo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function edit(p: Promo) {
    setForm({
      id: p.id,
      name: p.name,
      code: p.code ?? "",
      description: p.description ?? "",
      type: p.type,
      discount_method: p.discount_method ?? "FIXED_AMOUNT",
      discount_value: String(p.discount_value ?? ""),
      min_purchase: String(p.min_purchase ?? 0),
      max_discount: String(p.max_discount ?? ""),
      quota: String(p.quota ?? ""),
      per_customer_limit: String(p.per_customer_limit ?? ""),
      starts_at: new Date(new Date(p.starts_at).getTime() - new Date(p.starts_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16),
      ends_at: new Date(new Date(p.ends_at).getTime() - new Date(p.ends_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16),
      buy_qty: String(p.buy_qty ?? 5),
      get_qty: String(p.get_qty ?? 1),
      get_product_id: p.get_product_id ?? "",
      is_active: p.is_active,
    });
    setProductIds(p.product_ids ?? []);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setNotice("");

    try {
      const response = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          discount_value: form.type === "BUY_X_GET_Y" ? null : Number(form.discount_value),
          min_purchase: Number(form.min_purchase),
          max_discount: form.max_discount ? Number(form.max_discount) : null,
          quota: form.quota ? Number(form.quota) : null,
          per_customer_limit: form.per_customer_limit ? Number(form.per_customer_limit) : null,
          buy_qty: Number(form.buy_qty),
          get_qty: Number(form.get_qty),
          starts_at: new Date(form.starts_at).toISOString(),
          ends_at: new Date(form.ends_at).toISOString(),
          product_ids: productIds,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Gagal menyimpan promo.");

      setForm(blank());
      setProductIds([]);
      setNotice("Promo berhasil disimpan.");
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal menyimpan promo.");
    } finally {
      setSaving(false);
    }
  }

  async function archive(id: string) {
    if (!confirm("Nonaktifkan dan arsipkan promo ini?")) return;
    setSaving(true);
    try {
      const response = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ARCHIVE", id }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Gagal mengarsipkan promo.");
      setNotice("Promo berhasil diarsipkan.");
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengarsipkan promo.");
    } finally {
      setSaving(false);
    }
  }

  const type = form.type;

  return (
    <main className="shell">
      <AppNav active="promos" profileName={profileName} />

      <section className="page-heading">
        <p className="eyebrow">PROMOTION MANAGEMENT</p>
        <h1>Promo & Voucher</h1>
        <p className="muted">Kelola promo otomatis dan kode voucher Website A.</p>
      </section>

      {notice && <p className="order-notice" role="status">{notice}</p>}

      <section className="panel">
        <h2>{form.id ? "Edit Promo" : "Buat Promo Baru"}</h2>

        <form className="po-form" onSubmit={save}>
          <label>Nama promo
            <input required minLength={2} maxLength={150} value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} />
          </label>

          <label>Kode voucher (kosongkan untuk promo otomatis)
            <input maxLength={32} value={form.code}
              onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="Contoh: HEMAT50" />
          </label>

          <label>Deskripsi
            <textarea value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })} />
          </label>

          <label>Jenis promo
            <select value={type} onChange={e => setForm({
              ...form,
              type: e.target.value,
              discount_method: e.target.value === "PERCENTAGE" ? "PERCENTAGE" : "FIXED_AMOUNT",
            })}>
              <option value="PERCENTAGE">Diskon persentase</option>
              <option value="FIXED_AMOUNT">Potongan nominal</option>
              <option value="PRODUCT">Diskon produk tertentu</option>
              <option value="MIN_PURCHASE">Diskon minimal pembelian</option>
              <option value="BUY_X_GET_Y">Buy X Get Y</option>
            </select>
          </label>

          {type !== "BUY_X_GET_Y" && (
            <>
              {(type === "PRODUCT" || type === "MIN_PURCHASE") && (
                <label>Metode diskon
                  <select value={form.discount_method}
                    onChange={e => setForm({ ...form, discount_method: e.target.value })}>
                    <option value="PERCENTAGE">Persentase (%)</option>
                    <option value="FIXED_AMOUNT">Nominal (Rp)</option>
                  </select>
                </label>
              )}

              <label>{form.discount_method === "PERCENTAGE" ? "Diskon (%)" : "Potongan (Rp)"}
                <input required type="number" min="1"
                  max={form.discount_method === "PERCENTAGE" ? 100 : undefined}
                  value={form.discount_value}
                  onChange={e => setForm({ ...form, discount_value: e.target.value })} />
              </label>
            </>
          )}

          {type === "MIN_PURCHASE" && (
            <label>Minimal pembelian (Rp)
              <input required type="number" min="1" value={form.min_purchase}
                onChange={e => setForm({ ...form, min_purchase: e.target.value })} />
            </label>
          )}

          {type === "BUY_X_GET_Y" && (
            <>
              <label>Beli sebanyak
                <input required type="number" min="1" value={form.buy_qty}
                  onChange={e => setForm({ ...form, buy_qty: e.target.value })} />
              </label>
              <label>Gratis sebanyak
                <input required type="number" min="1" value={form.get_qty}
                  onChange={e => setForm({ ...form, get_qty: e.target.value })} />
              </label>
              <label>Produk gratis
                <select required value={form.get_product_id}
                  onChange={e => setForm({ ...form, get_product_id: e.target.value })}>
                  <option value="">Pilih produk gratis</option>
                  {products.filter(p => p.is_active).map(p =>
                    <option key={p.id} value={p.id}>{p.name}</option>
                  )}
                </select>
              </label>
            </>
          )}

          <label>Produk pemicu (kosong = semua produk yang memenuhi syarat)
            <select multiple size={Math.min(6, Math.max(3, products.length))}
              value={productIds}
              onChange={e => setProductIds(Array.from(e.target.selectedOptions, o => o.value))}>
              {products.filter(p => p.is_active).map(p =>
                <option key={p.id} value={p.id}>{p.name}</option>
              )}
            </select>
          </label>

          <label>Batas maksimal diskon (Rp, opsional)
            <input type="number" min="1" value={form.max_discount}
              onChange={e => setForm({ ...form, max_discount: e.target.value })} />
          </label>

          <label>Kuota promo (kosong = tanpa batas)
            <input type="number" min="1" value={form.quota}
              onChange={e => setForm({ ...form, quota: e.target.value })} />
          </label>

          <label>Batas per pelanggan (kosong = tanpa batas)
            <input type="number" min="1" value={form.per_customer_limit}
              onChange={e => setForm({ ...form, per_customer_limit: e.target.value })} />
          </label>

          <label>Mulai promo
            <input required type="datetime-local" value={form.starts_at}
              onChange={e => setForm({ ...form, starts_at: e.target.value })} />
          </label>

          <label>Akhir promo
            <input required type="datetime-local" value={form.ends_at}
              onChange={e => setForm({ ...form, ends_at: e.target.value })} />
          </label>

          <label className="po-check">
            <input type="checkbox" checked={form.is_active}
              onChange={e => setForm({ ...form, is_active: e.target.checked })} />
            Aktifkan promo
          </label>

          <div className="order-actions">
            <button className="primary-btn" disabled={saving}>
              {saving ? "Menyimpan..." : form.id ? "Simpan Perubahan" : "Buat Promo"}
            </button>
            <button type="button" className="ghost-btn" onClick={() => {
              setForm(blank()); setProductIds([]);
            }}>Reset Form</button>
          </div>
        </form>
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="order-card-head">
          <div>
            <h2>Daftar Promo</h2>
            <p className="muted">Promo yang tersimpan di database Website A.</p>
          </div>
          <button className="ghost-btn" onClick={() => void load()} disabled={loading}>Muat ulang</button>
        </div>

        {loading ? <p>Memuat promo...</p> : (
          <div className="table-scroll">
            <table>
              <thead><tr>
                <th>Nama</th><th>Jenis</th><th>Kode</th><th>Penggunaan</th><th>Status</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {promos.map(p => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.type.replaceAll("_", " ")}</td>
                    <td>{p.code ?? "Otomatis"}</td>
                    <td>{p.used_count}{p.quota ? ` / ${p.quota}` : ""}</td>
                    <td>{p.archived_at ? "Diarsipkan" : p.is_active ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div className="order-actions">
                        <button className="secondary-action" onClick={() => edit(p)}>Edit</button>
                        {!p.archived_at && <button className="danger-action" disabled={saving} onClick={() => void archive(p.id)}>Arsipkan</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {promos.length === 0 && <tr><td colSpan={6}>Belum ada promo.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
