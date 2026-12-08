
"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);

    const { error } = await createClient().auth.signOut();

    if (error) {
      setBusy(false);
      alert("Gagal keluar. Silakan coba lagi.");
      return;
    }

    window.location.replace("/login");
  }

  return (
    <button
      className="ghost-btn"
      onClick={handleLogout}
      disabled={busy}
    >
      {busy ? "Keluar..." : "Keluar"}
    </button>
  );
}
