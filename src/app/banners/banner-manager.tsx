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
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("banner_ads")
      .select("*")
      .order("sort_order")
      .order("created_at", { ascending: false });

    if (error) setNotice(error.message);
    else setItems((data ?? []) as Banner[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null);
    setForm(blank);
    setFile(null);
  }

  function edit(item: Banner) {
    setEditing(item);
    setForm({
      title: item.title,
      target_url: item.target_url ?? "/produk",
      alt_text: item.alt_text,
      is_active: item.is_active,
      sort_order: String(item.sort_order),
    });
    setFile(null);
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
        setNotice(upload.error.message);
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
      ? await supabase.from("banner_ads").update(payload).eq("id", editing.id)
      : await supabase.from("banner_ads").insert(payload);

    if (result.error) {
      setNotice(result.error.message);

      if (file) {
        await supabase.storage.from("promotional-banners").remove([imagePath]);
      }
    } else {
      if (editing && file && editing.image_path !== imagePath) {
        await supabase.storage.from("promotional-banners")
          .remove([editing.image_path]);
      }

      setNotice("Banner berhasil disimpan.");
      reset();
      await load();
    }

    setSaving(false);
  }

  async function toggle(item: Banner) {
    const { error } = await supabase.from("banner_ads")
      .update({ is_active: !item.is_active }).eq("id", item.id);

    setNotice(error?.message ?? "Status banner diperbarui.");
    await load();
  }

  async function remove(item: Banner) {
    if (!window.confirm("Hapus banner beserta gambarnya?")) return;

    const { error } = await supabase.from("banner_ads")
      .delete().eq("id", item.id);

    if (error) {
      setNotice(error.message);
    } else {
      await supabase.storage.from("promotional-banners")
        .remove([item.image_path]);
      setNotice("Banner berhasil dihapus.");
      if (editing?.id === item.id) reset();
    }

    await load();
  }

  return (
    <main className="shell">
      <AppNav active="banner" profileName={profileName} />

      <section className="page-heading">
        <p className="eyebrow">WEBSITE CONTENT</p>
        <h1>Manajemen Banner</h1>
        <p className="muted">Kelola iklan Website A secara langsung.</p>
      </section>

      <section className="panel">
        <h2>{editing ? "Edit Banner" : "Tambah Banner"}</h2>

        <form className="po-form" onSubmit={save}>
          <label>Nama banner
            <input required value={form.title}
              onChange={e => setForm({...form,title:e.target.value})} />
          </label>

          <label>Gambar banner (maksimal 5 MB)
            <input type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              required={!editing}
              onChange={e => setFile(e.target.files?.[0] ?? null)} />
          </label>

          {editing && !file && (
            <img src={editing.image_url} alt={editing.alt_text}
              style={{width:"100%",maxHeight:200,objectFit:"contain"}} />
          )}

          <label>Alt text
            <input value={form.alt_text}
              onChange={e => setForm({...form,alt_text:e.target.value})} />
          </label>

          <label>Link tujuan
            <input value={form.target_url}
              onChange={e => setForm({...form,target_url:e.target.value})} />
          </label>

          <label>Urutan tampil
            <input type="number" value={form.sort_order}
              onChange={e => setForm({...form,sort_order:e.target.value})} />
          </label>

          <label className="po-check">
            <input type="checkbox" checked={form.is_active}
              onChange={e => setForm({...form,is_active:e.target.checked})} />
            Aktifkan banner
          </label>

          <div className="order-actions">
            <button className="primary-btn" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Banner"}
            </button>
            <button type="button" className="ghost-btn" onClick={reset}>
              Reset
            </button>
          </div>
        </form>

        {notice && <p className="order-notice" role="status">{notice}</p>}
      </section>

      <section className="panel" style={{marginTop:20}}>
        <h2>Daftar Banner</h2>

        {loading ? <p>Memuat...</p> : items.map(item => (
          <article key={item.id}
            style={{padding:"16px 0",borderBottom:"1px solid var(--line)"}}>
            <img src={item.image_url} alt={item.alt_text}
              style={{width:"100%",maxHeight:180,objectFit:"contain"}} />
            <strong>{item.title}</strong>
            <p className="muted">
              Urutan {item.sort_order} · {item.is_active ? "Aktif" : "Nonaktif"}
            </p>
            <div className="order-actions">
              <button className="secondary-action" onClick={() => edit(item)}>Edit</button>
              <button className="secondary-action" onClick={() => void toggle(item)}>
                {item.is_active ? "Nonaktifkan" : "Aktifkan"}
              </button>
              <button className="ghost-btn" onClick={() => void remove(item)}>Hapus</button>
            </div>
          </article>
        ))}

        {!loading && items.length === 0 && <p>Belum ada banner.</p>}
      </section>
    </main>
  );
}
