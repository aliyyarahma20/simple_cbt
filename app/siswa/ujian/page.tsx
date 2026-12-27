"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  LayoutGrid,
  Maximize,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";

import Modal from "@/components/siswa/Modal";
import { SiswaLoading } from "@/components/siswa/SiswaStepLayout";
import {
  updateSiswaSession,
  useSiswaGuard,
  getSiswaSession,
  type SiswaSession,
} from "@/lib/siswa-session";
import { apiRequest } from "@/lib/api";
import type { LockSettings } from "@/lib/exam-lock";
import MathText from "@/app/(protected)/ujian/[id]/edit/MathText";

// ==========================================
// HELPER
// ==========================================

type Question = {
  id: string;
  number: number;
  type: string;
  text: string;
  options: { label: string; text: string }[];
  images: string[];
  passage: { text: string; images: string[] } | null;
};

type ExamData = {
  lock: LockSettings;
  violations: number;
  exam: {
    subject: string;
    className: string;
    status: string;
    remainingSeconds: number;
  };
  questions: Question[];
  answers: Record<string, string>;
};

type ViolationType =
  | "TAB_SWITCH"
  | "WINDOW_BLUR"
  | "EXIT_FULLSCREEN"
  | "COPY"
  | "RIGHT_CLICK";

const VIOLATION_MESSAGES: Record<ViolationType, string> = {
  TAB_SWITCH: "Kamu terdeteksi berpindah tab atau aplikasi.",
  WINDOW_BLUR: "Jendela ujian kehilangan fokus.",
  EXIT_FULLSCREEN: "Kamu keluar dari mode layar penuh.",
  COPY: "Menyalin atau menempel tidak diizinkan selama ujian.",
  RIGHT_CLICK: "Klik kanan tidak diizinkan selama ujian.",
};

function formatTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Jam yang berdetak tiap detik (aman untuk SSR)
const subscribeTick = (callback: () => void) => {
  const id = setInterval(callback, 1000);

  return () => clearInterval(id);
};

const getNowSeconds = () => Math.floor(Date.now() / 1000) * 1000;

// Status layar penuh
const subscribeFullscreen = (callback: () => void) => {
  document.addEventListener("fullscreenchange", callback);

  return () =>
    document.removeEventListener("fullscreenchange", callback);
};

const getIsFullscreen = () => !!document.fullscreenElement;

const noopSubscribe = () => () => {};

const getFullscreenSupported = () =>
  typeof document.documentElement.requestFullscreen === "function";

// ==========================================
// PAGE
// ==========================================

export default function ExamPage() {
  const session = useSiswaGuard("ujian");
  const [data, setData] = useState<(ExamData & { deadline: number }) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<ExamData>("/api/siswa/ujian")
      .then((result) => {
        if (result.exam.status !== "IN_PROGRESS") {
          updateSiswaSession(() => ({ finishedAt: Date.now() }));
          return;
        }
        // Sisa waktu dari server, jadi jam HP/laptop yang salah tidak berpengaruh.
        setData({ ...result, deadline: Date.now() + result.exam.remainingSeconds * 1000 });
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return <p className="p-8 text-center text-sm text-red-600">{error}</p>;
  }

  if (!session || !data) return <SiswaLoading />;

  return <ExamRunner session={session} data={data} />;
}

type ExamRunnerProps = {
  session: SiswaSession;
  data: ExamData & { deadline: number };
};

function ExamRunner({ session, data }: ExamRunnerProps) {
  const { exam, questions, deadline, lock } = data;
  const countRef = useRef(data.violations);
  const leavingRef = useRef(false);

  const [answers, setAnswers] = useState<Record<string, string>>(data.answers);
  const [saveState, setSaveState] = useState("");

  // Jawaban yang belum sampai ke server.
  const pendingRef = useRef(new Map<string, string>());
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showNav, setShowNav] = useState(false);
  const [showFinish, setShowFinish] = useState(false);
  const [violation, setViolation] = useState<{
    type: ViolationType;
    count: number;
  } | null>(null);

  const [retry, setRetry] = useState(0);
  const finishedRef = useRef(false);
  const lastViolationRef = useRef(0);
  const hasEnteredFullscreenRef = useRef(false);

  const now = useSyncExternalStore(subscribeTick, getNowSeconds, () => 0);

  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    getIsFullscreen,
    () => false
  );

  const fullscreenSupported = useSyncExternalStore(
    noopSubscribe,
    getFullscreenSupported,
    () => false
  );

  // ==========================================
  // DATA SOAL & JAWABAN
  // ==========================================

  const question = questions[currentIndex];
  const flagged = new Set(session.flagged);
  const isMultiple = question.type === "MULTIPLE_ANSWER";
  const chosen = (answers[question.id] ?? "").split(",").filter(Boolean);

  const answeredCount = questions.filter((item) => answers[item.id]).length;

  const flaggedCount = flagged.size;
  const unansweredCount = questions.length - answeredCount;

  // Dikirim satu per satu supaya urutannya tidak tertukar.
  const flush = useCallback(() => {
    queueRef.current = queueRef.current.then(async () => {
      for (const [questionId, answer] of Array.from(pendingRef.current)) {
        try {
          await apiRequest("/api/siswa/jawaban", {
            method: "PUT",
            body: JSON.stringify({ questionId, answer }),
          });
          if (pendingRef.current.get(questionId) === answer) {
            pendingRef.current.delete(questionId);
          }
        } catch {
          setSaveState("Belum tersimpan, mencoba lagi...");
          return;
        }
      }
      setSaveState("Semua jawaban tersimpan");
    });
    return queueRef.current;
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (pendingRef.current.size) flush();
    }, 3000);
    return () => clearInterval(id);
  }, [flush]);

  const saveAnswer = (questionId: string, answer: string, now = true) => {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
    pendingRef.current.set(questionId, answer);
    setSaveState("Menyimpan...");
    if (now) flush();
  };

  const selectAnswer = (label: string) => {
    if (isMultiple) {
      const next = chosen.includes(label)
        ? chosen.filter((item) => item !== label)
        : [...chosen, label].sort();
      saveAnswer(question.id, next.join(","));
    } else {
      // Klik pilihan yang sama lagi = batalkan jawaban
      saveAnswer(question.id, answers[question.id] === label ? "" : label);
    }
  };

  const toggleFlag = (number: number) => {
    updateSiswaSession((current) => ({
      flagged: current.flagged.includes(number)
        ? current.flagged.filter((id) => id !== number)
        : [...current.flagged, number],
    }));
  };

  const goTo = (index: number) => {
    setCurrentIndex(index);
    setShowNav(false);
  };

  // ==========================================
  // KUMPULKAN UJIAN
  // useSiswaGuard otomatis mengarahkan ke /siswa/selesai
  // ==========================================

  const finish = useCallback(async () => {
    if (finishedRef.current) return;

    finishedRef.current = true;
    const timeUp = Date.now() >= deadline;

    try {
      await flush();
      if (pendingRef.current.size && !timeUp) {
        throw new Error("Masih ada jawaban yang belum tersimpan. Cek koneksi, lalu coba lagi.");
      }
      await apiRequest("/api/siswa/selesai", { method: "POST" });
    } catch (error) {
      finishedRef.current = false;
      setShowFinish(false);
      setSaveState(error instanceof Error ? error.message : "Gagal mengumpulkan.");
      // Waktu habis: dicoba lagi otomatis.
      if (timeUp) setTimeout(() => setRetry((n) => n + 1), 3000);
      return;
    }

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    updateSiswaSession(() => ({ finishedAt: Date.now() }));
  }, [deadline, flush]);

  // ==========================================
  // TIMER
  // ==========================================

  const remainingSeconds = Math.max(0, Math.ceil((deadline - now) / 1000));

  useEffect(() => {
    if (remainingSeconds <= 0) {
      finish();
    }
  }, [remainingSeconds, finish, retry]);

  // ==========================================
  // EXAM LOCK
  // ==========================================

  const registerViolation = useCallback(
    async (type: ViolationType) => {
      if (finishedRef.current || leavingRef.current) return;

      // Satu aksi bisa memicu beberapa event (mis. blur + tab berpindah)
      const time = Date.now();

      if (time - lastViolationRef.current < 1500) return;

      lastViolationRef.current = time;

      let count = countRef.current + 1;
      let status = "IN_PROGRESS";

      // Kalau ini bisa menutup ujian, kirim dulu jawaban yang tertunda.
      if (lock.violationAction !== "warning" && count >= lock.violationLimit) {
        await flush();
      }

      try {
        // keepalive: tetap terkirim walau tab sedang disembunyikan.
        const result = await apiRequest<{ count: number; status: string }>(
          "/api/siswa/pelanggaran",
          { method: "POST", keepalive: true, body: JSON.stringify({ type }) }
        );
        count = result.count;
        status = result.status;
      } catch {
        // Offline: peringatan tetap ditampilkan.
      }

      countRef.current = count;
      updateSiswaSession(() => ({ violations: count }));

      if (status !== "IN_PROGRESS") {
        finishedRef.current = true;
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        updateSiswaSession(() => ({ finishedAt: Date.now() }));
        return;
      }

      setViolation({ type, count });
    },
    [lock.violationAction, lock.violationLimit, flush]
  );

  useEffect(() => {
    if (isFullscreen) {
      hasEnteredFullscreenRef.current = true;
    }
  }, [isFullscreen]);

  useEffect(() => {
    const onVisibility = () => {
      if (lock.tabSwitch && document.hidden) registerViolation("TAB_SWITCH");
    };

    const onBlur = () => {
      if (lock.windowBlur) registerViolation("WINDOW_BLUR");
    };

    const onFullscreenChange = () => {
      if (
        lock.fullscreen &&
        !document.fullscreenElement &&
        hasEnteredFullscreenRef.current
      ) {
        registerViolation("EXIT_FULLSCREEN");
      }
    };

    const onClipboard = (event: Event) => {
      event.preventDefault();
      registerViolation("COPY");
    };

    const onContextMenu = (event: Event) => {
      event.preventDefault();
      registerViolation("RIGHT_CLICK");
    };

    // Mencegah refresh/tutup tab yang tidak disengaja
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (finishedRef.current) return;
      event.preventDefault();
      // Refresh halaman tidak dihitung sebagai pindah tab.
      leavingRef.current = true;
      setTimeout(() => (leavingRef.current = false), 3000);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("beforeunload", onBeforeUnload);

    if (lock.copyPaste) {
      document.addEventListener("copy", onClipboard);
      document.addEventListener("cut", onClipboard);
      document.addEventListener("paste", onClipboard);
    }

    if (lock.rightClick) {
      document.addEventListener("contextmenu", onContextMenu);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener(
        "fullscreenchange",
        onFullscreenChange
      );
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("copy", onClipboard);
      document.removeEventListener("cut", onClipboard);
      document.removeEventListener("paste", onClipboard);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, [lock, registerViolation]);

  const enterFullscreen = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const needsFullscreen =
    lock.fullscreen && fullscreenSupported && !isFullscreen;

  // ==========================================
  // TAMPILAN
  // ==========================================

  const lowTime = remainingSeconds <= 300;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === questions.length - 1;
  const progress = (answeredCount / questions.length) * 100;

  const navProps = {
    questions,
    currentIndex,
    answers,
    flagged,
    onSelect: goTo,
  };

  return (
    <div className="min-h-screen">

      {/* HEADER */}
      <header className="sticky top-0 z-30 bg-[#15395D] text-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 lg:px-8">

          <div className="flex min-w-0 items-center gap-3">
            <ShieldCheck size={24} className="hidden shrink-0 sm:block" />

            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold sm:text-base">
                {exam.subject} - Kelas {exam.className}
              </h1>

              <p className="truncate text-xs text-blue-200">
                {session.name} • {session.className}
              </p>
            </div>
          </div>

          <div
            className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold tabular-nums ${
              lowTime ? "bg-red-500" : "bg-white/10"
            }`}
            aria-label="Sisa waktu"
          >
            <Clock3 size={17} />
            {formatTime(remainingSeconds)}
          </div>

        </div>

        {/* PROGRESS */}
        <div className="h-1 bg-white/10">
          <div
            className="h-full bg-[#F59E42] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {/* BODY */}
      <div className="mx-auto grid max-w-[1200px] gap-5 px-4 py-5 pb-28 lg:grid-cols-[1fr_320px] lg:px-8 lg:pb-8">

        {/* SOAL */}
        <section className="rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm sm:p-6">

          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#2677C7]">
              Soal {currentIndex + 1} dari {questions.length}
            </p>

            <button
              onClick={() => toggleFlag(question.number)}
              aria-pressed={flagged.has(question.number)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                flagged.has(question.number)
                  ? "border-[#F59E42] bg-[#FFF2E6] text-[#D97706]"
                  : "border-[#DCE6F0] text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Flag size={14} />
              Ragu-ragu
            </button>
          </div>

          {question.passage && (
            <div className="mt-4 rounded-xl bg-[#F8FAFD] p-4 text-sm leading-relaxed whitespace-pre-wrap">
              <MathText text={question.passage.text} />
              {question.passage.images.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={id} src={`/api/siswa/gambar/${id}`} alt="Gambar bacaan" className="mt-3 max-w-full rounded-lg" />
              ))}
            </div>
          )}

          <div className="mt-5 text-base leading-relaxed whitespace-pre-wrap sm:text-lg">
            <MathText text={question.text} />
          </div>

          {question.images.map((id) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={id} src={`/api/siswa/gambar/${id}`} alt="Gambar soal" className="mt-3 max-w-full rounded-lg" />
          ))}

          {isMultiple && (
            <p className="mt-3 text-xs text-slate-400">Boleh pilih lebih dari satu jawaban.</p>
          )}

          {question.options.length === 0 && (
            <textarea
              key={question.id}
              value={answers[question.id] ?? ""}
              onChange={(e) => saveAnswer(question.id, e.target.value, false)}
              onBlur={() => flush()}
              rows={6}
              maxLength={10000}
              placeholder="Tulis jawabanmu di sini"
              className="mt-6 w-full rounded-xl border border-slate-200 bg-[#F8FAFD] p-4 text-sm outline-none focus:border-[#15395D]"
            />
          )}

          <div className="mt-6 space-y-3">
            {question.options.map((option) => {
              const selected = chosen.includes(option.label);

              return (
                <button
                  key={option.label}
                  onClick={() => selectAnswer(option.label)}
                  aria-pressed={selected}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition sm:p-4 ${
                    selected
                      ? "border-[#15395D] bg-[#EAF3FC]"
                      : "border-[#E5EDF5] hover:border-[#B9D1EA] hover:bg-[#F8FAFD]"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      selected
                        ? "bg-[#15395D] text-white"
                        : "bg-[#F2F6FB] text-slate-500"
                    }`}
                  >
                    {option.label}
                  </span>

                  <span className="text-sm sm:text-base">
                    <MathText text={option.text} />
                  </span>
                </button>
              );
            })}
          </div>

          <p role="status" className="mt-4 text-xs text-slate-400">{saveState}</p>

          {/* PREV / NEXT */}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#EEF2F7] pt-5">
            <button
              onClick={() => setCurrentIndex((index) => index - 1)}
              disabled={isFirst}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm font-medium text-[#15395D] transition hover:bg-[#F5F8FC] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={17} />
              Sebelumnya
            </button>

            {isLast ? (
              <button
                onClick={() => setShowFinish(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#21965F] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1B7F50]"
              >
                Selesai Ujian
              </button>
            ) : (
              <button
                onClick={() => setCurrentIndex((index) => index + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#15395D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#102F4D]"
              >
                Selanjutnya
                <ChevronRight size={17} />
              </button>
            )}
          </div>

        </section>

        {/* NAVIGASI NOMOR (DESKTOP) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-[20px] border border-[#E5EDF5] bg-white p-5 shadow-sm">
            <h2 className="font-bold">Daftar Soal</h2>

            <p className="mt-1 text-xs text-slate-400">
              {answeredCount} dari {questions.length} soal terjawab
            </p>

            <div className="mt-4">
              <QuestionNav {...navProps} />
            </div>

            <NavLegend />

            <button
              onClick={() => setShowFinish(true)}
              className="mt-5 w-full rounded-xl bg-[#15395D] py-3 text-sm font-semibold text-white transition hover:bg-[#102F4D]"
            >
              Selesai Ujian
            </button>
          </div>
        </aside>

      </div>

      {/* BOTTOM BAR (MOBILE) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E7EEF6] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto flex max-w-[500px] gap-3">
          <button
            onClick={() => setShowNav(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] py-3 text-sm font-medium text-[#15395D]"
          >
            <LayoutGrid size={17} />
            Daftar Soal ({answeredCount}/{questions.length})
          </button>

          <button
            onClick={() => setShowFinish(true)}
            className="flex-1 rounded-xl bg-[#15395D] py-3 text-sm font-semibold text-white"
          >
            Selesai
          </button>
        </div>
      </div>

      {/* SHEET NAVIGASI NOMOR (MOBILE) */}
      {showNav && (
        <div
          className="fixed inset-0 z-[100] flex items-end bg-slate-900/40 lg:hidden"
          onClick={() => setShowNav(false)}
        >
          <div
            className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-bold">Daftar Soal</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {answeredCount} dari {questions.length} soal terjawab
                </p>
              </div>

              <button
                onClick={() => setShowNav(false)}
                aria-label="Tutup"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <QuestionNav {...navProps} />

            <NavLegend />
          </div>
        </div>
      )}

      {/* KONFIRMASI KUMPULKAN */}
      {showFinish && (
        <Modal onClose={() => setShowFinish(false)}>
          <h2 className="text-lg font-bold">Kumpulkan Ujian?</h2>

          <p className="mt-2 text-sm text-slate-500">
            Jawaban tidak dapat diubah setelah dikumpulkan.
          </p>

          <div className="mt-4 space-y-2 rounded-xl bg-[#F2F6FB] p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Terjawab</span>
              <span className="font-semibold">
                {answeredCount} soal
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-500">Belum dijawab</span>
              <span
                className={`font-semibold ${
                  unansweredCount > 0 ? "text-red-500" : ""
                }`}
              >
                {unansweredCount} soal
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-500">Ragu-ragu</span>
              <span className="font-semibold">{flaggedCount} soal</span>
            </div>
          </div>

          <div className="mt-5 flex gap-3">
            <button
              onClick={() => setShowFinish(false)}
              className="flex-1 rounded-xl border border-[#DCE6F0] py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Kembali
            </button>

            <button
              onClick={finish}
              className="flex-1 rounded-xl bg-[#21965F] py-3 text-sm font-semibold text-white hover:bg-[#1B7F50]"
            >
              Kumpulkan
            </button>
          </div>
        </Modal>
      )}

      {/* PERINGATAN PELANGGARAN */}
      {violation && (
        <Modal layer="z-[130]">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange-500">
            <ShieldAlert size={26} />
          </div>

          <h2 className="mt-4 text-lg font-bold">
            Pelanggaran Terdeteksi
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {VIOLATION_MESSAGES[violation.type]}
          </p>

          <p className="mt-3 text-sm font-semibold text-orange-600">
            Pelanggaran ke-{violation.count} dari batas{" "}
            {lock.violationLimit}.
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Pelanggaran dicatat dan dilaporkan ke pengawas.
          </p>

          <button
            onClick={() => setViolation(null)}
            className="mt-5 w-full rounded-xl bg-[#15395D] py-3 text-sm font-semibold text-white hover:bg-[#102F4D]"
          >
            Saya Mengerti
          </button>
        </Modal>
      )}

      {/* WAJIB LAYAR PENUH */}
      {needsFullscreen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#15395D] p-6 text-center text-white">
          <div className="max-w-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
              <Maximize size={30} />
            </div>

            <h2 className="mt-5 text-xl font-bold">
              Mode Layar Penuh Diperlukan
            </h2>

            <p className="mt-2 text-sm text-blue-100">
              Ujian harus dikerjakan dalam mode layar penuh. Waktu
              ujian tetap berjalan.
            </p>

            <button
              onClick={enterFullscreen}
              className="mt-6 w-full rounded-xl bg-[#F28B3C] py-3.5 text-sm font-semibold text-white hover:bg-[#E97829]"
            >
              Masuk Layar Penuh
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

// ==========================================
// KOMPONEN KECIL
// ==========================================

type QuestionNavProps = {
  questions: { id: string; number: number }[];
  currentIndex: number;
  answers: Record<string, string>;
  flagged: Set<number>;
  onSelect: (index: number) => void;
};

function QuestionNav({
  questions,
  currentIndex,
  answers,
  flagged,
  onSelect,
}: QuestionNavProps) {
  return (
    <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5">
      {questions.map((item, index) => {
        const isCurrent = index === currentIndex;
        const isFlagged = flagged.has(item.number);
        const isAnswered = !!answers[item.id];

        const tone = isFlagged
          ? "border-[#F59E42] bg-[#F59E42] text-white"
          : isAnswered
            ? "border-[#15395D] bg-[#15395D] text-white"
            : "border-[#DCE6F0] bg-white text-slate-500 hover:bg-slate-50";

        return (
          <button
            key={item.id}
            onClick={() => onSelect(index)}
            aria-label={`Soal ${index + 1}`}
            aria-current={isCurrent ? "true" : undefined}
            className={`aspect-square rounded-lg border text-sm font-semibold transition ${tone} ${
              isCurrent ? "ring-2 ring-[#2677C7] ring-offset-2" : ""
            }`}
          >
            {index + 1}
          </button>
        );
      })}
    </div>
  );
}

function NavLegend() {
  const items = [
    { label: "Terjawab", className: "bg-[#15395D]" },
    { label: "Ragu-ragu", className: "bg-[#F59E42]" },
    { label: "Belum", className: "border border-[#DCE6F0] bg-white" },
  ];

  return (
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded ${item.className}`} />
          {item.label}
        </span>
      ))}
    </div>
  );
}