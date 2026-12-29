"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QuestionCard, { type Question } from "./QuestionsCard";
import BacaanForm from "./BacaanForm";

import {
  ArrowLeft,
  BookOpen,
  FileText,
  ShieldCheck,
  Save,
  AlertTriangle,
  Monitor,
  Maximize,
  Eye,
  Clipboard,
  MousePointerClick,
  Info,
  Settings2,
  Upload,
  Lock,
} from "lucide-react";
import MathText from "./MathText";
import { labelKelas } from "@/lib/label-kelas";


type TabType = "informasi" | "soal" | "exam-lock";

type EditExamClientProps = {
  id: string;
  initialTab?: TabType;
};

type MonitoringSettings = {
  tabSwitch: boolean;
  fullscreen: boolean;
  windowBlur: boolean;
  copyPaste: boolean;
  rightClick: boolean;
};

const initialExam = {
  subjectId: "",
  subjectName: "",
  classId: "",
  className: "",
  teacherId: "",
  teacherName: "",
  type: "",
  date: "",
  startTime: "",
  endTime: "",
  duration: 0,
  description: "",
};

function calculateEndTime(
  startTime: string,
  durationMinutes: number
): { time: string; nextDay: boolean } {
  if (
    !startTime ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1
  ) {
    return { time: "", nextDay: false };
  }

  const [hourStr, minuteStr] = startTime.split(":");
  const hours = Number(hourStr);
  const minutes = Number(minuteStr);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return { time: "", nextDay: false };
  }

  const totalMinutes = hours * 60 + minutes + durationMinutes;
  const endHours = Math.floor(totalMinutes / 60) % 24;
  const endMinutes = totalMinutes % 60;

  return {
    time: `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`,
    nextDay: totalMinutes >= 1440,
  };
}

function isExamInfoComplete(data: {
  subjectId: string;
  classId: string;
  type: string;
  date: string;
  startTime: string;
  duration: number;
  description: string;
}) {
  return Boolean(
    data.subjectId &&
      data.classId &&
      data.type &&
      data.date &&
      data.startTime &&
      Number.isInteger(data.duration) &&
      data.duration >= 1 &&
      data.description.trim()
  );
}

const monitoringOptions = [
  {
    key: "tabSwitch" as const,
    title: "Perpindahan Tab",
    description: "Mendeteksi ketika siswa berpindah ke tab browser lain.",
    icon: Monitor,
  },
  {
    key: "fullscreen" as const,
    title: "Keluar dari Fullscreen",
    description: "Mendeteksi ketika siswa keluar dari mode layar penuh.",
    icon: Maximize,
  },
  {
    key: "windowBlur" as const,
    title: "Kehilangan Fokus Halaman",
    description: "Mendeteksi ketika halaman ujian tidak lagi aktif.",
    icon: Eye,
  },
  {
    key: "copyPaste" as const,
    title: "Copy & Paste",
    description: "Mendeteksi aktivitas menyalin dan menempel teks.",
    icon: Clipboard,
  },
  {
    key: "rightClick" as const,
    title: "Klik Kanan",
    description: "Mendeteksi penggunaan menu klik kanan pada halaman ujian.",
    icon: MousePointerClick,
  },
];

export default function EditExamClient({
  id,
  initialTab = "informasi",
}: EditExamClientProps) {

  const isNew = id === "baru";

  const [reload, setReload] = useState(0);
  const [addPassage, setAddPassage] = useState(false);

  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabType>(isNew ? "informasi" : initialTab);

  const [exam, setExam] = useState(() =>
    isNew ? { ...initialExam, duration: 90 } : initialExam
  );

  const [examLockEnabled, setExamLockEnabled] = useState(true);

  const [monitoring, setMonitoring] = useState<MonitoringSettings>({
    tabSwitch: true,
    fullscreen: true,
    windowBlur: true,
    copyPaste: false,
    rightClick: false,
  });

  const [violationLimit, setViolationLimit] = useState(3);

  const [violationAction, setViolationAction] = useState("warning");

  const [lockReady, setLockReady] = useState(false);

  // Muat pengaturan Exam Lock
  useEffect(() => {
    if (isNew) return;
    const loadLockSettings = async () => {
      try {
        const res = await fetch(`/api/ujian/pengaturan?id=${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        setExamLockEnabled(data.enabled);
        setMonitoring({
          tabSwitch: data.tabSwitch,
          fullscreen: data.fullscreen,
          windowBlur: data.windowBlur,
          copyPaste: data.copyPaste,
          rightClick: data.rightClick,
        });
        setViolationLimit(data.violationLimit);
        setViolationAction(data.violationAction);
        setLockReady(true);
      } catch {
        alert("Gagal memuat pengaturan Exam Lock");
      }
    };
    loadLockSettings();
  }, [id, isNew]);

  const [questions, setQuestions] = useState<Question[]>([]);

  const [newQuestion, setNewQuestion] = useState<Question | null>(null);

  const [opsi, setOpsi] = useState<{
    subjects: { id: string; name: string; code?: string | null }[];
    classes: { id: string; name: string; grade?: string }[];
    teachers: { id: string; full_name: string }[];
  }>({ subjects: [], classes: [], teachers: [] });

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/ujian/baru", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = await res.json();
        setOpsi({
          subjects: data.subjects ?? [],
          classes: data.classes ?? [],
          teachers: data.teachers ?? [],
        });
      } catch {
        alert("Gagal memuat pilihan mata pelajaran, kelas, dan guru");
      }
    };
    loadOptions();
  }, []);

  useEffect(() => {
    if (isNew) return;
    const loadQuestions = async () => {
      const res = await fetch(`/api/ujian?id=${encodeURIComponent(id)}&soal=1`, {
        cache: "no-store",
      });
      if (res.ok) setQuestions(await res.json());
      else alert("Gagal memuat soal");
    };
    loadQuestions();
  }, [id, isNew, reload]);

  const [loadedReady, setLoadedReady] = useState(false);
  const ready = isNew || loadedReady;
  const [saving, setSaving] = useState(false);
  const [savedExam, setSavedExam] = useState<typeof initialExam | null>(null);

  useEffect(() => {
    if (isNew) return;
    const load = async () => {
      try {
        const res = await fetch(`/api/ujian?id=${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const row = await res.json();

        const loadedExam = {
          subjectId: row.subjectId ?? "",
          subjectName: row.subject ?? "",
          classId: row.classId ?? "",
          className: row.className ?? "",
          teacherId: row.teacherId ?? "",
          teacherName: row.teacherName ?? "",
          type: row.examType ?? "",
          date: row.date ?? "",
          startTime: row.startTime ?? "",
          endTime: row.endAtTime ?? "",
          duration: row.duration,
          description: row.description ?? "",
        };
        setExam(loadedExam);
        setSavedExam(loadedExam);
        setLoadedReady(true);
      } catch {
        alert("Gagal memuat data ujian");
      }
    };

    load();
  }, [id, isNew]);

  const updateExam = (
    field: keyof typeof initialExam,
    value: string | number
  ) => {
    setExam((prev) => ({ ...prev, [field]: value }));
  };

  const toggleMonitoring = (key: keyof MonitoringSettings) => {
    setMonitoring((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

 const handleAddQuestion = (type: "MULTIPLE_CHOICE" | "ESSAY" | "MULTIPLE_ANSWER") =>
  setNewQuestion({
    id: crypto.randomUUID(),
    text: "",
    type,
    points: 1,
    correctAnswer: null,
    options: type === "ESSAY" ? [] :
      Array.from({ length: 4 }, () => ({ id: crypto.randomUUID(), text: "", isCorrect: false })),
  });

  const handleDeleteQuestion = (questionId: string) => {
    setQuestions((prev) =>
      prev.filter((question) => question.id !== questionId)
    );
  };

  // Jika API hanya mengirim nama (bukan ID), cocokkan lewat daftar pilihan
  const resolveSubjectId = (e: typeof initialExam) =>
    e.subjectId || opsi.subjects.find((s) => s.name === e.subjectName)?.id || "";
  const resolveClassId = (e: typeof initialExam) =>
    e.classId || opsi.classes.find((c) => c.name === e.className)?.id || "";

  const subjectId = resolveSubjectId(exam);
  const classId = resolveClassId(exam);

  const infoSavedComplete =
    savedExam !== null &&
    isExamInfoComplete({
      ...savedExam,
      subjectId: resolveSubjectId(savedExam),
      classId: resolveClassId(savedExam),
    });

  const saveLockSettings = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/ujian/pengaturan?id=${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: examLockEnabled,
          ...monitoring,
          violationLimit,
          violationAction,
        }),
      });
      const data = await res.json();
      alert(data.message ?? (res.ok ? "Pengaturan tersimpan" : "Gagal menyimpan pengaturan"));
    } catch {
      alert("Gagal menyimpan pengaturan Exam Lock");
    } finally {
      setSaving(false);
    }
  };

  // Exam Lock baru bisa dibuka kalau informasi lengkap DAN sudah ada soal.
  const lockTabOpen = infoSavedComplete && questions.length > 0;
  const lockTabHint = !infoSavedComplete
    ? "Lengkapi dan simpan Informasi Ujian terlebih dahulu."
    : "Tambahkan minimal 1 soal terlebih dahulu.";

  const calculatedEnd = calculateEndTime(exam.startTime, exam.duration);
  const computedEndTime = calculatedEnd.time;

  const handleSave = async () => {
    // Tab Exam Lock disimpan terpisah, tanpa validasi Informasi Ujian
    if (activeTab === "exam-lock") {
      await saveLockSettings();
      return;
    }

    const missing: string[] = [];
    if (!subjectId) missing.push("Mata Pelajaran");
    if (!classId) missing.push("Kelas");
    if (!exam.type) missing.push("Jenis Ujian");
    if (!exam.date) missing.push("Tanggal Ujian");
    if (!Number.isInteger(exam.duration) || exam.duration < 1) {
      missing.push("Durasi Pengerjaan");
    }
    if (!exam.startTime) missing.push("Waktu Mulai");
    if (!computedEndTime) missing.push("Waktu Selesai");
    if (!exam.description.trim()) missing.push("Deskripsi Ujian");

    if (missing.length > 0) {
      setActiveTab("informasi");
      alert(`Wajib diisi: ${missing.join(", ")}`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        subjectId,
        subject: opsi.subjects.find((s) => s.id === subjectId)?.name ?? exam.subjectName,
        classId,
        className: opsi.classes.find((c) => c.id === classId)?.name ?? exam.className,
        teacherId: exam.teacherId,
        type: exam.type,
        date: exam.date,
        startTime: exam.startTime,
        endTime: computedEndTime,
        duration: exam.duration,
        description: exam.description.trim(),
      };

      const res = await fetch(
        isNew ? "/api/ujian/baru" : `/api/ujian?id=${encodeURIComponent(id)}`,
        {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok) {
        if (isNew && data.id) {
          alert(data.message ?? "Ujian baru tersimpan sebagai draf");
          router.replace(`/ujian/${data.id}/edit`);
        } else {
          setSavedExam({ ...exam, subjectId, classId });
          alert("Perubahan tersimpan");
        }
      } else {
        alert(data.message);
      }
    } catch {
      alert("Gagal menyimpan ujian");
    } finally {
      setSaving(false);
    }
  };

  const sendQuestion = async (method: "POST" | "DELETE", body: object) => {
    const res = await fetch(`/api/ujian?id=${encodeURIComponent(id)}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) alert((await res.json()).message);
    return res.ok;
  };

  const saveQuestion = async (q: Question, image?: File) => {
    if (!(await sendQuestion("POST", q))) return false;

    if (image) {
      const form = new FormData();
      form.append("file", image);
      form.append("questionId", q.id);
      const res = await fetch(`/api/ujian/gambar?id=${encodeURIComponent(id)}`, { method: "POST", body: form });
      if (!res.ok) alert("Soal tersimpan, tapi gambar gagal diunggah");
    }

    setReload((n) => n + 1);
    return true;
  };

  const tabs = [
    {
      id: "informasi" as const,
      label: "Informasi Ujian",
      icon: BookOpen,
    },
    {
      id: "soal" as const,
      label: "Kelola Soal",
      icon: FileText,
    },
    {
      id: "exam-lock" as const,
      label: "Exam Lock",
      icon: ShieldCheck,
    },
  ];

  return (
    <>
      <section className="px-5 lg:px-8 xl:px-12 pt-6 lg:pt-9 pb-28 lg:pb-12 max-w-[1450px] mx-auto space-y-5">
        {/* BREADCRUMB */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <button
            onClick={() => router.push("/ujian")}
            className="hover:text-[#15395D]"
          >
            Daftar Ujian
          </button>
          <span>/</span>
          {!isNew && (
            <>
              <button
                onClick={() => router.push(`/ujian/${id}`)}
                className="hover:text-[#15395D]"
              >
                Detail Ujian
              </button>
              <span>/</span>
            </>
          )}
          <span className="font-medium text-[#15395D]">
            {isNew ? "Tambah Ujian" : "Edit Ujian"}
          </span>
        </div>

        {/* PAGE TITLE */}
        <div>
          <h2 className="text-xl font-bold sm:text-2xl">
            {isNew ? "Tambah Ujian Baru" : "Edit Pengaturan Ujian"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isNew
              ? "Lengkapi informasi dasar ujian untuk menyimpannya sebagai draf."
              : "Kelola informasi, soal, dan keamanan pelaksanaan ujian."}
          </p>
        </div>

        {/* TAB NAVIGATION */}
        <div className="rounded-2xl border border-[#E5EDF5] bg-white p-2 shadow-sm">
          <div className="grid grid-cols-3 gap-1">

            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              const locked =
                ready &&
                ((tab.id === "soal" && !infoSavedComplete) ||
                  (tab.id === "exam-lock" && !lockTabOpen));

              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (locked) {
                      alert(
                        tab.id === "exam-lock"
                          ? lockTabHint
                          : "Lengkapi dan simpan Informasi Ujian terlebih dahulu sebelum mengelola soal."
                      );
                      setActiveTab(infoSavedComplete ? "soal" : "informasi");
                      return;
                    }
                    setActiveTab(tab.id);
                  }}
                  title={
                    locked
                      ? tab.id === "exam-lock"
                        ? lockTabHint
                        : "Lengkapi dan simpan Informasi Ujian terlebih dahulu"
                      : undefined
                  }
                  className={`flex min-w-0 flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-3 text-center text-[10px] sm:text-sm font-medium transition ${
                    active
                      ? "bg-[#15395D] text-white"
                      : locked
                        ? "cursor-not-allowed text-slate-400 opacity-70 hover:bg-slate-50"
                        : "text-slate-500 hover:bg-[#F5F8FC] hover:text-[#15395D]"
                  }`}
                >
                  {locked ? (
                    <Lock size={15} className="shrink-0" />
                  ) : (
                    <Icon size={16} className="shrink-0" />
                  )}

                  <span className="leading-tight">
                    {tab.label}
                  </span>
                </button>
              );
            })}

          </div>
        </div>

        {/* INFORMASI UJIAN */}
        {activeTab === "informasi" && (
          <section className="rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
                <BookOpen size={20} />
              </div>
              <div>
                <h3 className="font-bold">Informasi Ujian</h3>
                <p className="text-xs text-slate-400">
                  Perbarui informasi dasar dan jadwal ujian.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={subjectId}
                  onChange={(e) =>
                    updateExam("subjectId", e.target.value)
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                >
                  <option value="">Pilih Mata Pelajaran</option>
                  {opsi.subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.code
                        ? `${subject.name} (${subject.code})`
                        : subject.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Kelas <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={classId}
                  onChange={(e) =>
                    updateExam("classId", e.target.value)
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                >
                  <option value="">Pilih Kelas</option>
                  {opsi.classes.map((kelas) => (
                    <option key={kelas.id} value={kelas.id}>
                      {labelKelas(kelas)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Guru Pengampu
                </label>
                <select
                  value={exam.teacherId}
                  onChange={(e) =>
                    updateExam("teacherId", e.target.value)
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                >
                  <option value="">Pilih Guru Pengampu</option>
                  {opsi.teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.full_name}
                    </option>
                  ))}
                  {exam.teacherId &&
                    !opsi.teachers.some(
                      (teacher) => teacher.id === exam.teacherId
                    ) && (
                      <option value={exam.teacherId}>
                        {exam.teacherName || "Guru tidak aktif"}
                      </option>
                    )}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Jenis Ujian <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={exam.type}
                  onChange={(e) => updateExam("type", e.target.value)}
                  className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                >
                  <option value="">Pilih Jenis Ujian</option>
                  <option value="UTS">UTS</option>
                  <option value="UAS">UAS</option>
                  <option value="DAILY">Ulangan Harian</option>
                  {exam.type &&
                    !["UTS", "UAS", "DAILY"].includes(exam.type) && (
                      <option value={exam.type}>Lainnya</option>
                    )}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Tanggal Ujian <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="date"
                  value={exam.date}
                  onChange={(e) => updateExam("date", e.target.value)}
                  className="w-full rounded-xl border border-[#DCE6F0] px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Durasi Pengerjaan (menit) <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={exam.duration}
                  onChange={(e) =>
                    updateExam("duration", Number(e.target.value))
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Waktu Mulai <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="time"
                  value={exam.startTime}
                  onChange={(e) =>
                    updateExam("startTime", e.target.value)
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Waktu Selesai <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  readOnly
                  type="time"
                  value={computedEndTime}
                  className="w-full cursor-not-allowed rounded-xl border border-[#DCE6F0] bg-[#F5F8FC] px-4 py-3 text-sm text-slate-600 outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-400">
                  Otomatis dihitung dari waktu mulai + durasi
                  {calculatedEnd.nextDay ? " (+1 hari)." : "."}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-medium">
                Deskripsi Ujian <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={4}
                value={exam.description}
                onChange={(e) =>
                  updateExam("description", e.target.value)
                }
                className="w-full resize-none rounded-xl border border-[#DCE6F0] px-4 py-3 text-sm outline-none focus:border-[#2677C7]"
              />
            </div>

            <p className="mt-4 text-xs text-slate-400">
              <span className="text-red-500">*</span> Wajib diisi. Guru Pengampu bersifat opsional.
            </p>
          </section>
        )}

        {/* KELOLA SOAL */}
        {activeTab === "soal" && !infoSavedComplete && (
          <section className="rounded-[20px] border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Lock size={22} />
            </div>
            <h3 className="mt-4 font-bold text-[#15395D]">
              {ready
                ? "Informasi Ujian Belum Lengkap"
                : "Memuat Informasi Ujian..."}
            </h3>
            {ready && (
              <>
                <p className="mx-auto mt-1 max-w-md text-sm text-amber-800">
                  Lengkapi dan simpan semua kolom wajib pada tab Informasi Ujian
                  terlebih dahulu sebelum menambah atau mengimpor soal.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("informasi")}
                  className="mt-4 rounded-xl bg-[#15395D] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#102F4D]"
                >
                  Lengkapi Informasi Ujian
                </button>
              </>
            )}
          </section>
        )}

        {activeTab === "soal" && infoSavedComplete && (
          <section className="rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="font-bold">Kelola Soal</h3>
                  <p className="text-xs text-slate-400">
                    Atur daftar soal dalam ujian ini.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                 <Link
                  href={`/import?examId=${encodeURIComponent(id)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F28B3C] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#E97829]"
                >
                  <Upload size={17} />
                  Impor Soal
                </Link>
                <button onClick={() => handleAddQuestion("MULTIPLE_CHOICE")} className="rounded-xl bg-[#15395D] px-4 py-3 text-sm font-medium text-white">
                  + Tambah Soal
                </button>
                <button onClick={() => setAddPassage(true)} className="rounded-xl border border-[#15395D] px-4 py-3 text-sm font-medium text-[#15395D]">
                  + Tambah Bacaan
                </button>
              </div>
            </div>

            <div className="mt-6 rounded-xl bg-[#F5F8FC] p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-500">
                  Total soal
                </span>
                <span className="text-lg font-bold">
                  {questions.length}
                </span>
              </div>
            </div>

            {newQuestion && (
              <div className="mt-4">
                <QuestionCard
                  key={newQuestion.id}
                  startEditing
                  number={Math.max(0, ...questions.map((q) => q.number ?? 0)) + 1}
                  question={newQuestion}
                  onCancel={() => setNewQuestion(null)}
                  onDelete={() => setNewQuestion(null)}
                  onSave={async (q, image) => {
                    const ok = await saveQuestion(q, image);
                    if (ok) setNewQuestion(null);
                    return ok;
                  }}
                />
              </div>
            )}

            {addPassage && (
              <BacaanForm
                examId={id}
                onCancel={() => setAddPassage(false)}
                onDone={() => { setAddPassage(false); setReload((n) => n + 1); }}
              />
            )}

            <div className="mt-4 space-y-3">
              {questions.map((question, index) => {
                const p = question.passage;
                const showPassage = p && p.id !== questions[index - 1]?.passage?.id;

                return (
                  <div key={question.id} className="space-y-3">
                    {showPassage && (
                      <div className="rounded-xl border border-[#E5EDF5] bg-[#F5F8FC] p-4">
                        <p className="mb-2 text-xs font-bold text-[#2677C7]">Bacaan</p>
                        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">
                          <MathText text={p.passage_text} />
                        </p>
                      </div>
                    )}

                    <QuestionCard
                      number={question.number ?? index + 1}
                      question={question}
                      onSave={async (q, image) => {
                        return saveQuestion(q, image);
                      }}
                      onDelete={async () => {
                        if (!confirm("Hapus soal ini?")) return;
                        if (await sendQuestion("DELETE", { id: question.id })) {
                          handleDeleteQuestion(question.id);
                        }
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* EXAM LOCK */}
        {activeTab === "exam-lock" && !lockTabOpen && (
          <section className="rounded-[20px] border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
            {ready ? lockTabHint : "Memuat data ujian..."}
          </section>
        )}

        {activeTab === "exam-lock" && lockTabOpen && (
          <div className="space-y-5">
            {/* MAIN TOGGLE */}
            <section className="rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#2677C7]">
                    <ShieldCheck size={23} />
                  </div>

                  <div>
                    <h3 className="font-bold">Exam Lock</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Aktifkan sistem pengamanan untuk memantau
                      aktivitas siswa selama ujian berlangsung.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={examLockEnabled}
                  onClick={() =>
                    setExamLockEnabled(!examLockEnabled)
                  }
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                    examLockEnabled ? "bg-[#21965F]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      examLockEnabled ? "left-6" : "left-1"
                    }`}
                  />
                </button>
              </div>

              <div
                className={`mt-5 flex items-start gap-2 rounded-xl p-3 text-xs leading-relaxed ${
                  examLockEnabled
                    ? "bg-green-50 text-green-700"
                    : "bg-slate-50 text-slate-500"
                }`}
              >
                <Info size={16} className="mt-0.5 shrink-0" />
                {examLockEnabled
                  ? "Exam Lock aktif. Guru dapat mengatur jenis monitoring yang akan diterapkan."
                  : "Exam Lock tidak aktif. Monitoring pelanggaran tidak akan diterapkan pada ujian ini."}
              </div>
            </section>

            {/* MONITORING OPTIONS */}
            <section
              className={`rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6 ${
                !examLockEnabled ? "opacity-50" : ""
              }`}
            >
              <div className="mb-5 flex items-center gap-2">
                <Settings2 size={19} className="text-[#2677C7]" />
                <div>
                  <h3 className="font-bold">Monitoring Aktivitas</h3>
                  <p className="text-xs text-slate-400">
                    Pilih aktivitas yang ingin dipantau.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {monitoringOptions.map((option) => {
                  const Icon = option.icon;
                  const checked = monitoring[option.key];

                  return (
                    <div
                      key={option.key}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[#E5EDF5] p-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F2F6FB] text-[#2677C7]">
                          <Icon size={19} />
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold">
                            {option.title}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-400">
                            {option.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        disabled={!examLockEnabled}
                        onClick={() =>
                          toggleMonitoring(option.key)
                        }
                        className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed ${
                          checked ? "bg-[#21965F]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${
                            checked ? "left-6" : "left-1"
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* VIOLATION LIMIT */}
            <section
              className={`rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6 ${
                !examLockEnabled ? "opacity-50" : ""
              }`}
            >
              <div className="mb-5 flex items-center gap-2">
                <AlertTriangle size={19} className="text-[#E99A35]" />
                <div>
                  <h3 className="font-bold">Batas Pelanggaran</h3>
                  <p className="text-xs text-slate-400">
                    Tentukan jumlah toleransi pelanggaran siswa.
                  </p>
                </div>
              </div>

              <div className="max-w-md">
                <label className="mb-2 block text-sm font-medium">
                  Maksimal jumlah pelanggaran
                </label>

                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={violationLimit}
                    disabled={!examLockEnabled}
                    onChange={(e) =>
                      setViolationLimit(
                        Math.max(1, Math.min(20, Number(e.target.value)))
                      )
                    }
                    className="w-28 rounded-xl border border-[#DCE6F0] px-4 py-3 text-sm font-semibold outline-none focus:border-[#2677C7] disabled:bg-slate-100"
                  />
                  <span className="text-sm text-slate-500">
                    kali pelanggaran
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-400">
                  Sistem akan menjalankan tindakan setelah siswa
                  mencapai batas pelanggaran yang ditentukan.
                </p>
              </div>
            </section>

            {/* VIOLATION ACTION */}
            <section
              className={`rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6 ${
                !examLockEnabled ? "opacity-50" : ""
              }`}
            >
              <div className="mb-5">
                <h3 className="font-bold">Tindakan Sistem</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Pilih tindakan ketika batas pelanggaran tercapai.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    value: "warning",
                    title: "Berikan Peringatan",
                    description:
                      "Sistem menampilkan peringatan kepada siswa.",
                  },
                  {
                    value: "lock",
                    title: "Kunci Pengerjaan Ujian",
                    description:
                      "Siswa tidak dapat melanjutkan pengerjaan ujian.",
                  },
                  {
                    value: "submit",
                    title: "Akhiri Ujian Otomatis",
                    description:
                      "Sistem mengakhiri sesi ujian siswa secara otomatis.",
                  },
                ].map((item) => (
                  <label
                    key={item.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      violationAction === item.value
                        ? "border-[#2677C7] bg-[#F3F8FD]"
                        : "border-[#E5EDF5] hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="violationAction"
                      value={item.value}
                      checked={violationAction === item.value}
                      disabled={!examLockEnabled}
                      onChange={(e) =>
                        setViolationAction(e.target.value)
                      }
                      className="mt-1 accent-[#15395D]"
                    />

                    <div>
                      <p className="text-sm font-semibold">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {item.description}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* NOTICE */}
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
              <Info size={18} className="mt-0.5 shrink-0" />
              <p className="text-xs leading-relaxed">
                Beberapa aktivitas browser memiliki keterbatasan
                deteksi, terutama di HP. Simpan perubahan sebelum
                siswa mulai mengerjakan.
              </p>
            </div>
          </div>
        )}

        {/* FOOTER ACTIONS */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <button
            onClick={() => router.push(isNew ? "/ujian" : `/ujian/${id}`)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-5 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={17} />
            Kembali
          </button>

          <button
            onClick={handleSave}
            disabled={saving || (activeTab === "exam-lock" ? !lockReady || !lockTabOpen : !ready)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#15395D] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#102F4D] disabled:opacity-50"
          >
            <Save size={17} />
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      </section>
    </>
  );
}