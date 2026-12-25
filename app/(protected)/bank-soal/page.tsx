"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Folder, FileText, Search, Upload } from "lucide-react";

type Berkas = {
  id: string;
  examId: string;
  fileName: string;
  subject: string;
  className: string;
  total: number;
};

export default function BankSoalPage() {
  const [files, setFiles] = useState<Berkas[]>([]);
  const [message, setMessage] = useState("Memuat...");
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/bank-soal", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const rows: Berkas[] = await res.json();
        setFiles(rows);
        setMessage(rows.length ? "" : "Belum ada berkas soal.");
      })
      .catch(() => setMessage("Gagal memuat berkas soal."));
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

      {message && <p className="text-sm text-slate-500">{message}</p>}

      {!message && filtered.length === 0 && (
        <p className="text-sm text-slate-500">Tidak ada berkas yang cocok dengan pencarian.</p>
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