"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { SiswaLoading } from "@/components/siswa/SiswaStepLayout";
import { clearSiswaSession, useSiswaGuard } from "@/lib/siswa-session";
import { apiRequest } from "@/lib/api";

type Hasil = {
  status: string;
  subject: string;
  type: string;
  answered: number;
  totalQuestions: number;
  submittedAt: string | null;
};

export default function FinishedPage() {
  const router = useRouter();
  const session = useSiswaGuard("selesai");

  const [hasil, setHasil] = useState<Hasil | null>(null);

  useEffect(() => {
    apiRequest<{ exam: Hasil }>("/api/siswa/ujian")
      .then((data) => setHasil(data.exam))
      .catch(() => {});
  }, []);

  if (!session) return <SiswaLoading />;

  const rows = [
    { label: "Nama", value: session.name },
    { label: "Kelas", value: session.className },
    {
      label: "Ujian",
      value: hasil ? `${hasil.subject} - ${hasil.type}` : "-",
    },
    {
      label: "Soal terjawab",
      value: hasil ? `${hasil.answered} dari ${hasil.totalQuestions}` : "-",
    },
    { label: "Dikumpulkan", value: hasil?.submittedAt ? `${hasil.submittedAt} WIB` : "-" },
  ];

  const handleBackToHome = () => {
    fetch("/api/siswa/sesi", { method: "DELETE" }).catch(() => {});
    clearSiswaSession();
    router.replace("/");
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-[460px] rounded-[24px] border border-[#E5EDF5] bg-white p-6 text-center shadow-[0_15px_50px_rgba(21,57,93,0.06)] sm:p-8">

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F7F0] text-[#21965F]">
          <CheckCircle2 size={36} />
        </div>

        <h1 className="mt-5 text-xl font-bold sm:text-2xl">
          {hasil?.status === "LOCKED" ? "Ujian Dikunci" : "Ujian Selesai"}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {hasil?.status === "LOCKED"
            ? "Batas pelanggaran tercapai. Jawaban yang tersimpan tetap tercatat. Hubungi pengawas."
            : "Jawabanmu berhasil dikumpulkan. Terima kasih sudah mengerjakan ujian dengan jujur."}
        </p>

        <dl className="mt-6 divide-y divide-[#EEF2F7] rounded-xl bg-[#F8FAFD] px-4 text-left">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <dt className="text-slate-400">{row.label}</dt>
              <dd className="text-right font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>

        <button
          onClick={handleBackToHome}
          className="mt-6 h-[52px] w-full rounded-xl bg-[#15395D] text-sm font-semibold text-white transition hover:bg-[#102E4C]"
        >
          Kembali ke Halaman Utama
        </button>

      </section>
    </main>
  );
}