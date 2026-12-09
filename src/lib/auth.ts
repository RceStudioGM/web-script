
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type StaffRole = "ADMIN" | "CASHIER" | "PRODUCTION";

export async function requireRole(allowedRoles: StaffRole[]) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("admin_profiles")
    .select("id,full_name,role")
    .eq("id", claims.sub)
    .maybeSingle();

  if (profileError || !profile) {
    redirect("/login?error=profile-not-found");
  }

  if (!allowedRoles.includes(profile.role as StaffRole)) {
    redirect("/login?error=unauthorized");
  }

  return {
    supabase,
    profile: {
      ...profile,
      role: profile.role as StaffRole,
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
