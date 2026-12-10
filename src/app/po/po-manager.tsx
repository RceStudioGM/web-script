"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import LogoutButton from "../dashboard/logout-button";

type EventRow = {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  event_date: string;
  po_release_date: string | null;
  po_note: string | null;
  is_published: boolean;
  order_opens_at: string | null;
  order_closes_at: string | null;
};

function dateInput(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

function dateTimeInput(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function dateTimeIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export default function PoManager({
  profileName,
  isSuperAdmin,
}: {
  profileName: string;
  isSuperAdmin: boolean;
}) {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const supabase = useMemo(() => createClient(), []);

  const loadEvents = useCallback(async () => {
    setBusy("load");
    const { data, error } = await supabase.functions.invoke(
      "manage-event-schedule",
      { body: { action: "LIST_EVENTS" } }
    );
    if (error || !data?.ok) {
      setNotice(error?.message || data?.error || "Gagal memuat event.");
      setBusy("");
      return;
    }
    setEvents((data.events ?? []) as EventRow[]);
    setBusy("");
  }, [supabase]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  async function saveEvent(event: EventRow, form: HTMLFormElement) {
    const values = new FormData(form);
    const eventDate = String(values.get("event_date") || "");
    const releaseDate = String(values.get("po_release_date") || "");
    const opensAt = String(values.get("order_opens_at") || "");
    const closesAt = String(values.get("order_closes_at") || "");
    const poNote = String(values.get("po_note") || "");
    const isPublished = values.get("is_published") === "on";

    if (!eventDate) {
      setNotice("Tanggal Hari H event wajib diisi.");
      return;
    }
    if (releaseDate && releaseDate > eventDate) {
      setNotice("Tanggal PO dibuka tidak boleh melewati tanggal event.");
      return;
    }
    if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) {
      setNotice("Waktu penutupan pemesanan harus setelah waktu pembukaan.");
      return;
    }

    setBusy(event.id);
    setNotice("");
    const { data, error } = await supabase.functions.invoke(
      "manage-event-schedule",
      {
        body: {
          action: "UPDATE_EVENT_DATES",
          event_id: event.id,
          event_date: eventDate,
          po_release_date: releaseDate || null,
          order_opens_at: dateTimeIso(opensAt),
          order_closes_at: dateTimeIso(closesAt),
          po_note: poNote,
          is_published: isPublished,
        },
      }
    );

    if (error || !data?.ok) {
      setNotice(error?.message || data?.error || "Gagal menyimpan jadwal PO.");
      setBusy("");
      return;
    }

    setNotice(`Jadwal ${event.name} berhasil disimpan dan disinkronkan.`);
    await loadEvents();
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand">
          <span className="brand-mark small">S</span>
          <span>SRUPUTT<small>PO SCHEDULE</small></span>
        </Link>
        <div className="user-area">
          <Link href="/cashier" className="ghost-btn">Kasir</Link>
          {isSuperAdmin && <Link href="/dashboard" className="ghost-btn">Admin</Link>}
          <span>{profileName}</span>
          <LogoutButton />
        </div>
      </header>

      <section className="page-heading">
        <p className="eyebrow">PENGATURAN PRE-ORDER</p>
        <h1>Jadwal PO & Hari H</h1>
        <p className="muted">Atur kapan pelanggan boleh memesan dan kapan pesanan PO dibuka untuk kasir/produksi.</p>
      </section>

      {notice && <p className="order-notice" role="status">{notice}</p>}
      {busy === "load" && <p className="muted">Memuat event…</p>}

      <section className="order-grid">
        {!events.length && busy !== "load" ? (
          <article className="panel order-empty">Belum ada event yang tersedia. Buat/publikasikan event terlebih dahulu.</article>
        ) : events.map((event) => (
          <article className="order-card" key={event.id}>
            <div className="order-card-head">
              <div>
                <span className="eyebrow">JADWAL EVENT</span>
                <h3>{event.name}</h3>
              </div>
              <span className="status">{event.is_published ? "PUBLISHED" : "DRAFT"}</span>
            </div>
            {event.description && <p className="muted">{event.description}</p>}
            <form
              className="po-form"
              onSubmit={(e) => {
                e.preventDefault();
                void saveEvent(event, e.currentTarget);
              }}
            >
              <label>Tanggal Hari H event
                <input name="event_date" type="date" required defaultValue={dateInput(event.event_date)} />
              </label>
              <label>PO terbuka untuk kasir pada tanggal
                <input name="po_release_date" type="date" defaultValue={dateInput(event.po_release_date)} />
              </label>
              <p className="muted">Jika tanggal PO dikosongkan, sistem memakai tanggal Hari H event.</p>
              <label>Pelanggan mulai bisa memesan
                <input name="order_opens_at" type="datetime-local" defaultValue={dateTimeInput(event.order_opens_at)} />
              </label>
              <label>Batas akhir pemesanan
                <input name="order_closes_at" type="datetime-local" defaultValue={dateTimeInput(event.order_closes_at)} />
              </label>
              <label>Catatan PO
                <input name="po_note" type="text" maxLength={300} defaultValue={event.po_note ?? ""} placeholder="Contoh: Pengambilan mulai pukul 10.00 WIB" />
              </label>
              <label className="po-check">
                <input name="is_published" type="checkbox" defaultChecked={event.is_published} />
                Tampilkan event di Website A
              </label>
              <button className="primary-btn" type="submit" disabled={busy === event.id}>
                {busy === event.id ? "Menyimpan…" : "Simpan jadwal PO"}
              </button>
            </form>
          </article>
        ))}
      </section>
    </main>
  );
}
