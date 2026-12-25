"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, CalendarDays, SlidersHorizontal } from "lucide-react";

import SearchInput from "@/components/shared/SearchInput";
import StatusBadge from "@/components/shared/StatusBadge";
import EmptyState from "@/components/shared/EmptyState";

type ExamStatus = "Berlangsung" | "Menunggu" | "Terjadwal" | "Selesai";

type Exam = {
  id: string;
  subject: string;
  className: string;
  type: string;
  date: string;
  time: string;
  status: ExamStatus;
};

type ExamRow = Omit<Exam, "time" | "status"> & {
  startTime: string | null;
  endTime: string | null;
  status: string | null;
};

const statusFilters = ["Semua", "Berlangsung", "Terjadwal", "Selesai"] as const;

// Kiri: nilai status di database (huruf kecil). Sesuaikan kalau berbeda.
const statusMap: Record<string, ExamStatus> = {
  berlangsung: "Berlangsung",
  menunggu: "Menunggu",
  terjadwal: "Terjadwal",
  selesai: "Selesai",
  ongoing: "Berlangsung",
  pending: "Menunggu",
  scheduled: "Terjadwal",
  finished: "Selesai",
};

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "-";

export default function ExamListPage() {
  const router = useRouter();

  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeFilter, setActiveFilter] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const [selectedClass, setSelectedClass] = useState("Semua Kelas");

  const createExam = async () => {
    const res = await fetch("/api/ujian/baru", { method: "POST" });
    const data = await res.json();
    if (res.ok) router.push(`/ujian/${data.id}/edit`);
    else alert(data.message);
  };

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("../api/ujian", { cache: "no-store" });
        if (!res.ok) throw new Error("Gagal mengambil data ujian");
        const rows: ExamRow[] = await res.json();

        setExams(
          rows.map((row) => ({
            id: row.id,
            subject: row.subject ?? "-",
            className: row.className,
            type: row.type ?? "-",
            date: formatDate(row.date),
            time: `${row.startTime ?? "-"} - ${row.endTime ?? "-"}`,
            status: statusMap[row.status?.toLowerCase() ?? ""] ?? "Terjadwal",
          }))
        );
      } catch {
        setError("Gagal mengambil data ujian");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const classOptions = useMemo(
    () => Array.from(new Set(exams.map((e) => e.className))).sort(),
    [exams]
  );

  const filteredExams = useMemo(() => {
    const query = searchQuery.toLowerCase();

    return exams.filter((exam) => {
      const matchesSearch = [exam.subject, exam.className, exam.type].some(
        (text) => text.toLowerCase().includes(query)
      );

      const matchesStatus =
        activeFilter === "Semua" ||
        exam.status === activeFilter ||
        (activeFilter === "Terjadwal" && exam.status === "Menunggu");

      const matchesClass =
        selectedClass === "Semua Kelas" || exam.className === selectedClass;

      return matchesSearch && matchesStatus && matchesClass;
    });
  }, [exams, searchQuery, activeFilter, selectedClass]);

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedClass("Semua Kelas");
    setActiveFilter("Semua");
  };

  return (
    <section className="px-5 lg:px-8 xl:px-12 pt-6 lg:pt-9 pb-28 lg:pb-12 max-w-[1450px] mx-auto">
      <div className="flex gap-2.5">
        <div className="relative flex-1">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Cari nama ujian atau mata pelajaran..."
          />
        </div>

        <button
          onClick={() => setShowFilter(!showFilter)}
          className={`h-[48px] px-4 flex items-center justify-center gap-2 bg-white border rounded-[14px] text-sm font-medium transition ${
            showFilter
              ? "border-[#15395D] text-[#15395D]"
              : "border-[#E5EDF5] hover:border-slate-300"
          }`}
        >
          <SlidersHorizontal size={18} />
          Filter
        </button>
        <button onClick={createExam} className="h-[48px] shrink-0 rounded-[14px] bg-[#15395D] px-4 text-sm font-medium text-white">
          + Ujian Baru
        </button>
      </div>

      {showFilter && (
        <div className="mt-3 p-4 bg-white border border-[#E5EDF5] rounded-2xl shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <p className="text-sm font-semibold">Filter Kelas</p>
            <button onClick={resetFilters} className="text-xs text-blue-600">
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

      <div className="flex justify-between items-center mt-6 mb-3">
        <p className="text-xs sm:text-sm text-slate-500">
          {loading ? "Memuat data..." : `${filteredExams.length} ujian`}
        </p>

        {(searchQuery ||
          selectedClass !== "Semua Kelas" ||
          activeFilter !== "Semua") && (
          <button
            onClick={resetFilters}
            className="text-xs text-blue-600 hover:underline"
          >
            Hapus filter
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 lg:gap-4">
        {filteredExams.map((exam) => (
          <button
            key={exam.id}
            onClick={() => router.push(`/ujian/${exam.id}`)}
            className="w-full text-left bg-white border border-[#E5EDF5] rounded-[16px] p-4 sm:p-5 hover:border-[#B9D1EA] hover:shadow-md transition-all duration-200 group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-semibold text-[#15395D]">
                  {exam.subject} - Kelas {exam.className}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5">{exam.type}</p>
              </div>
              <ChevronRight
                size={20}
                className="text-slate-400 shrink-0 mt-1 group-hover:text-[#15395D] transition"
              />
            </div>

            <div className="flex items-center gap-2 mt-2.5 text-xs text-slate-500">
              <CalendarDays size={16} className="shrink-0" />
              <span>
                {exam.date} • {exam.time}
              </span>
            </div>

            <div className="mt-2.5">
              <StatusBadge status={exam.status} />
            </div>
          </button>
        ))}
      </div>

      {!loading && !error && filteredExams.length === 0 && (
        <div className="mt-2 rounded-2xl border border-[#E5EDF5] bg-white">
          <EmptyState
            title="Ujian tidak ditemukan"
            description="Coba gunakan kata kunci atau filter yang berbeda."
            actionLabel="Reset pencarian"
            onAction={resetFilters}
          />
        </div>
      )}
    </section>
  );
}