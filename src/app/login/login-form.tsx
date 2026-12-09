"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

const SUPER_ADMIN_ID = "9fd8324e-892e-4427-8f16-f72a922ee314";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");

    const supabase = createClient();

    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (loginError || !data.user) {
      setError("Email atau password tidak sesuai.");
      setBusy(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("admin_profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();

    const isSuperAdmin =
      data.user.id === SUPER_ADMIN_ID &&
      profile?.role === "ADMIN";

    const isStaff =
      profile?.role === "CASHIER" ||
      profile?.role === "PRODUCTION";

    if (profileError || (!isSuperAdmin && !isStaff)) {
      await supabase.auth.signOut();
      setError("Akun tidak memiliki hak akses staff.");
      setBusy(false);
      return;
    }

    const destination = isSuperAdmin
      ? "/dashboard"
      : profile.role === "CASHIER"
        ? "/cashier"
        : "/production";

    window.location.href = destination;
  }

  return (
    <form onSubmit={submit} className="form-stack">
      <label>
        Email
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>

      <label>
        Password
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      {error && <p className="error">{error}</p>}

      <button className="primary-btn" disabled={busy}>
        {busy ? "Memproses..." : "Masuk"}
      </button>
    </form>
  );
}