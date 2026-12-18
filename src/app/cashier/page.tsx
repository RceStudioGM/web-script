import { requireCashier } from "@/lib/auth";
import StaffOrders, { type IncomingOrder } from "../staff-orders";

export const dynamic = "force-dynamic";

export default async function CashierPage() {
  const { supabase, profile } = await requireCashier();
  const { data, error } = await supabase
    .from("incoming_orders")
    .select(`
      id,source_order_id,order_code,customer_name,
      customer_phone,order_created_at,order_status,
      payment_status,total_items,subtotal,discount_total,
      total_amount,event_name,event_date,po_release_date,
      is_preorder,schedule_note,
      incoming_order_items(id,product_name,quantity,unit_price,line_total,is_free_item,extra_shot_qty,extra_shot_unit_price)
    `)
    .or("payment_status.eq.UNPAID,and(payment_status.eq.PAID,order_status.neq.COMPLETED)")
    .order("order_created_at", { ascending: false })
    .limit(100);

  return <StaffOrders mode="cashier" profileName={profile.full_name} isSuperAdmin={profile.isSuperAdmin} initialOrders={(data ?? []) as unknown as IncomingOrder[]} initialError={Boolean(error)} />;
}
