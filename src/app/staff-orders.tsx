
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import LogoutButton from "./dashboard/logout-button";
import AppNav from "./app-nav";

export type IncomingOrder = {
  id: string;
  source_order_id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string | null;
  order_created_at: string;
  order_status: string;
  payment_status: string;
  total_items: number;
  subtotal: number;
  discount_total: number;
  total_amount: number;
  event_name: string | null;
  event_date: string | null;
  po_release_date: string | null;
  is_preorder: boolean | null;
  schedule_note: string | null;
  incoming_order_items: {
    id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    is_free_item: boolean;
    extra_shot_qty: number;
    extra_shot_unit_price: number;
  }[];
};

type Mode = "cashier" | "production";
type Action =
  | "VERIFY_PAYMENT"
  | "CANCEL_ORDER"
  | "START_PREPARING"
  | "COMPLETE_ORDER"
  | "SYNC_STATUS";

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n || 0);

const dateText = (value: string) =>
  new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });

const todayWib = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export default function StaffOrders({
  initialOrders,
  profileName,
  mode,
  isSuperAdmin,
  initialError,
}: {
  initialOrders: IncomingOrder[];
  profileName: string;
  mode: Mode;
  isSuperAdmin: boolean;
  initialError: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState(initialOrders);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(
    initialError ? "Gagal memuat pesanan awal." : ""
  );

  const loadOrders = useCallback(async () => {
    let query = supabase
      .from("incoming_orders")
      .select(`
        id,source_order_id,order_code,customer_name,
        customer_phone,order_created_at,order_status,
        payment_status,total_items,subtotal,discount_total,
        total_amount,event_name,event_date,po_release_date,
        is_preorder,schedule_note,
        incoming_order_items(
          id,product_name,quantity,unit_price,
          line_total,is_free_item,extra_shot_qty,extra_shot_unit_price
        )
      `)
      .order("order_created_at", { ascending: false })
      .limit(100);

    if (mode === "cashier") {
      query = query.or(
        "payment_status.eq.UNPAID,and(payment_status.eq.PAID,order_status.neq.COMPLETED)"
      );
    } else {
      query = query.eq("payment_status", "PAID");
    }

    const { data, error } = await query;

    if (error) {
      setNotice("Gagal memperbarui daftar pesanan.");
      return;
    }

    setOrders((data ?? []) as unknown as IncomingOrder[]);
  }, [mode, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`incoming-orders-${mode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "incoming_orders",
        },
        () => {
          void loadOrders();
        }
      )
      .subscribe();

    let refreshing = false;

    const refresh = async () => {
      if (refreshing || document.visibilityState !== "visible") return;

      refreshing = true;
      try {
        await loadOrders();
      } finally {
        refreshing = false;
      }
    };

    // Cadangan Realtime: refresh setiap 5 detik.
    const timer = window.setInterval(() => {
      void refresh();
    }, 5000);

    // Saat pengguna kembali membuka tab, langsung ambil data terbaru.
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      void supabase.removeChannel(channel);
    };
  }, [loadOrders, mode, supabase]);

  async function handleAction(
    order: IncomingOrder,
    action: Action
  ) {
    setBusy(order.source_order_id);
    setNotice("");

    const { data, error } = await supabase.functions.invoke(
      "staff-order-action",
      {
        body: {
          source_order_id: order.source_order_id,
          action,
        },
      }
    );

    if (error || !data?.ok) {
      setNotice(
        error?.message || data?.error || "Tindakan gagal."
      );
      setBusy("");
      return;
    }

    if (data.sync_pending) {
      setNotice(
        `Status ${order.order_code} tersimpan, tetapi sinkronisasi perlu dicoba ulang.`
      );
    } else {
      setNotice(`Pesanan ${order.order_code} berhasil diperbarui.`);
    }

    await loadOrders();
    setBusy("");
  }

  async function removeCancelledOrder(order: IncomingOrder) {
    if (!isSuperAdmin || order.order_status !== "CANCELLED") {
      setNotice("Hanya superadmin yang dapat menghapus pesanan dibatalkan.");
      return;
    }

    const confirmed = window.confirm(
      `Hapus pesanan ${order.order_code} dari Website B? Data pesanan asli di Website A tidak ikut dihapus.`
    );
    if (!confirmed) return;

    setBusy(order.source_order_id);
    setNotice("");

    const { error } = await supabase
      .from("incoming_orders")
      .delete()
      .eq("id", order.id)
      .eq("order_status", "CANCELLED");

    if (error) {
      setNotice(`Gagal menghapus ${order.order_code}: ${error.message}`);
      setBusy("");
      return;
    }

    setOrders((current) => current.filter((item) => item.id !== order.id));
    setNotice(`Pesanan ${order.order_code} berhasil dihapus dari Website B.`);
    setBusy("");
  }

  const pending = orders.filter(
    (o) => o.order_status === "PENDING"
  ).length;

  const processing = orders.filter(
    (o) => o.order_status === "PROCESSING"
  ).length;

  const displayOrders = [...orders].sort((a, b) => {
    const rank = (o: IncomingOrder) =>
      o.order_status === "CANCELLED" ? 2 :
      o.payment_status === "PAID" ? 0 : 1;

    return rank(a) - rank(b) ||
      new Date(b.order_created_at).getTime() -
      new Date(a.order_created_at).getTime();
  });

  return (
    <main className="shell">
      {mode === "cashier" ? (
        <>
          <AppNav active="cashier" profileName={profileName} showAdmin={isSuperAdmin} />
          <div className="app-subnav">
            <Link href="/po" className="ghost-btn">Atur PO</Link>
          </div>
        </>
      ) : (
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark small">S</span>
            <span>SRUPUTT<small>PRODUCTION</small></span>
          </Link>
          <div className="user-area">
            <span>{profileName}</span>
            <LogoutButton />
          </div>
        </header>
      )}

      <section className="page-heading">
        <p className="eyebrow">SRUPUTT STORE</p>
        <h1>
          {mode === "cashier" ? "Dashboard Kasir" : "Produksi Pesanan"}
        </h1>
        <p className="muted">
          Pesanan diperbarui otomatis melalui Realtime dan pengecekan cadangan setiap 5 detik.
        </p>
      </section>

      <section className="stats">
        <article className="stat">
          <span>Total pesanan tampil</span>
          <strong>{orders.length}</strong>
        </article>
        <article className="stat">
          <span>Menunggu</span>
          <strong>{pending}</strong>
        </article>
        <article className="stat">
          <span>Sedang diproses</span>
          <strong>{processing}</strong>
        </article>
      </section>

      {notice && (
        <p className="order-notice" role="status">
          {notice}
        </p>
      )}

      <section className="order-grid">
        {!orders.length ? (
          <div className="panel order-empty">
            Belum ada pesanan.
          </div>
        ) : (
          displayOrders.map((order) => {
            const releaseDate = order.po_release_date || order.event_date;
            const poLocked = Boolean(
              order.is_preorder && releaseDate && todayWib() < releaseDate
            );
            const actions: { label: string; action: Action }[] = [];

            if (mode === "cashier") {
              if (
                order.payment_status === "UNPAID" &&
                order.order_status === "PENDING"
              ) {
                if (!poLocked) {
                  actions.push({
                    label: "Konfirmasi pembayaran",
                    action: "VERIFY_PAYMENT",
                  });
                }
                actions.push({
                  label: "Batalkan",
                  action: "CANCEL_ORDER",
                });
              }

              if (
                order.payment_status === "PAID" &&
                ["PENDING", "PROCESSING"].includes(order.order_status) &&
                !poLocked
              ) {
                actions.push({
                  label: "Selesaikan pesanan",
                  action: "COMPLETE_ORDER",
                });
              }
            } else {
              if (
                order.payment_status === "PAID" &&
                order.order_status === "PENDING" &&
                !poLocked
              ) {
                actions.push({
                  label: "Mulai proses",
                  action: "START_PREPARING",
                });
              }

              if (
                order.payment_status === "PAID" &&
                ["PENDING", "PROCESSING"].includes(order.order_status) &&
                !poLocked
              ) {
                actions.push({
                  label: "Selesaikan pesanan",
                  action: "COMPLETE_ORDER",
                });
              }
            }

            actions.push({
              label: "Sinkronkan ulang",
              action: "SYNC_STATUS",
            });

            return (
              <article className="order-card" key={order.id}>
                <div className="order-card-head">
                  <div>
                    <span className="eyebrow">KODE PESANAN</span>
                    <h2>{order.order_code}</h2>
                  </div>
                  <span className="status">
                    {order.order_status}
                  </span>
                </div>

                {order.is_preorder && (
                  <p className="po-label">PO TERJADWAL</p>
                )}

                <h3>{order.customer_name}</h3>
                <p className="muted">
                  {dateText(order.order_created_at)}
                </p>

                {order.event_name && (
                  <div className="order-meta">
                    <span>Event</span>
                    <strong>{order.event_name}</strong>
                  </div>
                )}

                {order.is_preorder && (
                  <div className="po-schedule">
                    <strong>
                      {poLocked
                        ? "Aksi kasir/produksi terkunci"
                        : "Jadwal PO telah terbuka"}
                    </strong>
                    <span>
                      {order.schedule_note ||
                        `Terbuka pada ${releaseDate || "tanggal event"}`}
                    </span>
                    {releaseDate && (
                      <small>
                        Hari H:{" "}
                        {new Date(`${releaseDate}T00:00:00+07:00`)
                          .toLocaleDateString("id-ID", {
                            dateStyle: "long",
                            timeZone: "Asia/Jakarta",
                          })}
                      </small>
                    )}
                  </div>
                )}

                <div className="order-meta">
                  <span>Pembayaran</span>
                  <strong>{order.payment_status}</strong>
                </div>

                <div className="order-items">
                  {order.incoming_order_items?.map((item) => (
                    <div key={item.id} className="order-item">
                      <span>
                        {item.product_name} × {item.quantity}
                        {item.is_free_item ? " (Gratis)" : ""}
                        {item.extra_shot_qty > 0 && (
                          <small className="muted" style={{ display: "block", marginTop: 4 }}>
                            Extra Shot × {item.extra_shot_qty} per cup
                            {" · "}{idr(item.extra_shot_unit_price || 5000)} / shot
                          </small>
                        )}
                      </span>
                      <strong>{idr(item.line_total)}</strong>
                    </div>
                  ))}
                </div>

                <div className="order-total">
                  <span>Total transaksi</span>
                  <strong>{idr(order.total_amount)}</strong>
                </div>

                <div className="order-actions">
                  {actions.map((item) => (
                    <button
                      key={item.action}
                      className={
                        item.action === "SYNC_STATUS"
                          ? "secondary-action"
                          : "action-btn"
                      }
                      disabled={busy === order.source_order_id}
                      onClick={() =>
                        handleAction(order, item.action)
                      }
                    >
                      {busy === order.source_order_id
                        ? "Memproses..."
                        : item.label}
                    </button>
                  ))}
                  {mode === "cashier" && isSuperAdmin &&
                    order.order_status === "CANCELLED" && (
                      <button
                        className="danger-action"
                        disabled={busy === order.source_order_id}
                        onClick={() => void removeCancelledOrder(order)}
                      >
                        {busy === order.source_order_id ? "Memproses..." : "Hapus Pesanan"}
                      </button>
                    )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
