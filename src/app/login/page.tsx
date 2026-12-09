
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LoginForm from "./login-form";

export default async function LoginPage() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!error && userId) {
    const { data: profile } = await supabase
      .from("admin_profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (profile?.role === "ADMIN") redirect("/dashboard");
    if (profile?.role === "CASHIER") redirect("/cashier");
    if (profile?.role === "PRODUCTION") redirect("/production");
  }

  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="brand-mark">S</div>
        <p className="eyebrow">SRUPUTT STORE</p>
        <h1>Staff Login</h1>
        <p className="muted">
          Masuk sesuai akun dan hak akses masing-masing.
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
