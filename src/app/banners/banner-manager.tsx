"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AppNav from "../app-nav";

type Banner = {
  id: string;
  title: string;
  image_path: string;
  image_url: string;
  target_url: string | null;
  alt_text: string;
  is_active: boolean;
  sort_order: number;
};

type ProductOption = {
  id: string;
  name: string;
  price: number;
  is_active: boolean;
};

function productTarget(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `/produk/${slug}`;
}

const blank = {
  title: "",
  target_url: "/produk",
  alt_text: "Banner promosi SRUPUTT",
  is_active: true,
  sort_order: "0",
};

export default function BannerManager({ profileName }: { profileName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Banner[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [productError, setProductError] = useState("");
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [savedPreview, setSavedPreview] = useState<Banner | null>(null);
  const [filePreview, setFilePreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!file) {
      setFilePreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("banner_ads")
      .select("*")
      .order("sort_order")
      .order("created_at", { ascending: false });

    if (error) setNotice(`Gagal memuat banner: ${error.message}`);
    else setItems((data ?? []) as Banner[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;

    async function loadProducts() {
      try {
        const response = await fetch("/api/promotions", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !result.ok) {
          throw new Error(result.error || "Gagal mengambil katalog produk.");
        }

        if (active) {
          setProducts(
            (result.products ?? []).filter(
              (product: ProductOption) => product.is_active
            )
          );
          setProductError("");
        }
      } catch (error) {
        if (active) {
          setProductError(
            error instanceof Error
              ? error.message
              : "Daftar produk tidak dapat dimuat."
          );
        }
      }
    }

    void loadProducts();

    return () => {
      active = false;
    };
  }, []);

  const previewImage =
    filePreview ||
    editing?.image_url ||
    savedPreview?.image_url ||
    "";

  const previewTitle =
    form.title.trim() ||
    editing?.title ||
    savedPreview?.title ||
    "Judul banner kamu";

  const previewAlt =
    form.alt_text.trim() || "Banner promosi SRUPUTT";

  function reset() {
    setEditing(null);
    setForm(blank);
    setFile(null);
    setSavedPreview(null);
    setNotice("");
  }

  function edit(item: Banner) {
    setEditing(item);
    setSavedPreview(item);
    setForm({
      title: item.title,
      target_url: item.target_url ?? "/produk",
      alt_text: item.alt_text,
      is_active: item.is_active,
      sort_order: String(item.sort_order),
    });
    setFile(null);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setNotice("");

    let imagePath = editing?.image_path ?? "";
    let imageUrl = editing?.image_url ?? "";

    if (file) {
      const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];

      if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
        setNotice("Format JPG, PNG, WEBP, AVIF maksimal 5 MB.");
        setSaving(false);
        return;
      }

      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${crypto.randomUUID()}.${ext}`;

      const upload = await supabase.storage
        .from("promotional-banners")
        .upload(path, file, {
          contentType: file.type,
          upsert: false,
        });

      if (upload.error) {
        setNotice(`Upload gambar gagal: ${upload.error.message}`);
        setSaving(false);
        return;
      }

      imagePath = path;
      imageUrl = supabase.storage
        .from("promotional-banners")
        .getPublicUrl(path).data.publicUrl;
    }

    if (!imagePath || !imageUrl) {
      setNotice("Pilih gambar banner terlebih dahulu.");
      setSaving(false);
      return;
    }

    const payload = {
      title: form.title.trim(),
      image_path: imagePath,
      image_url: imageUrl,
      target_url: form.target_url.trim() || null,
      alt_text: form.alt_text.trim() || "Banner promosi SRUPUTT",
      is_active: form.is_active,
      sort_order: Number(form.sort_order) || 0,
    };

    const result = editing
      ? await supabase.from("banner_ads")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single()
      : await supabase.from("banner_ads")
          .insert(payload)
          .select("*")
          .single();

    if (result.error) {
      setNotice(`Gagal menyimpan banner: ${result.error.message}`);

      if (file) {
        await supabase.storage.from("promotional-banners").remove([imagePath]);
      }

      setSaving(false);
      return;
    }

    const saved = result.data as Banner;
    setSavedPreview(saved);
    setEditing(saved);
    setFile(null);
    setForm({
      title: saved.title,
      target_url: saved.target_url ?? "/produk",
      alt_text: saved.alt_text,
      is_active: saved.is_active,
      sort_order: String(saved.sort_order),
    });

    if (file && editing && editing.image_path !== imagePath) {
      await supabase.storage
        .from("promotional-banners")
        .remove([editing.image_path]);
    }

    setNotice("Banner berhasil disimpan. Preview menampilkan hasil terbaru.");
    await load();
    setSaving(false);
  }

  async function toggle(item: Banner) {
    const { error } = await supabase.from("banner_ads")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);

    setNotice(error
      ? `Gagal mengubah status: ${error.message}`
      : "Status banner berhasil diperbarui.");

    await load();
  }

  async function remove(item: Banner) {
    if (!window.confirm(`Hapus banner "${item.title}" beserta gambarnya?`)) return;

    const { error } = await supabase.from("banner_ads")
      .delete()
      .eq("id", item.id);

    if (error) {
      setNotice(`Gagal menghapus banner: ${error.message}`);
    } else {
      await supabase.storage.from("promotional-banners")
        .remove([item.image_path]);

      setNotice("Banner berhasil dihapus.");

      if (editing?.id === item.id) reset();
      if (savedPreview?.id === item.id) setSavedPreview(null);
    }

    await load();
  }

  return (
    <main className="shell">
      <AppNav active="banner" profileName={profileName} />

      <section className="page-heading">
        <p className="eyebrow">WEBSITE CONTENT</p>
        <h1>Manajemen Banner</h1>
        <p className="muted">
          Buat banner promosi dan lihat hasilnya sebelum ditampilkan di Website A.
        </p>
      </section>

      <section className="banner-workspace">
        <div className="panel banner-editor">
          <h2>{editing ? "Edit Banner" : "Tambah Banner"}</h2>
          <p className="muted">Perubahan form akan langsung terlihat di preview.</p>

          <form className="po-form" onSubmit={save}>
            <label>Nama banner
              <input required value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })} />
            </label>

            <label>Gambar banner (maksimal 5 MB)
              <input type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                required={!editing}
                onChange={e => setFile(e.target.files?.[0] ?? null)} />
            </label>

            <label>Alt text
              <input value={form.alt_text}
                onChange={e => setForm({ ...form, alt_text: e.target.value })} />
            </label>

            <label>Tujuan banner
              <select
                value={form.target_url}
                onChange={e => setForm({ ...form, target_url: e.target.value })}
              >
                <option value="/produk">Semua produk</option>
                {products.map(product => (
                  <option key={product.id} value={productTarget(product.name)}>
                    {product.name}
                  </option>
                ))}
                {form.target_url &&
                  form.target_url !== "/produk" &&
                  !products.some(
                    product => productTarget(product.name) === form.target_url
                  ) && (
                    <option value={form.target_url}>
                      Link tersimpan: {form.target_url}
                    </option>
                  )}
              </select>
            </label>
            {productError && (
              <p className="order-notice" role="status">
                Katalog produk belum tersedia: {productError}
              </p>
            )}

            <label>Urutan tampil
              <input type="number" value={form.sort_order}
                onChange={e => setForm({ ...form, sort_order: e.target.value })} />
            </label>

            <label className="po-check">
              <input type="checkbox" checked={form.is_active}
                onChange={e => setForm({ ...form, is_active: e.target.checked })} />
              Aktifkan banner
            </label>

            <div className="order-actions">
              <button className="primary-btn" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Banner"}
              </button>
              <button type="button" className="ghost-btn" onClick={reset}>
                Banner Baru / Reset
              </button>
            </div>
          </form>

          {notice && <p className="order-notice" role="status">{notice}</p>}
        </div>

        <aside className="panel banner-preview-panel">
          <div className="banner-preview-heading">
            <div>
              <p className="eyebrow">LIVE PREVIEW</p>
              <h2>Pratinjau Banner</h2>
            </div>
            <span className={`banner-preview-status ${form.is_active ? "is-active" : ""}`}>
              {form.is_active ? "Aktif" : "Nonaktif"}
            </span>
          </div>

          <div className="banner-preview-canvas">
            {previewImage ? (
              <img src={previewImage} alt={previewAlt} />
            ) : (
              <div className="banner-preview-empty">
                <span>Preview gambar</span>
                <small>Pilih gambar untuk melihat banner di sini.</small>
              </div>
            )}
          </div>

          <div className="banner-preview-info">
            <strong>{previewTitle}</strong>
            <span>Link tujuan: {form.target_url || "Belum diatur"}</span>
            <span>Urutan: {form.sort_order || "0"}</span>
          </div>

          <p className="muted banner-preview-note">
            Preview ini menunjukkan gambar banner yang akan digunakan di Website A.
          </p>
        </aside>
      </section>

      <section className="panel banner-list-panel">
        <h2>Banner Tersimpan</h2>
        {loading ? <p>Memuat...</p> : (
          <div className="banner-saved-grid">
            {items.map(item => (
              <article className="banner-saved-item" key={item.id}>
                <img src={item.image_url} alt={item.alt_text} />
                <div className="banner-saved-info">
                  <strong>{item.title}</strong>
                  <span>
                    Urutan {item.sort_order} · {item.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <div className="order-actions">
                  <button className="secondary-action" onClick={() => edit(item)}>
                    Edit / Preview
                  </button>
                  <button className="secondary-action" onClick={() => void toggle(item)}>
                    {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button className="ghost-btn" onClick={() => void remove(item)}>
                    Hapus
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {!loading && items.length === 0 && <p className="muted">Belum ada banner.</p>}
      </section>
    </main>
  );
}
