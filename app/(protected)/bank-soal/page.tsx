"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Folder, FileText, Inbox, Search, Upload } from "lucide-react";

type Berkas = {
  id: string;
  examId: string;
  fileName: string;
  subject: string;
  className: string;
  total: number;
};

const buttonClass =
  "mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#15395D] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0F2C49]";

// Kartu kosong, tampilannya disamakan dengan halaman Ujian
function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#E5EDF5] bg-white px-6 py-14 text-center">
      <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-100">
        <Inbox size={32} className="text-slate-400" />
      </div>
      <h2 className="mt-5 text-lg font-bold text-slate-800">{title}</h2>
      <p className="mt-2 text-sm text-slate-500">{description}</p>
      {children}
    </div>
  );
}

export default function BankSoalPage() {
  const [files, setFiles] = useState<Berkas[]>([]);
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/bank-soal", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const rows: Berkas[] = await res.json();
        setFiles(rows);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  // Semua kata yang diketik harus ada di mapel, nama berkas, atau kelas
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = files.filter((f) => {
    const text = `${f.subject} ${f.fileName} ${f.className}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  const subjects = [...new Set(filtered.map((f) => f.subject))];

  return (
    <section className="mx-auto max-w-[1450px] space-y-3 px-5 pt-6 pb-28 lg:px-8">
      {/* SEARCH + IMPOR */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={17}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari mapel, kelas, atau nama berkas..."
            aria-label="Cari berkas soal"
            className="w-full rounded-xl border border-[#E5EDF5] bg-white py-3 pl-11 pr-4 text-sm text-[#15395D] outline-none focus:border-[#2677C7]"
          />
        </div>

        <Link
          href="/import"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F28B3C] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#E97829]"
        >
          <Upload size={17} />
          Impor Soal
        </Link>
      </div>

      {status === "loading" && <p className="text-sm text-slate-500">Memuat...</p>}

      {status === "error" && (
        <EmptyState
          title="Gagal memuat berkas soal"
          description="Periksa koneksi, lalu coba muat ulang halaman."
        >
          <button type="button" onClick={() => window.location.reload()} className={buttonClass}>
            Muat ulang
          </button>
        </EmptyState>
      )}

      {status === "ready" && files.length === 0 && (
        <EmptyState
          title="Belum ada berkas soal"
          description="Impor berkas soal pertama untuk mengisi bank soal."
        >
          <Link href="/import" className={buttonClass}>
            <Upload size={17} />
            Impor Soal
          </Link>
        </EmptyState>
      )}

      {status === "ready" && files.length > 0 && filtered.length === 0 && (
        <EmptyState
          title="Berkas tidak ditemukan"
          description="Coba gunakan kata kunci yang berbeda."
        >
          <button type="button" onClick={() => setQuery("")} className={buttonClass}>
            Reset pencarian
          </button>
        </EmptyState>
      )}

      {subjects.map((subject) => (
        <details
          key={subject}
          open={words.length > 0 ? true : undefined}
          className="rounded-2xl border border-[#E5EDF5] bg-white p-4"
        >
          <summary className="flex cursor-pointer items-center gap-2 font-bold text-[#15395D]">
            <Folder size={19} className="text-[#2677C7]" />
            {subject}
          </summary>

          <div className="mt-3 space-y-2">
            {filtered.filter((f) => f.subject === subject).map((f) => (
              <Link
                key={f.id}
                href={`/ujian/${f.examId}/edit`}
                className="flex items-center gap-3 rounded-xl border border-[#E5EDF5] p-3 hover:bg-[#F5F8FC]"
              >
                <FileText size={18} className="shrink-0 text-[#2677C7]" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-[#15395D]">{f.fileName}</p>
                  <p className="text-xs text-slate-400">
                    Kelas {f.className} · {f.total} soal
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}