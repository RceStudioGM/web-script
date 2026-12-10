import { requireAdmin } from "@/lib/auth";
import PoManager from "./po-manager";

export const dynamic = "force-dynamic";

export default async function PoSchedulePage() {
  const { profile } = await requireAdmin();

  return (
    <PoManager
      profileName={profile.full_name}
      isSuperAdmin={profile.isSuperAdmin}
    />
  );
}
