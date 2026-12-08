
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
      .select("id")
      .eq("id", userId)
      .eq("role", "ADMIN")
      .maybeSingle();

    if (profile) {
      redirect("/dashboard");
    }
  }

  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="brand-mark">S</div>
        <p className="eyebrow">SRUPUTT STORE</p>
        <h1>Receipt Admin</h1>
        <p className="muted">
          Masuk untuk mengelola arsip transaksi.
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
