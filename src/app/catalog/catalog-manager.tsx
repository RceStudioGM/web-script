"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AppNav from "../app-nav";

type Tab = "products" | "events" | "slots";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_active: boolean;
  extra_shot_enabled: boolean;
};

type EventItem = {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  event_date: string;
  is_published: boolean;
};

type PickupSlot = {
  id: string;
  event_id: string;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  is_active: boolean;
};

type CatalogData = {
  products: Product[];
  events: EventItem[];
  pickup_slots: PickupSlot[];
};

const emptyData: CatalogData = {
  products: [],
  events: [],
  pickup_slots: [],
};

export default function CatalogManager({
  profileName,
}: {
  profileName: string;
}) {
    const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("products");
  const [data, setData] = useState<CatalogData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const [product, setProduct] = useState({
    id: "",
    name: "",
    description: "",
    price: "",
    image_url: "",
    is_active: true,
    extra_shot_enabled: false,
  });

  const [event, setEvent] = useState({
    id: "",
    name: "",
    slug: "",
    description: "",
    event_date: "",
    is_published: false,
  });

  const [slot, setSlot] = useState({
    id: "",
    event_id: "",
    starts_at: "",
    ends_at: "",
    capacity: "",
    is_active: true,
  });

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setNotice("");

    const { data: result, error } = await supabase.functions.invoke(
      "manage-catalog",
      { body: { action: "LIST_CATALOG" } },
    );

    if (error || !result?.ok) {
      setNotice(result?.error || error?.message || "Gagal memuat katalog.");
      setLoading(false);
      return;
    }

    setData({
      products: result.products ?? [],
      events: result.events ?? [],
      pickup_slots: result.pickup_slots ?? [],
    });
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  async function submit(action: string, payload: Record<string, unknown>) {
    setSaving(true);
    setNotice("");

    const { data: result, error } = await supabase.functions.invoke(
      "manage-catalog",
      { body: { action, ...payload } },
    );

    setSaving(false);

    if (error || !result?.ok) {
      setNotice(result?.error || error?.message || "Penyimpanan gagal.");
      return;
    }

    setNotice("Berhasil disimpan.");
    await loadCatalog();
  }

  function editProduct(item: Product) {
    setProduct({
      id: item.id,
      name: item.name,
      description: item.description ?? "",
      price: String(item.price),
      image_url: item.image_url ?? "",
      is_active: item.is_active,
      extra_shot_enabled: item.extra_shot_enabled === true,
    });
    setTab("products");
  }

  function editEvent(item: EventItem) {
    setEvent({
      id: item.id,
      name: item.name,
      slug: item.slug ?? "",
      description: item.description ?? "",
      event_date: item.event_date,
      is_published: item.is_published,
    });
    setTab("events");
  }

  function editSlot(item: PickupSlot) {
    setSlot({
      id: item.id,
      event_id: item.event_id,
      starts_at: item.starts_at.slice(0, 16),
      ends_at: item.ends_at.slice(0, 16),
      capacity: item.capacity == null ? "" : String(item.capacity),
      is_active: item.is_active,
    });
    setTab("slots");
  }

  return (
    <main className="shell">
      <AppNav active="admin" profileName={profileName} />

      <section className="page-heading">
        <p className="eyebrow">ADMINISTRATOR</p>
        <h1>Manajemen Katalog</h1>
        <p className="muted">
          Kelola produk, event, dan jadwal pengambilan pesanan.
        </p>
      </section>

      <nav className="order-actions" aria-label="Menu katalog">
        <button className={tab === "products" ? "action-btn" : "secondary-action"} onClick={() => setTab("products")}>Produk</button>
        <button className={tab === "events" ? "action-btn" : "secondary-action"} onClick={() => setTab("events")}>Event</button>
        <button className={tab === "slots" ? "action-btn" : "secondary-action"} onClick={() => setTab("slots")}>Pickup Slot</button>
        <button className="ghost-btn" onClick={() => void loadCatalog()} disabled={loading}>Muat ulang</button>
      </nav>

      {notice && <p className="order-notice" role="status">{notice}</p>}

      {loading ? (
        <section className="panel"><p>Memuat data katalog...</p></section>
      ) : (
        <>
          {tab === "products" && (
            <section className="panel" style={{ marginTop: 18 }}>
              <h2>{product.id ? "Edit Produk" : "Tambah Produk"}</h2>
              <form className="po-form" onSubmit={(e) => {
                e.preventDefault();
                void submit("SAVE_PRODUCT", {
                  ...product,
                  price: Number(product.price),
                  id: product.id || undefined,
                });
              }}>
                <label>Nama produk
                  <input required minLength={2} maxLength={150} value={product.name} onChange={(e) => setProduct({ ...product, name: e.target.value })} />
                </label>
                <label>Deskripsi
                  <textarea value={product.description} onChange={(e) => setProduct({ ...product, description: e.target.value })} />
                </label>
                <label>Harga (Rupiah)
                  <input required type="number" min="0" step="1" value={product.price} onChange={(e) => setProduct({ ...product, price: e.target.value })} />
                </label>
                <label>URL gambar
                  <input type="url" value={product.image_url} onChange={(e) => setProduct({ ...product, image_url: e.target.value })} />
                </label>
                <label className="po-check">
                  <input type="checkbox" checked={product.is_active} onChange={(e) => setProduct({ ...product, is_active: e.target.checked })} />
                  Produk aktif
                </label>
                <label className="po-check">
                  <input type="checkbox" checked={product.extra_shot_enabled} onChange={(e) => setProduct({ ...product, extra_shot_enabled: e.target.checked })} />
                  Izinkan Extra Shot (+Rp5.000 per shot)
                </label>
                <div className="order-actions">
                  <button className="primary-btn" disabled={saving}>Simpan Produk</button>
                  <button type="button" className="ghost-btn" onClick={() => setProduct({ id: "", name: "", description: "", price: "", image_url: "", is_active: true, extra_shot_enabled: false })}>Reset</button>
                </div>
              </form>

              <div className="table-scroll">
                <table>
                  <thead><tr><th>Produk</th><th>Harga</th><th>Status</th><th>Extra Shot</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {data.products.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>Rp {item.price.toLocaleString("id-ID")}</td>
                        <td>{item.is_active ? "Aktif" : "Nonaktif"}</td>
                        <td>{item.extra_shot_enabled ? "Diizinkan" : "Tidak"}</td>
                        <td><button className="secondary-action" onClick={() => editProduct(item)}>Edit</button></td>
                      </tr>
                    ))}
                    {data.products.length === 0 && <tr><td colSpan={5}>Belum ada produk.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === "events" && (
            <section className="panel" style={{ marginTop: 18 }}>
              <h2>{event.id ? "Edit Event" : "Tambah Event"}</h2>
              <form className="po-form" onSubmit={(e) => {
                e.preventDefault();
                const slug = event.slug.trim()
                  ? event.slug.trim().toLowerCase()
                  : event.name.trim().toLowerCase()
                      .normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")
                      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                void submit("SAVE_EVENT", { ...event, slug, id: event.id || undefined });
              }}>
                <label>Nama event
                  <input required minLength={2} maxLength={150} value={event.name} onChange={(e) => setEvent({ ...event, name: e.target.value })} />
                </label>
                <label>Slug
                  <input value={event.slug} onChange={(e) => setEvent({ ...event, slug: e.target.value })} />
                </label>
                <label>Deskripsi
                  <textarea value={event.description} onChange={(e) => setEvent({ ...event, description: e.target.value })} />
                </label>
                <label>Tanggal event
                  <input required type="date" value={event.event_date} onChange={(e) => setEvent({ ...event, event_date: e.target.value })} />
                </label>
                <label className="po-check">
                  <input type="checkbox" checked={event.is_published} onChange={(e) => setEvent({ ...event, is_published: e.target.checked })} />
                  Publikasikan event
                </label>
                <div className="order-actions">
                  <button className="primary-btn" disabled={saving}>Simpan Event</button>
                  <button type="button" className="ghost-btn" onClick={() => setEvent({ id: "", name: "", slug: "", description: "", event_date: "", is_published: false })}>Reset</button>
                </div>
              </form>

              <div className="table-scroll">
                <table>
                  <thead><tr><th>Event</th><th>Tanggal</th><th>Status</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {data.events.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{item.event_date}</td>
                        <td>{item.is_published ? "Published" : "Draft"}</td>
                        <td><button className="secondary-action" onClick={() => editEvent(item)}>Edit</button></td>
                      </tr>
                    ))}
                    {data.events.length === 0 && <tr><td colSpan={4}>Belum ada event.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === "slots" && (
            <section className="panel" style={{ marginTop: 18 }}>
              <h2>{slot.id ? "Edit Pickup Slot" : "Tambah Pickup Slot"}</h2>
              <form className="po-form" onSubmit={(e) => {
                e.preventDefault();
                void submit("SAVE_PICKUP_SLOT", {
                  ...slot,
                  capacity: slot.capacity ? Number(slot.capacity) : null,
                  starts_at: new Date(slot.starts_at).toISOString(),
                  ends_at: new Date(slot.ends_at).toISOString(),
                  id: slot.id || undefined,
                });
              }}>
                <label>Event
                  <select required value={slot.event_id} onChange={(e) => setSlot({ ...slot, event_id: e.target.value })}>
                    <option value="">Pilih event</option>
                    {data.events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>Mulai
                  <input required type="datetime-local" value={slot.starts_at} onChange={(e) => setSlot({ ...slot, starts_at: e.target.value })} />
                </label>
                <label>Selesai
                  <input required type="datetime-local" value={slot.ends_at} onChange={(e) => setSlot({ ...slot, ends_at: e.target.value })} />
                </label>
                <label>Kapasitas (kosong = tanpa batas)
                  <input type="number" min="1" step="1" value={slot.capacity} onChange={(e) => setSlot({ ...slot, capacity: e.target.value })} />
                </label>
                <label className="po-check">
                  <input type="checkbox" checked={slot.is_active} onChange={(e) => setSlot({ ...slot, is_active: e.target.checked })} />
                  Slot aktif
                </label>
                <div className="order-actions">
                  <button className="primary-btn" disabled={saving}>Simpan Slot</button>
                  <button type="button" className="ghost-btn" onClick={() => setSlot({ id: "", event_id: "", starts_at: "", ends_at: "", capacity: "", is_active: true })}>Reset</button>
                </div>
              </form>

              <div className="table-scroll">
                <table>
                  <thead><tr><th>Event</th><th>Mulai</th><th>Selesai</th><th>Kapasitas</th><th>Status</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {data.pickup_slots.map((item) => (
                      <tr key={item.id}>
                        <td>{data.events.find((ev) => ev.id === item.event_id)?.name ?? "Event"}</td>
                        <td>{new Date(item.starts_at).toLocaleString("id-ID")}</td>
                        <td>{new Date(item.ends_at).toLocaleString("id-ID")}</td>
                        <td>{item.capacity ?? "Tanpa batas"}</td>
                        <td>{item.is_active ? "Aktif" : "Nonaktif"}</td>
                        <td><button className="secondary-action" onClick={() => editSlot(item)}>Edit</button></td>
                      </tr>
                    ))}
                    {data.pickup_slots.length === 0 && <tr><td colSpan={6}>Belum ada pickup slot.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
