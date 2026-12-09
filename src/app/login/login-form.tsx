
"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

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
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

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

    if (
      profileError ||
      !profile ||
      !["ADMIN", "CASHIER", "PRODUCTION"].includes(profile.role)
    ) {
      await supabase.auth.signOut();
      setError("Akun tidak memiliki hak akses staff.");
      setBusy(false);
      return;
    }

    const destinations: Record<string, string> = {
      ADMIN: "/dashboard",
      CASHIER: "/cashier",
      PRODUCTION: "/production",
    };

    window.location.href = destinations[profile.role];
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
