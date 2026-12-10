import { requireAdmin } from "@/lib/auth";
import CatalogManager from "./catalog-manager";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const { profile } = await requireAdmin();

  return <CatalogManager profileName={profile.full_name} />;
}
