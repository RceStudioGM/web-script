import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type StaffRole = "ADMIN" | "CASHIER" | "PRODUCTION";

const SUPER_ADMIN_ID = "f33ea9f3-7e31-4fd2-baaf-66fee5c80f54";

export async function requireRole(allowedRoles: StaffRole[]) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("admin_profiles")
    .select("id,full_name,role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    redirect("/login?error=profile-not-found");
  }

  const role = profile.role as StaffRole;
  const isSuperAdmin =
    profile.id === SUPER_ADMIN_ID && role === "ADMIN";

  if (!["ADMIN", "CASHIER", "PRODUCTION"].includes(role)) {
    redirect("/login?error=unauthorized");
  }

  if (role === "ADMIN" && !isSuperAdmin) {
    redirect("/login?error=unauthorized");
  }

  if (!allowedRoles.includes(role)) {
    redirect("/login?error=unauthorized");
  }

  return {
    supabase,
    profile: {
      ...profile,
      role,
      isSuperAdmin,
    },
  };
}

export async function requireAdmin() {
  return requireRole(["ADMIN"]);
}

export async function requireCashier() {
  return requireRole(["ADMIN", "CASHIER"]);
}

export async function requireProduction() {
  return requireRole(["ADMIN", "PRODUCTION"]);
}