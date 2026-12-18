"use client";

import { useCallback, useEffect, useState } from "react";

type Archive = {
  id: string;
  archive_type: "CURRENT" | "FINAL";
  file_name: string;
  receipt_count: number;
  period_start: string | null;
  period_end: string;
  created_at: string;
  download_url: string | null;
};

type ArchiveMode = "CURRENT" | "FINAL";

export default function ReceiptArchivePanel() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [busy, setBusy] = useState<ArchiveMode | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const loadArchives = useCallback(async () => {
    try {
      const response = await fetch("/api/receipts/archive", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Gagal memuat arsip.");
      }

      setArchives(result.archives ?? []);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Gagal memuat arsip."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArchives();
  }, [loadArchives]);

  function download(url: string, fileName: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function createArchive(mode: ArchiveMode) {
    setBusy(mode);
    setNotice("");

    try {
      const response = await fetch("/api/receipts/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Pembuatan ZIP gagal.");
      }

      download(result.downloadUrl, result.fileName);

      setNotice(
        `${result.receiptCount} struk berhasil dimasukkan ke ZIP. ` +
        "Arsip juga sudah disimpan di Supabase Storage."
      );

      await loadArchives();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Pembuatan ZIP gagal."
      );
    } finally {
      setBusy(null);
    }
  }

  const dateText = (value: string | null) =>
    value
      ? new Date(value).toLocaleString("id-ID", {
          timeZone: "Asia/Jakarta",
        })
      : "-";

  return (
    <section className="panel" style={{ marginBottom: 18 }}>
      <h2>Arsip ZIP Semua Struk</h2>
      <p className="muted">
        Setiap ZIP berisi satu PDF untuk setiap transaksi dan satu file
        daftar transaksi CSV. File arsip disimpan secara privat di Supabase.
      </p>

      <div
        className="order-actions"
        style={{ flexWrap: "wrap", marginTop: 14 }}
      >
        <button
          type="button"
          className="primary-btn"
          disabled={busy !== null}
          onClick={() => void createArchive("CURRENT")}
        >
          {busy === "CURRENT"
            ? "Membuat ZIP..."
            : "Download Semua Struk (.ZIP)"}
        </button>

        <button
          type="button"
          className="secondary-action"
          disabled={busy !== null}
          onClick={() => void createArchive("FINAL")}
        >
          {busy === "FINAL"
            ? "Menyimpan arsip final..."
            : "Simpan Arsip Final"}
        </button>
      </div>

      <p className="muted" style={{ marginTop: 10 }}>
        Arsip final hanya dapat dibuat setelah tanggal event terakhir
        berakhir menurut waktu WIB.
      </p>

      {notice && (
        <p className="order-notice" role="status" aria-live="polite">
          {notice}
        </p>
      )}

      <div style={{ marginTop: 18 }}>
        <h3>Arsip tersimpan di Supabase</h3>

        {loading ? (
          <p className="muted">Memuat riwayat arsip...</p>
        ) : !archives.length ? (
          <p className="muted">Belum ada ZIP yang disimpan.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Jenis</th>
                  <th>Nama file</th>
                  <th>Jumlah struk</th>
                  <th>Dibuat</th>
                  <th>Unduh</th>
                </tr>
              </thead>
              <tbody>
                {archives.map((archive) => (
                  <tr key={archive.id}>
                    <td>
                      {archive.archive_type === "FINAL"
                        ? "ARSIP FINAL"
                        : "ARSIP SEMENTARA"}
                    </td>
                    <td>{archive.file_name}</td>
                    <td>{archive.receipt_count}</td>
                    <td>{dateText(archive.created_at)}</td>
                    <td>
                      {archive.download_url ? (
                        <a
                          className="table-link"
                          href={archive.download_url}
                          download={archive.file_name}
                        >
                          Unduh ZIP
                        </a>
                      ) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
