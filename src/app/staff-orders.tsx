
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import LogoutButton from "./dashboard/logout-button";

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
  incoming_order_items: {
    id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    is_free_item: boolean;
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
  new Date(value).toLocaleString("id-ID");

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
        total_amount,event_name,
        incoming_order_items(
          id,product_name,quantity,unit_price,
          line_total,is_free_item
        )
      `)
      .order("order_created_at", { ascending: false })
      .limit(100);

    if (mode === "production") {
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

    const timer = window.setInterval(() => {
      void loadOrders();
    }, 15000);

    return () => {
      window.clearInterval(timer);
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

  const pending = orders.filter(
    (o) => o.order_status === "PENDING"
  ).length;

  const processing = orders.filter(
    (o) => o.order_status === "PROCESSING"
  ).length;

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark small">S</span>
          <span>
            SRUPUTT
            <small>
              {mode === "cashier" ? "CASHIER" : "PRODUCTION"}
            </small>
          </span>
        </Link>

        <div className="user-area">
          {isSuperAdmin && (
            <Link href="/dashboard" className="ghost-btn">
              Admin
            </Link>
          )}
          <span>{profileName}</span>
          <LogoutButton />
        </div>
      </header>

      <section className="page-heading">
        <p className="eyebrow">SRUPUTT STORE</p>
        <h1>
          {mode === "cashier" ? "Dashboard Kasir" : "Produksi Pesanan"}
        </h1>
        <p className="muted">
          Pesanan diperbarui otomatis setiap 15 detik.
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
          orders.map((order) => {
            const actions: { label: string; action: Action }[] = [];

            if (mode === "cashier") {
              if (
                order.payment_status === "UNPAID" &&
                order.order_status === "PENDING"
              ) {
                actions.push(
                  { label: "Konfirmasi pembayaran", action: "VERIFY_PAYMENT" },
                  { label: "Batalkan", action: "CANCEL_ORDER" }
                );
              }
            } else {
              if (
                order.payment_status === "PAID" &&
                order.order_status === "PENDING"
              ) {
                actions.push({
                  label: "Mulai proses",
                  action: "START_PREPARING",
                });
              }

              if (
                order.payment_status === "PAID" &&
                ["PENDING", "PROCESSING"].includes(order.order_status)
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

                <h3>{order.customer_name}</h3>
                <p className="muted">
                  {dateText(order.order_created_at)}
                </p>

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
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
