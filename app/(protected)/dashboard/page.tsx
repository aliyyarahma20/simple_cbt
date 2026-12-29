"use client";

import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  FilePlus2,
  Files,
  Upload,
  ChartNoAxesCombined,
  Calculator,
  BookOpen,
  Users,
  Clock3,
  ChevronRight,
  PencilLine,
  Sparkles,
  School,
} from "lucide-react";

import { useAuth } from "@/components/providers/AuthProvider";
import StatusBadge from "@/components/shared/StatusBadge";

// ==========================================
// TYPE DATA
// ==========================================

type Exam = {
  id: string;
  subject: string;
  className: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  status: string;
};

// ==========================================
// QUICK ACTIONS
// ==========================================

const quickActions = [
  { label: "Buat Ujian", icon: FilePlus2, color: "blue" },
  { label: "Bank Soal", icon: Files, color: "blue" },
  { label: "Impor Massal", icon: Upload, color: "blue" },
  { label: "Hasil Ujian", icon: ChartNoAxesCombined, color: "orange" },
];

const pokjaShortcuts = [
  {
    label: "Mata Pelajaran",
    href: "/data-master?tab=mapel",
    icon: BookOpen,
    color: "blue" as const,
  },
  {
    label: "Kelas & Jurusan",
    href: "/data-master?tab=kelas",
    icon: School,
    color: "blue" as const,
  },
  {
    label: "Manajemen Akun",
    href: "/pengguna",
    icon: Users,
    color: "orange" as const,
  },
];

// ==========================================
// DATE (WIB)
// ==========================================

const subscribe = () => () => {};

const getClientDate = () =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

const getTodayWIB = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const getServerDate = () => "";

// ==========================================
// DASHBOARD PAGE
// ==========================================

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const isPokja = mounted && user?.role === "POKJA";
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);

  // Tanggal hari ini
  const today = useSyncExternalStore(
    subscribe,
    getClientDate,
    getServerDate
  );

  useEffect(() => {
    const loadTodayExams = async () => {
      try {
        const res = await fetch("/api/ujian", { cache: "no-store" });
        if (!res.ok) return;
        const rows: Exam[] = await res.json();
        const todayIso = getTodayWIB();
        setExams(rows.filter((row) => row.date === todayIso));
      } catch {
        setExams([]);
      } finally {
        setLoading(false);
      }
    };

    loadTodayExams();
  }, []);

  const goToExams = () => router.push("/ujian");

  const handleAction = (label: string) => {
    const routes: Record<string, string> = {
      "Buat Ujian": "/ujian",
      "Bank Soal": "/bank-soal",
      "Impor Massal": "/import",
      "Hasil Ujian": "/hasil-ujian",
    };

    if (routes[label]) {
      router.push(routes[label]);
      return;
    }

    alert(`Fitur ${label} akan dikembangkan selanjutnya.`);
  };

  return (
    <div className="px-5 lg:px-8 xl:px-12 pt-4 lg:pt-8 pb-28 lg:pb-10 max-w-[1450px] mx-auto">

      {/* WELCOME BANNER */}
      <section className="bg-white border border-[#E7EEF6] rounded-[22px] p-5 sm:p-6 lg:p-8 shadow-[0_6px_20px_rgba(21,57,93,0.04)]">
        <div className="flex items-center justify-between gap-3">
          <div className="max-w-[420px]">
            <h2 className="text-xl sm:text-2xl font-bold leading-tight">
              Ujian tertata,
              <br />
              mengajar lebih tenang.
            </h2>

            <p className="text-xs sm:text-sm text-slate-400 mt-3 leading-relaxed">
              {loading
                ? "Memuat jadwal ujian hari ini..."
                : exams.length > 0
                  ? `Ada ${exams.length} ujian hari ini. Pantau semuanya dalam satu tempat.`
                  : "Belum ada ujian yang dijadwalkan hari ini."}
            </p>

            <button
              onClick={goToExams}
              className="mt-4 inline-flex items-center gap-2 bg-[#F28B3C] hover:bg-[#E97829] text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl transition"
            >
              Lihat Semua Ujian
              <ChevronRight size={17} />
            </button>
          </div>

          {/* BANNER ILLUSTRATION */}
          <div className="w-[115px] sm:w-[150px] lg:w-[190px] h-[130px] sm:h-[150px] lg:h-[170px] shrink-0 relative flex items-center justify-center">
            <div className="w-[82px] h-[105px] sm:w-[100px] sm:h-[125px] lg:w-[120px] lg:h-[145px] bg-[#EAF3FC] border-[4px] border-[#244A70] rounded-[13px] rotate-[-7deg] flex items-center justify-center relative shadow-sm">
              <div className="absolute -top-2 w-7 h-3 bg-[#C5E0F5] rounded-md border-2 border-[#244A70]" />
              <div className="w-full px-3 space-y-3">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="flex items-center gap-2">
                    <span className="text-[#3793D3] font-bold text-lg leading-none">
                      ✓
                    </span>
                    <div className="h-[3px] bg-[#244A70] rounded-full flex-1" />
                  </div>
                ))}
              </div>
            </div>

            <div className="absolute bottom-5 right-2 rotate-[15deg] text-[#F28B3C]">
              <PencilLine size={30} />
            </div>

            <Sparkles className="absolute top-4 right-0 text-[#F28B3C]" size={18} />
            <Sparkles className="absolute bottom-4 left-1 text-[#F28B3C]" size={13} />
          </div>
        </div>
      </section>

      {/* QUICK ACTIONS */}
      <section className="grid grid-cols-4 gap-2 sm:gap-5 lg:gap-6 mt-5 lg:mt-7">
        {quickActions.map((action) => {
          const Icon = action.icon;
          const orange = action.color === "orange";

          return (
            <button
              key={action.label}
              onClick={() => handleAction(action.label)}
              className="flex flex-col items-center gap-2 group"
            >
              <div
                className={`w-[54px] h-[54px] sm:w-[64px] sm:h-[64px] lg:w-[76px] lg:h-[76px] rounded-[20px] flex items-center justify-center transition group-hover:scale-105 ${
                  orange
                    ? "bg-[#FFF1E4] text-[#E97829]"
                    : "bg-[#EAF3FC] text-[#2677C7]"
                }`}
              >
                <Icon size={23} className="sm:w-7 sm:h-7" strokeWidth={1.8} />
              </div>

              <span className="text-[10px] sm:text-xs lg:text-sm font-medium text-[#15395D] text-center">
                {action.label}
              </span>
            </button>
          );
        })}
      </section>

      {/* MENU KHUSUS POKJA (MOBILE) */}
      {isPokja && (
        <section className="mt-6 lg:hidden">
          <div className="grid grid-cols-4 gap-2 sm:gap-5">
            {pokjaShortcuts.map((item) => {
              const Icon = item.icon;
              const orange = item.color === "orange";

              return (
                <button
                  key={item.label}
                  onClick={() => router.push(item.href)}
                  className="flex flex-col items-center gap-2 group"
                >
                  <div
                    className={`w-[54px] h-[54px] sm:w-[64px] sm:h-[64px] rounded-[20px] flex items-center justify-center transition group-hover:scale-105 ${
                      orange
                        ? "bg-[#FFF1E4] text-[#E97829]"
                        : "bg-[#EAF3FC] text-[#2677C7]"
                    }`}
                  >
                    <Icon size={23} className="sm:w-7 sm:h-7" strokeWidth={1.8} />
                  </div>

                  <span className="text-[10px] sm:text-xs font-medium text-[#15395D] text-center leading-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* EXAM SCHEDULE */}
      <section className="mt-8 lg:mt-10">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-base sm:text-lg font-bold">
            Jadwal Ujian Hari Ini
          </h2>

          <span className="text-xs sm:text-sm font-medium text-slate-400">
            {loading ? "-" : `${exams.length} ujian`}
          </span>
        </div>

        <p className="text-[11px] sm:text-xs text-slate-400 mb-4 capitalize">
          {today}
        </p>

        {/* EXAM LIST */}
        <div className="space-y-3">
          {loading ? (
            <div className="w-full bg-white border border-[#E5EDF5] rounded-[15px] p-5 text-center text-xs sm:text-sm text-slate-400">
              Memuat jadwal ujian...
            </div>
          ) : exams.length === 0 ? (
            <div className="w-full bg-white border border-dashed border-[#DCE6F0] rounded-[15px] p-6 text-center text-xs sm:text-sm text-slate-400">
              Tidak ada ujian yang dijadwalkan untuk hari ini.
            </div>
          ) : (
            exams.map((exam) => {
              const isMath = exam.subject.toLowerCase().includes("matematika");
              const timeLabel =
                exam.startTime && exam.endTime
                  ? `${exam.startTime} – ${exam.endTime} WIB`
                  : "Waktu belum diatur";

              return (
                <button
                  key={exam.id}
                  onClick={() => router.push(`/ujian/${exam.id}`)}
                  className="w-full bg-white border border-[#E5EDF5] rounded-[15px] p-3 sm:p-4 flex items-center gap-3 text-left hover:border-[#B9D1EA] hover:shadow-sm transition"
                >
                  {/* SUBJECT ICON */}
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#F2F6FB] text-[#15395D] flex items-center justify-center shrink-0">
                    {isMath ? <Calculator size={20} /> : <BookOpen size={20} />}
                  </div>

                  {/* EXAM INFORMATION */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="text-xs sm:text-sm font-medium truncate">
                        {exam.subject}
                      </h3>

                      <StatusBadge status={exam.status as ComponentProps<typeof StatusBadge>["status"]} />
                    </div>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1 mt-3 text-[10px] sm:text-xs text-slate-400">
                      <span className="flex items-center gap-1">
                        <Users size={14} />
                        {exam.className}
                      </span>

                      <span className="flex items-center gap-1">
                        <Clock3 size={14} />
                        {timeLabel}
                      </span>
                    </div>
                  </div>

                  <ChevronRight size={18} className="text-slate-400 shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}