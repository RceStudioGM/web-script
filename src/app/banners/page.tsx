import { requireAdmin } from "@/lib/auth";
import BannerManager from "./banner-manager";

export const dynamic = "force-dynamic";

export default async function BannersPage() {
  const { profile } = await requireAdmin();
  return <BannerManager profileName={profile.full_name} />;
}
