"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  Lock,
  SlidersHorizontal,
  UserCheck,
  Users,
} from "lucide-react";

import SearchInput from "@/components/shared/SearchInput";
import EmptyState from "@/components/shared/EmptyState";

type ExamResultSummary = {
  id: string;
  title: string;
  subject: string;
  className: string;
  teacherName: string | null;
  type: string;
  publishStatus: string;
  status: "Berlangsung" | "Terjadwal" | "Selesai" | "Draf";
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  duration: number;
  totalQuestions: number;
  objectiveCount: number;
  essayCount: number;
  totalParticipants: number;
  submittedCount: number;
  inProgressCount: number;
  lockedCount: number;
  avgObjectiveScore: number | null;
  highestObjectiveScore: number | null;
  lowestObjectiveScore: number | null;
};

const statusFilters = ["Semua", "Selesai", "Berlangsung", "Terjadwal", "Draf"] as const;

const statusBadgeStyle: Record<ExamResultSummary["status"], string> = {
  Berlangsung: "bg-green-50 text-green-700",
  Terjadwal: "bg-blue-50 text-blue-700",
  Selesai: "bg-slate-100 text-slate-600",
  Draf: "bg-amber-50 text-amber-700",
};

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Belum dijadwalkan";

const formatScore = (score: number | null) =>
  score === null ? "-" : Number.isInteger(score) ? String(score) : score.toFixed(1);

export default function HasilUjianPage() {
  const router = useRouter();
  const [role, setRole] = useState<string>("");
  const [exams, setExams] = useState<ExamResultSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeFilter, setActiveFilter] = useState<string>("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const [selectedClass, setSelectedClass] = useState("Semua Kelas");

  useEffect(() => {
    let active = true;
    fetch("/api/hasil-ujian", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.message ?? "Gagal mengambil data hasil ujian");
        if (active) {
          setRole(String(body?.role ?? ""));
          setExams(Array.isArray(body?.exams) ? body.exams : []);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Gagal mengambil data hasil ujian"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const classOptions = useMemo(
    () => Array.from(new Set(exams.map((e) => e.className))).sort(),
    [exams]
  );

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchesSearch =
        !query ||
        [exam.subject, exam.className, exam.type, exam.teacherName ?? ""].some(
          (text) => text.toLowerCase().includes(query)
        );
      const matchesStatus =
        activeFilter === "Semua" || exam.status === activeFilter;
      const matchesClass =
        selectedClass === "Semua Kelas" || exam.className === selectedClass;
      return matchesSearch && matchesStatus && matchesClass;
    });
  }, [exams, searchQuery, activeFilter, selectedClass]);

  const totals = useMemo(
    () => ({
      totalExams: exams.length,
      totalParticipants: exams.reduce((s, e) => s + e.totalParticipants, 0),
      totalSubmitted: exams.reduce((s, e) => s + e.submittedCount, 0),
      totalLocked: exams.reduce((s, e) => s + e.lockedCount, 0),
    }),
    [exams]
  );

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedClass("Semua Kelas");
    setActiveFilter("Semua");
  };

  return (
    <section className="px-5 lg:px-8 xl:px-12 pt-5 lg:pt-8 pb-28 lg:pb-12 max-w-[1450px] mx-auto space-y-5">
      {/* HEADER INFO */}
      <div className="rounded-[22px] border border-[#E7EEF6] bg-white p-5 sm:p-6 shadow-[0_6px_20px_rgba(21,57,93,0.04)] flex items-start gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2677C7] flex items-center justify-center shrink-0">
          <ChartNoAxesCombined size={24} />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-[#15395D] leading-tight">
            Hasil Ujian
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {role === "POKJA"
              ? "Menampilkan hasil dari seluruh ujian."
              : role === "GURU"
                ? "Menampilkan hasil ujian yang Anda buat atau ditugaskan kepada Anda."
                : "Pantau ringkasan nilai, status pengerjaan, dan jawaban siswa."}
          </p>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total Ujian", value: totals.totalExams, icon: ClipboardList, tone: "blue" },
          { label: "Total Peserta", value: totals.totalParticipants, icon: Users, tone: "blue" },
          { label: "Sudah Selesai", value: totals.totalSubmitted, icon: UserCheck, tone: "green" },
          { label: "Terkunci", value: totals.totalLocked, icon: Lock, tone: "red" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-2xl border border-[#E5EDF5] bg-white p-4 shadow-sm"
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                tone === "green"
                  ? "bg-green-50 text-green-600"
                  : tone === "red"
                    ? "bg-red-50 text-red-600"
                    : "bg-[#EAF3FC] text-[#2677C7]"
              }`}
            >
              <Icon size={18} />
            </div>
            <p className="mt-3 text-xs text-slate-400">{label}</p>
            <p className="mt-1 text-lg sm:text-xl font-bold text-[#15395D]">
              {loading ? "-" : value}
            </p>
          </div>
        ))}
      </div>

      {/* SEARCH + FILTER */}
      <div>
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Cari mapel, kelas, jenis, atau guru..."
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilter((prev) => !prev)}
            className={`h-[48px] px-4 flex items-center justify-center gap-2 bg-white border rounded-[14px] text-sm font-medium transition ${
              showFilter
                ? "border-[#15395D] text-[#15395D]"
                : "border-[#E5EDF5] hover:border-slate-300"
            }`}
          >
            <SlidersHorizontal size={18} />
            Filter
          </button>
        </div>

        {showFilter && (
          <div className="mt-3 p-4 bg-white border border-[#E5EDF5] rounded-2xl shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <p className="text-sm font-semibold text-[#15395D]">Filter Kelas</p>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-blue-600 hover:underline"
              >
                Reset Filter
              </button>
            </div>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full h-11 px-3 bg-[#F8FAFD] border border-slate-200 rounded-xl text-sm outline-none focus:border-[#15395D]"
            >
              <option>Semua Kelas</option>
              {classOptions.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto pt-4 pb-1 scrollbar-hide">
          {statusFilters.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setActiveFilter(status)}
              className={`shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm border transition ${
                activeFilter === status
                  ? "bg-[#15395D] border-[#15395D] text-white"
                  : "bg-white border-[#E5EDF5] text-slate-500 hover:border-[#15395D]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* COUNT */}
      <div className="flex justify-between items-center">
        <p className="text-xs sm:text-sm text-slate-500">
          {loading ? "Memuat hasil ujian..." : `${filteredExams.length} ujian`}
        </p>

        {(searchQuery ||
          selectedClass !== "Semua Kelas" ||
          activeFilter !== "Semua") && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs text-blue-600 hover:underline"
          >
            Hapus filter
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* EXAM LIST */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 lg:gap-4">
        {filteredExams.map((exam) => (
          <button
            key={exam.id}
            type="button"
            onClick={() => router.push(`/hasil-ujian/${exam.id}`)}
            className="w-full text-left bg-white border border-[#E5EDF5] rounded-[18px] p-4 sm:p-5 hover:border-[#B9D1EA] hover:shadow-md transition-all duration-200 group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusBadgeStyle[exam.status]}`}
                  >
                    {exam.status}
                  </span>
                  <span className="rounded-full bg-[#F2F6FB] px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                    {exam.type}
                  </span>
                  {exam.essayCount > 0 && (
                    <span className="rounded-full bg-[#FFF1E4] px-2.5 py-0.5 text-[11px] font-medium text-[#E97829]">
                      {exam.essayCount} esai
                    </span>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-bold text-[#15395D]">
                  {exam.subject} — {exam.className}
                </h3>

                {exam.teacherName && (
                  <p className="text-xs text-slate-500 mt-1">
                    Guru Pengampu: {exam.teacherName}
                  </p>
                )}

                <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                  <CalendarDays size={15} className="shrink-0" />
                  <span>
                    {formatDate(exam.date)}
                    {exam.startTime ? ` • ${exam.startTime} - ${exam.endTime ?? "-"} WIB` : ""}
                  </span>
                </div>
              </div>

              <ChevronRight
                size={20}
                className="text-slate-400 shrink-0 mt-1 group-hover:text-[#15395D] transition"
              />
            </div>

            <div className="mt-4 pt-3.5 border-t border-[#EEF2F7] grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F8FAFD] px-2 py-2">
                <p className="text-[10px] text-slate-400">Peserta</p>
                <p className="text-sm font-bold text-[#15395D] mt-0.5">
                  {exam.totalParticipants}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAFD] px-2 py-2">
                <p className="text-[10px] text-slate-400">Selesai</p>
                <p className="text-sm font-bold text-green-700 mt-0.5">
                  {exam.submittedCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAFD] px-2 py-2">
                <p className="text-[10px] text-slate-400">Rata-rata PG</p>
                <p className="text-sm font-bold text-[#2677C7] mt-0.5">
                  {exam.totalParticipants === 0 || exam.objectiveCount === 0
                    ? "-"
                    : formatScore(exam.avgObjectiveScore)}
                </p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {!loading && !error && filteredExams.length === 0 && (
        <div className="rounded-2xl border border-[#E5EDF5] bg-white">
          <EmptyState
            title="Belum ada hasil ujian"
            description={
              exams.length === 0
                ? "Ujian yang Anda buat atau ditugaskan kepada Anda akan tampil di sini."
                : "Coba gunakan kata kunci atau filter yang berbeda."
            }
            actionLabel={exams.length === 0 ? undefined : "Reset pencarian"}
            onAction={exams.length === 0 ? undefined : resetFilters}
          />
        </div>
      )}
    </section>
  );
}
