"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, BookOpen, CalendarDays, Clock3, Users, FileText, PencilLine,
  MoreVertical, Play, Square, ClipboardList, GraduationCap, Timer, CheckCircle2,
} from "lucide-react";

import StatusBadge from "@/components/shared/StatusBadge";
import { useExamDetail } from "./useExamDetail";

type ExamDetailClientProps = {
  id: string;
};

const card = "rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6";

export default function ExamDetailClient({ id }: ExamDetailClientProps) {
  const router = useRouter();
  const [showActions, setShowActions] = useState(false);
  const { exam, loading, error } = useExamDetail(id);
  const [deleting, setDeleting] = useState(false);

  if (loading) {
    return <p className="p-6 text-sm text-[#15395D]">Memuat detail ujian...</p>;
  }

  if (error) {
    return <p className="p-6 text-sm text-red-600">{error}</p>;
  }

  if (!exam) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-5 py-10">
        <div className="max-w-sm text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-[#15395D]">
            <BookOpen size={30} />
          </div>
          <h1 className="mt-5 text-xl font-bold text-[#15395D]">Ujian tidak ditemukan</h1>
          <p className="mt-2 text-sm text-gray-500">Data ujian yang kamu cari tidak tersedia.</p>
          <button
            onClick={() => router.push("/ujian")}
            className="mt-5 rounded-xl bg-[#15395D] px-5 py-3 text-sm font-medium text-white"
          >
            Kembali ke Daftar Ujian
          </button>
        </div>
      </div>
    );
  }

  const isLive = exam.status === "Berlangsung";
  const isDone = exam.status === "Selesai";
  const actionLabel = isLive ? "Akhiri Ujian" : isDone ? "Lihat Hasil Ujian" : "Mulai Ujian";
  const ActionIcon = isLive ? Square : isDone ? ClipboardList : Play;

  const handleExamAction = () => {
    if (isDone) {
      router.push(`/hasil-ujian/${exam.id}`);
      return;
    }
    const feature = isLive ? "mengakhiri ujian" : "memulai ujian";
    alert(`Fitur ${feature} akan dikembangkan selanjutnya.`);
  };

  const handleDeleteExam = async () => {
    setShowActions(false);
    if (
      !confirm(
        `Yakin mau hapus ujian "${exam.subject}" beserta semua soalnya? Tindakan ini tidak bisa dibatalkan.`
      )
    ) {
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch(
        `/api/ujian?id=${encodeURIComponent(exam.id)}&hapusUjian=1`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        alert(data?.message ?? "Gagal menghapus ujian");
        return;
      }
      alert(data?.message ?? "Ujian berhasil dihapus");
      router.push("/ujian");
      router.refresh();
    } catch {
      alert("Gagal menghapus ujian");
    } finally {
      setDeleting(false);
    }
  };

  const summary = [
    { label: "Kelas", value: exam.className, icon: GraduationCap },
    { label: "Durasi", value: `${exam.duration} Menit`, icon: Timer },
    { label: "Jumlah Soal", value: `${exam.totalQuestions} Soal`, icon: FileText },
    { label: "Peserta", value: `${exam.totalParticipants} Siswa`, icon: Users },
  ];

  const schedule = [
    { label: "Tanggal Ujian", value: exam.date, icon: CalendarDays },
    { label: "Waktu Pelaksanaan", value: exam.time, icon: Clock3 },
    { label: "Durasi Pengerjaan", value: `${exam.duration} menit`, icon: Timer },
    { label: "Jumlah Soal", value: `${exam.totalQuestions} soal`, icon: FileText },
  ];

  return (
    <section className="px-5 lg:px-8 xl:px-12 pt-6 lg:pt-9 pb-28 lg:pb-12 max-w-[1450px] mx-auto space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <button onClick={() => router.push("/ujian")} className="hover:text-[#15395D]">
          Daftar Ujian
        </button>
        <span>/</span>
        <span className="font-medium text-[#15395D]">Detail Ujian</span>
      </div>

      <section className={card}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
              <BookOpen size={24} />
            </div>
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={exam.status} />
                <span className="rounded-full bg-[#F2F6FB] px-3 py-1 text-[10px] font-medium text-slate-500">
                  {exam.type}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#15395D] sm:text-2xl">{exam.subject}</h2>
              <p className="mt-1 text-sm text-slate-500">Kelas {exam.className}</p>
              {exam.token ? (
                <LinkUjian kode={exam.token} />
              ) : (
                <p className="mt-3 text-xs text-slate-400">
                  Link siswa muncul setelah soal ditambahkan dan pengaturan Exam Lock disimpan.
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-2 sm:shrink-0">
            <button
              onClick={() => router.push(`/ujian/${exam.id}/edit`)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm font-medium text-[#15395D] transition hover:bg-[#F5F8FC] sm:flex-none"
            >
              <PencilLine size={16} />
              Edit Ujian
            </button>

            <div className="relative">
              <button
                onClick={() => setShowActions(!showActions)}
                aria-label="Tindakan lainnya"
                className="flex h-full items-center justify-center rounded-xl border border-[#DCE6F0] px-3 text-[#15395D] hover:bg-[#F5F8FC]"
              >
                <MoreVertical size={19} />
              </button>

              {showActions && (
                <div className="absolute right-0 top-full z-30 mt-2 w-48 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg">
                  <button
                    onClick={() => {
                      setShowActions(false);
                      alert("Fitur duplikasi ujian akan dikembangkan.");
                    }}
                    className="w-full px-4 py-3 text-left text-sm text-gray-600 hover:bg-gray-50"
                  >
                    Duplikasi Ujian
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteExam}
                    disabled={deleting}
                    className="w-full px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    {deleting ? "Menghapus..." : "Hapus Ujian"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-[#EEF2F7] pt-5">
          <p className="text-sm leading-relaxed text-slate-500">{exam.description}</p>
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-base font-bold text-[#15395D]">Ringkasan Ujian</h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summary.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF3FC] text-[#2677C7]">
                <Icon size={18} />
              </div>
              <p className="mt-3 text-xs text-slate-400">{label}</p>
              <p className="mt-1 text-sm font-bold text-[#15395D] sm:text-base">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <div className="mb-5 flex items-center gap-2">
          <CalendarDays size={19} className="text-[#2677C7]" />
          <h3 className="font-bold text-[#15395D]">Jadwal Pelaksanaan</h3>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {schedule.map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <p className="text-xs text-slate-400">{label}</p>
              <div className="mt-2 flex items-center gap-2 text-sm font-medium text-[#15395D]">
                <Icon size={17} className="text-slate-400" />
                {value}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <div className="mb-4 flex items-center gap-2">
          <ClipboardList size={19} className="text-[#2677C7]" />
          <h3 className="font-bold text-[#15395D]">Instruksi Ujian</h3>
        </div>
        <div className="space-y-3">
          {exam.instructions.map((instruction, index) => (
            <div key={instruction} className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EAF3FC] text-xs font-semibold text-[#2677C7]">
                {index + 1}
              </div>
              <p className="pt-0.5 text-sm leading-relaxed text-slate-500">{instruction}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`${card} sm:flex sm:items-center sm:justify-between`}>
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 size={19} className="text-[#21965F]" />
            <h3 className="font-bold text-[#15395D]">Tindakan Ujian</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            {isLive
              ? "Ujian sedang berlangsung. Kamu dapat memantau peserta atau mengakhiri pelaksanaan ujian."
              : isDone
                ? "Ujian telah selesai. Lihat hasil pelaksanaan ujian."
                : "Periksa kembali informasi ujian sebelum memulai pelaksanaannya."}
          </p>
        </div>

        <div className="mt-5 flex w-full flex-col gap-2 sm:mt-0 sm:w-auto">
          {isLive && (
            <>
              <button
                onClick={() => router.push(`/ujian/${exam.id}/pemantauan`)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#15395D] bg-white px-5 py-3 text-sm font-semibold text-[#15395D] transition hover:bg-[#F0F5FA] sm:w-auto"
              >
                <Users size={17} />
                Pantau Ujian
              </button>
              <button
                onClick={() => router.push(`/hasil-ujian/${exam.id}`)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-5 py-3 text-sm font-semibold text-[#15395D] transition hover:bg-[#F5F8FC] sm:w-auto"
              >
                <ClipboardList size={17} />
                Hasil Ujian
              </button>
            </>
          )}
          <button
            onClick={handleExamAction}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition sm:w-auto ${
              isLive ? "bg-red-500 hover:bg-red-600" : "bg-[#15395D] hover:bg-[#102F4D]"
            }`}
          >
            <ActionIcon size={17} />
            {actionLabel}
          </button>
        </div>
      </section>

      <button
        onClick={() => router.push("/ujian")}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-[#15395D]"
      >
        <ArrowLeft size={17} />
        Kembali ke Daftar Ujian
      </button>
    </section>
  );
}

function LinkUjian({ kode }: { kode: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/s/${kode}`;

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard tidak tersedia (mis. diakses lewat http di jaringan lokal).
      prompt("Salin link ujian:", link);
    }
  };

  return (
    <div className="mt-3">
      <p className="text-sm text-slate-500">Link siswa</p>
      <div className="mt-1 flex max-w-md gap-2">
        <input
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
          aria-label="Link ujian untuk siswa"
          className="min-w-0 flex-1 rounded-xl border border-[#DCE6F0] bg-[#F5F8FC] px-3 py-2 text-xs text-slate-600"
        />
        <button
          type="button"
          onClick={salin}
          className="shrink-0 rounded-xl bg-[#15395D] px-4 py-2 text-xs font-semibold text-white"
        >
          {copied ? "Tersalin" : "Salin Link"}
        </button>
      </div>
    </div>
  );
}
