import { requireAdmin } from "@/lib/auth";
import PromoManager from "./promo-manager";

export const dynamic = "force-dynamic";

export default async function PromotionsPage() {
  const { profile } = await requireAdmin();
  return <PromoManager profileName={profile.full_name} />;
}
