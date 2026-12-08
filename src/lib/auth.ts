import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireAdmin() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("admin_profiles")
    .select("id,full_name,role")
    .eq("id", claims.sub)
    .eq("role", "ADMIN")
    .maybeSingle();

  if (!profile) {
    redirect("/login?error=not-admin");
  }

  return { supabase, profile };
}