"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  Info,
  Minus,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react";

import MathText from "@/app/(protected)/ujian/[id]/edit/MathText";

type Props = {
  id: string;
};

type Question = {
  id: string;
  number: number;
  type: string;
  text: string;
  correctAnswer: string | null;
  points: number;
  options: { label: string; text: string }[];
};

type StudentAnswer = {
  questionId: string;
  answerText: string | null;
  answeredAt: string | null;
  status: "correct" | "wrong" | "unanswered" | "essay" | "essay_empty";
  earnedPoints: number | null;
};

type ParticipantResult = {
  id: string;
  name: string;
  nis: string;
  className: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  lockedAt: string | null;
  durationSeconds: number | null;
  answeredCount: number;
  objectiveCorrect: number;
  objectiveWrong: number;
  objectiveUnanswered: number;
  essayAnswered: number;
  earnedObjectivePoints: number;
  objectiveScore: number | null;
  violationsCount: number;
  violations: { type: string; time: string }[];
  answers: StudentAnswer[];
};

type ResultData = {
  exam: {
    id: string;
    title: string;
    subject: string;
    className: string;
    teacherName: string | null;
    type: string;
    publishStatus: string;
    status: string;
    duration: number;
    date: string | null;
    startTime: string | null;
    endTime: string | null;
  };
  summary: {
    totalQuestions: number;
    objectiveCount: number;
    essayCount: number;
    maxObjectivePoints: number;
    totalParticipants: number;
    submittedCount: number;
    inProgressCount: number;
    lockedCount: number;
    notStartedCount: number;
    avgScore: number | null;
    highestScore: number | null;
    lowestScore: number | null;
  };
  questions: Question[];
  participants: ParticipantResult[];
};

type StatusFilter = "ALL" | "SUBMITTED" | "IN_PROGRESS" | "LOCKED" | "NOT_STARTED";
type SortBy = "score_desc" | "score_asc" | "name_asc" | "violations_desc";

const STATUS_LABEL: Record<string, string> = {
  NOT_STARTED: "Belum Mulai",
  IN_PROGRESS: "Mengerjakan",
  SUBMITTED: "Selesai",
  LOCKED: "Terkunci",
};

const STATUS_STYLE: Record<string, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-500",
  IN_PROGRESS: "bg-blue-50 text-blue-600",
  SUBMITTED: "bg-green-50 text-green-700",
  LOCKED: "bg-red-50 text-red-600",
};

const VIOLATION_LABEL: Record<string, string> = {
  TAB_SWITCH: "Pindah tab",
  WINDOW_BLUR: "Jendela kehilangan fokus",
  EXIT_FULLSCREEN: "Keluar layar penuh",
  COPY: "Salin/tempel",
  RIGHT_CLICK: "Klik kanan",
};

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Belum dijadwalkan";

const formatScore = (score: number | null) =>
  score === null ? "-" : Number.isInteger(score) ? String(score) : score.toFixed(1);

const formatDuration = (seconds: number | null) => {
  if (seconds === null || seconds < 0) return "-";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs} dtk`;
  if (secs === 0) return `${mins} mnt`;
  return `${mins} mnt ${secs} dtk`;
};

const scoreTone = (score: number | null) => {
  if (score === null) return "bg-slate-100 text-slate-500";
  if (score >= 75) return "bg-green-50 text-green-700";
  if (score >= 50) return "bg-amber-50 text-amber-700";
  return "bg-red-50 text-red-600";
};

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export default function ResultDetailClient({ id }: Props) {
  const router = useRouter();
  const [data, setData] = useState<ResultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("score_desc");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [selectedStudent, setSelectedStudent] =
    useState<ParticipantResult | null>(null);
  const [modalTab, setModalTab] = useState<"answers" | "violations">("answers");

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const res = await fetch(
          `/api/hasil-ujian?id=${encodeURIComponent(id)}`,
          { cache: "no-store" }
        );
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.message ?? "Gagal memuat hasil ujian");
        setData(body);
        setError("");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat hasil ujian"
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const timer = setTimeout(() => load(false), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const filteredParticipants = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();

    const list = data.participants.filter((p) => {
      const matchesStatus = statusFilter === "ALL" || p.status === statusFilter;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nis.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "score_asc") {
        return (a.objectiveScore ?? 999) - (b.objectiveScore ?? 999);
      }
      if (sortBy === "name_asc") {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "violations_desc") {
        return b.violationsCount - a.violationsCount;
      }
      const diff = (b.objectiveScore ?? -1) - (a.objectiveScore ?? -1);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [data, search, statusFilter, sortBy]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      "No",
      "Nama",
      "NIS",
      "Kelas",
      "Status",
      "Waktu Mulai",
      "Waktu Selesai",
      "Durasi",
      "Soal Terjawab",
      "PG/PGK Benar",
      "Total PG/PGK",
      "Esai Terjawab",
      "Total Esai",
      "Pelanggaran",
      "Skor Objektif (0-100)",
    ];

    const rows = filteredParticipants.map((p, idx) => [
      idx + 1,
      p.name,
      p.nis,
      p.className,
      STATUS_LABEL[p.status] ?? p.status,
      p.startedAt ?? "-",
      p.submittedAt ?? "-",
      formatDuration(p.durationSeconds),
      `${p.answeredCount}/${data.summary.totalQuestions}`,
      p.objectiveCorrect,
      data.summary.objectiveCount,
      p.essayAnswered,
      data.summary.essayCount,
      p.violationsCount,
      p.objectiveScore === null ? "-" : formatScore(p.objectiveScore),
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map(escapeCsvCell).join(";"))
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = data.exam.subject
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    link.href = url;
    link.download = `hasil-ujian-${safeName || data.exam.id}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="px-5 lg:px-8 xl:px-12 pt-8 max-w-[1450px] mx-auto">
        <p className="text-sm text-[#15395D]">Memuat detail hasil ujian...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="px-5 lg:px-8 xl:px-12 pt-8 max-w-[1450px] mx-auto space-y-4">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error || "Data hasil ujian tidak ditemukan."}
        </div>
        <button
          type="button"
          onClick={() => router.push("/hasil-ujian")}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#15395D]"
        >
          <ArrowLeft size={16} />
          Kembali ke Hasil Ujian
        </button>
      </div>
    );
  }

  const { exam, summary, questions } = data;
  const openStudentModal = (
    p: ParticipantResult,
    tab: "answers" | "violations" = "answers"
  ) => {
    setSelectedStudent(p);
    setModalTab(tab);
  };

  return (
    <section className="px-5 lg:px-8 xl:px-12 pt-5 lg:pt-8 pb-28 lg:pb-12 max-w-[1450px] mx-auto space-y-5">
      {/* BREADCRUMB */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <button
          type="button"
          onClick={() => router.push("/hasil-ujian")}
          className="hover:text-[#15395D]"
        >
          Hasil Ujian
        </button>
        <span>/</span>
        <span className="font-medium text-[#15395D]">Detail Hasil</span>
      </div>

      {/* EXAM HEADER */}
      <section className="rounded-[20px] border border-[#E5EDF5] bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
              <BookOpen size={24} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="rounded-full bg-[#F2F6FB] px-3 py-0.5 text-[11px] font-medium text-slate-600">
                  {exam.type}
                </span>
                <span className="rounded-full bg-[#EAF3FC] px-3 py-0.5 text-[11px] font-medium text-[#2677C7]">
                  {exam.status}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#15395D]">
                {exam.subject} — {exam.className}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={14} className="text-slate-400" />
                  {formatDate(exam.date)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 size={14} className="text-slate-400" />
                  {exam.startTime ? `${exam.startTime} - ${exam.endTime ?? "-"} WIB` : "-"} ({exam.duration} mnt)
                </span>
                {exam.teacherName && <span>Guru: {exam.teacherName}</span>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 lg:shrink-0">
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#15395D] hover:bg-[#F5F8FC] disabled:opacity-50"
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => router.push(`/ujian/${exam.id}/pemantauan`)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#15395D] hover:bg-[#F5F8FC]"
            >
              <Eye size={15} />
              Pemantauan
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredParticipants.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#15395D] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#102F4D] disabled:opacity-50"
            >
              <Download size={15} />
              Ekspor CSV
            </button>
          </div>
        </div>
      </section>

      {/* ESSAY NOTICE */}
      {summary.essayCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-800">
          <Info size={18} className="shrink-0 mt-0.5" />
          <p>
            Ujian ini memiliki <strong>{summary.essayCount} soal esai</strong> yang
            memerlukan penilaian manual. Nilai yang ditampilkan saat ini dihitung
            otomatis dari <strong>{summary.objectiveCount} soal objektif (PG/PGK)</strong>.
          </p>
        </div>
      )}

      {/* SUMMARY METRICS */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
            <Users size={18} />
          </div>
          <p className="mt-3 text-xs text-slate-400">Total Peserta</p>
          <p className="mt-1 text-xl font-bold text-[#15395D]">
            {summary.totalParticipants}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary.submittedCount} selesai · {summary.lockedCount} terkunci
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
            <Award size={18} />
          </div>
          <p className="mt-3 text-xs text-slate-400">Rata-rata Skor PG</p>
          <p className="mt-1 text-xl font-bold text-[#15395D]">
            {formatScore(summary.avgScore)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Skala 0 – 100
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-50 text-green-600">
            <TrendingUp size={18} />
          </div>
          <p className="mt-3 text-xs text-slate-400">Skor Tertinggi</p>
          <p className="mt-1 text-xl font-bold text-green-700">
            {formatScore(summary.highestScore)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary.objectiveCount} soal objektif
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <TrendingDown size={18} />
          </div>
          <p className="mt-3 text-xs text-slate-400">Skor Terendah</p>
          <p className="mt-1 text-xl font-bold text-red-600">
            {formatScore(summary.lowestScore)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Total {summary.totalQuestions} soal
          </p>
        </div>
      </div>

      {/* PARTICIPANTS TABLE / MOBILE LIST */}
      <section className="rounded-[20px] border border-[#E5EDF5] bg-white shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EEF2F7] space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-base font-bold text-[#15395D]">
              Daftar Hasil Peserta ({filteredParticipants.length})
            </h3>
          </div>

          <div className="flex flex-col gap-2.5 md:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIS, atau kelas..."
                className="w-full rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] pl-10 pr-4 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white md:w-44"
            >
              <option value="ALL">Semua Status</option>
              <option value="SUBMITTED">Selesai</option>
              <option value="IN_PROGRESS">Mengerjakan</option>
              <option value="LOCKED">Terkunci</option>
              <option value="NOT_STARTED">Belum Mulai</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white md:w-48"
            >
              <option value="score_desc">Skor Tertinggi</option>
              <option value="score_asc">Skor Terendah</option>
              <option value="name_asc">Nama A - Z</option>
              <option value="violations_desc">Pelanggaran Terbanyak</option>
            </select>
          </div>
        </div>

        {filteredParticipants.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            {data.participants.length === 0
              ? "Belum ada peserta yang mengikuti ujian ini."
              : "Tidak ada peserta yang sesuai dengan pencarian/filter."}
          </div>
        ) : (
          <>
            {/* MOBILE EXPANDABLE LIST */}
            <div className="divide-y divide-[#EEF2F7] md:hidden">
              {filteredParticipants.map((p) => {
                const isOpen = expandedId === p.id;
                return (
                  <div key={p.id} className={isOpen ? "bg-[#F8FBFF]" : ""}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedId((prev) => (prev === p.id ? null : p.id))
                      }
                      className="w-full px-4 py-3.5 flex items-center gap-3 text-left"
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                          isOpen
                            ? "bg-[#15395D] text-white"
                            : "bg-[#EAF3FC] text-[#2677C7]"
                        }`}
                      >
                        {isOpen ? <Minus size={15} /> : <Plus size={15} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#15395D] break-words">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {p.nis} · {p.className}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold shrink-0 ${scoreTone(p.objectiveScore)}`}
                      >
                        {formatScore(p.objectiveScore)}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pl-14 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Status</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[p.status] ?? "bg-slate-100 text-slate-600"}`}
                          >
                            {STATUS_LABEL[p.status] ?? p.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Terjawab</span>
                          <span className="font-medium text-[#15395D]">
                            {p.answeredCount}/{summary.totalQuestions} soal
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">PG/PGK Benar</span>
                          <span className="font-medium text-[#15395D]">
                            {summary.objectiveCount > 0
                              ? `${p.objectiveCorrect}/${summary.objectiveCount}`
                              : "-"}
                          </span>
                        </div>
                        {summary.essayCount > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Esai Terjawab</span>
                            <span className="font-medium text-[#E97829]">
                              {p.essayAnswered}/{summary.essayCount}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Pelanggaran</span>
                          <span
                            className={`font-medium ${p.violationsCount > 0 ? "text-red-600" : "text-slate-500"}`}
                          >
                            {p.violationsCount} kali
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Durasi</span>
                          <span className="font-medium text-[#15395D]">
                            {formatDuration(p.durationSeconds)}
                          </span>
                        </div>
                        <div className="pt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => openStudentModal(p, "answers")}
                            className="flex-1 rounded-xl bg-[#15395D] px-3 py-2 text-xs font-semibold text-white"
                          >
                            Lihat Jawaban
                          </button>
                          {p.violationsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => openStudentModal(p, "violations")}
                              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600"
                            >
                              Pelanggaran
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F5F8FC] text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-[#E5EDF5]">
                  <tr>
                    <th className="px-4 py-3.5 w-12">No</th>
                    <th className="px-4 py-3.5">Peserta</th>
                    <th className="px-4 py-3.5">Kelas</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-center">Terjawab</th>
                    <th className="px-4 py-3.5 text-center">PG/PGK</th>
                    {summary.essayCount > 0 && (
                      <th className="px-4 py-3.5 text-center">Esai</th>
                    )}
                    <th className="px-4 py-3.5 text-center">Pelanggaran</th>
                    <th className="px-4 py-3.5 text-center">Skor PG</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {filteredParticipants.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-[#F8FBFF] transition">
                      <td className="px-4 py-3.5 text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#15395D]">{p.name}</p>
                        <p className="text-xs text-slate-400">NIS: {p.nis}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{p.className}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[p.status] ?? "bg-slate-100 text-slate-600"}`}
                        >
                          {STATUS_LABEL[p.status] ?? p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center text-slate-600">
                        {p.answeredCount}/{summary.totalQuestions}
                      </td>
                      <td className="px-4 py-3.5 text-center font-medium text-[#15395D]">
                        {summary.objectiveCount > 0
                          ? `${p.objectiveCorrect}/${summary.objectiveCount}`
                          : "-"}
                      </td>
                      {summary.essayCount > 0 && (
                        <td className="px-4 py-3.5 text-center font-medium text-[#E97829]">
                          {p.essayAnswered}/{summary.essayCount}
                        </td>
                      )}
                      <td className="px-4 py-3.5 text-center">
                        {p.violationsCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => openStudentModal(p, "violations")}
                            className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-600 hover:bg-red-100"
                          >
                            <AlertTriangle size={12} />
                            {p.violationsCount}
                          </button>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-block rounded-full px-3 py-0.5 text-xs font-bold ${scoreTone(p.objectiveScore)}`}
                        >
                          {formatScore(p.objectiveScore)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openStudentModal(p, "answers")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EDF5] px-3 py-1.5 text-xs font-medium text-[#15395D] hover:bg-[#EAF3FC] hover:border-[#B9D1EA] transition"
                        >
                          <Eye size={14} />
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <button
        type="button"
        onClick={() => router.push("/hasil-ujian")}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#15395D]"
      >
        <ArrowLeft size={17} />
        Kembali ke Daftar Hasil Ujian
      </button>

      {/* STUDENT DETAIL MODAL */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-[22px] bg-white shadow-2xl border border-[#E5EDF5] overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#EEF2F7] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h3 className="text-lg font-bold text-[#15395D]">
                    {selectedStudent.name}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[selectedStudent.status] ?? "bg-slate-100 text-slate-600"}`}
                  >
                    {STATUS_LABEL[selectedStudent.status] ?? selectedStudent.status}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  NIS: {selectedStudent.nis} · Kelas {selectedStudent.className} · Durasi: {formatDuration(selectedStudent.durationSeconds)}
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-bold ${scoreTone(selectedStudent.objectiveScore)}`}
                  >
                    Skor PG: {formatScore(selectedStudent.objectiveScore)}
                  </span>
                  <span className="rounded-full bg-[#F2F6FB] px-2.5 py-0.5 font-medium text-slate-600">
                    PG/PGK benar: {selectedStudent.objectiveCorrect}/{summary.objectiveCount}
                  </span>
                  {summary.essayCount > 0 && (
                    <span className="rounded-full bg-[#FFF1E4] px-2.5 py-0.5 font-medium text-[#E97829]">
                      Esai dijawab: {selectedStudent.essayAnswered}/{summary.essayCount}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#15395D] shrink-0"
                aria-label="Tutup detail"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="px-5 pt-3 border-b border-[#EEF2F7] flex gap-2">
              <button
                type="button"
                onClick={() => setModalTab("answers")}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold border-b-2 transition ${
                  modalTab === "answers"
                    ? "border-[#15395D] text-[#15395D]"
                    : "border-transparent text-slate-400 hover:text-[#15395D]"
                }`}
              >
                Jawaban Soal ({questions.length})
              </button>
              <button
                type="button"
                onClick={() => setModalTab("violations")}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold border-b-2 transition ${
                  modalTab === "violations"
                    ? "border-red-500 text-red-600"
                    : "border-transparent text-slate-400 hover:text-[#15395D]"
                }`}
              >
                Pelanggaran ({selectedStudent.violationsCount})
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1 bg-[#F8FAFD]">
              {modalTab === "answers" ? (
                questions.map((q) => {
                  const ans = selectedStudent.answers.find(
                    (a) => a.questionId === q.id
                  );
                  const isEssay =
                    q.type.toUpperCase() !== "MULTIPLE_CHOICE" &&
                    q.type.toUpperCase() !== "MULTIPLE_ANSWER";

                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-[#E5EDF5] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-[#EAF3FC] px-1.5 text-xs font-bold text-[#2677C7]">
                            {q.number}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400">
                            {isEssay
                              ? "Esai"
                              : q.type.toUpperCase() === "MULTIPLE_ANSWER"
                                ? "PG Kompleks"
                                : "Pilihan Ganda"}
                          </span>
                        </div>

                        {ans?.status === "correct" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                            <CheckCircle2 size={12} /> Benar
                          </span>
                        )}
                        {ans?.status === "wrong" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-600">
                            <XCircle size={12} /> Salah
                          </span>
                        )}
                        {ans?.status === "unanswered" && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                            Kosong
                          </span>
                        )}
                        {ans?.status === "essay" && (
                          <span className="rounded-full bg-[#FFF1E4] px-2.5 py-0.5 text-[11px] font-semibold text-[#E97829]">
                            Perlu Dinilai
                          </span>
                        )}
                        {ans?.status === "essay_empty" && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                            Belum Dijawab
                          </span>
                        )}
                      </div>

                      <div className="text-sm text-[#15395D] leading-relaxed whitespace-pre-line break-words">
                        <MathText text={q.text} />
                      </div>

                      {!isEssay ? (
                        <div className="flex flex-wrap gap-3 pt-1 text-xs">
                          <div className="rounded-lg bg-[#F5F8FC] px-3 py-1.5">
                            <span className="text-slate-400">Jawaban siswa: </span>
                            <strong className="text-[#15395D]">
                              {ans?.answerText || "-"}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-green-50 px-3 py-1.5">
                            <span className="text-green-700">Kunci: </span>
                            <strong className="text-green-800">
                              {q.correctAnswer || "-"}
                            </strong>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#F5F8FC] border border-[#E5EDF5] p-3 text-xs sm:text-sm text-slate-700 whitespace-pre-line break-words">
                          <p className="text-[11px] font-semibold text-slate-400 mb-1">
                            Jawaban siswa:
                          </p>
                          {ans?.answerText || (
                            <span className="italic text-slate-400">
                              Tidak dijawab
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : selectedStudent.violations.length === 0 ? (
                <div className="rounded-2xl border border-[#E5EDF5] bg-white p-8 text-center text-sm text-slate-400">
                  Tidak ada pelanggaran tercatat untuk peserta ini.
                </div>
              ) : (
                selectedStudent.violations.map((v, i) => (
                  <div
                    key={`${v.type}-${v.time}-${i}`}
                    className="rounded-xl border border-red-100 bg-white px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                        <AlertTriangle size={16} />
                      </span>
                      <span className="text-sm font-medium text-[#15395D]">
                        {VIOLATION_LABEL[v.type] ?? v.type}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">
                      {v.time}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
