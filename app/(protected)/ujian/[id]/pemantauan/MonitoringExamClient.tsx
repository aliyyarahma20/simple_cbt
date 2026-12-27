
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Search,
  Users,
  UserCheck,
  Clock3,
  AlertTriangle,
  ShieldCheck,
  Eye,
  RefreshCw,
  X,
} from "lucide-react";

import { usePageHeader } from "@/components/layout/PageHeaderContext";


type MonitoringExamClientProps = {
  id: string;
};

type ParticipantStatus = "Mengerjakan" | "Selesai" | "Belum Mulai" | "Terkunci";

type Participant = {
  id: string;
  name: string;
  nis: string;
  className: string;
  startedAt: string;
  status: ParticipantStatus;
  answered: number;
  violations: number;
  lastActivity: string;
  log: { type: string; time: string }[];
};

type Data = {
  exam: { subject: string; className: string; type: string; date: string; time: string; state: string };
  totalQuestions: number;
  participants: (Omit<Participant, "status" | "violations"> & { status: string })[];
};

const STATUS_LABEL: Record<string, ParticipantStatus> = {
  NOT_STARTED: "Belum Mulai",
  IN_PROGRESS: "Mengerjakan",
  SUBMITTED: "Selesai",
  LOCKED: "Terkunci",
};

const VIOLATION_LABEL: Record<string, string> = {
  TAB_SWITCH: "Pindah tab",
  WINDOW_BLUR: "Jendela kehilangan fokus",
  EXIT_FULLSCREEN: "Keluar layar penuh",
  COPY: "Salin/tempel",
  RIGHT_CLICK: "Klik kanan",
};

const statusStyles: Record<ParticipantStatus, string> = {
  Mengerjakan: "bg-blue-50 text-blue-600",
  Selesai: "bg-green-50 text-green-600",
  "Belum Mulai": "bg-slate-100 text-slate-500",
  Terkunci: "bg-red-50 text-red-600",
};

export default function MonitoringExamClient({
  id,
}: MonitoringExamClientProps) {
  const router = useRouter();

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const url = `/api/ujian/pemantauan?id=${encodeURIComponent(id)}`;

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      setData(body);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil data");
    }
  }, [url]);

  useEffect(() => {
    // Diperbarui otomatis setiap 5 detik.
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const participants: Participant[] = useMemo(
    () =>
      (data?.participants ?? []).map((item) => ({
        ...item,
        startedAt: item.startedAt ?? "-",
        status: STATUS_LABEL[item.status],
        violations: item.log.length,
      })),
    [data]
  );

  const unlock = async (participant: Participant) => {
    if (!confirm(`Buka kunci ${participant.name}?`)) return;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ participantId: participant.id }),
    });
    alert((await res.json()).message);
    load();
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("Semua");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Diambil dari data terbaru supaya isi detail ikut diperbarui.
  const selectedParticipant = participants.find((item) => item.id === selectedId) ?? null;
  const setSelectedParticipant = (item: Participant | null) => setSelectedId(item?.id ?? null);

  const examInfo = data?.exam ?? {
    subject: "-",
    className: "-",
    type: "-",
    date: "-",
    time: "-",
    state: "Memuat",
  };

  // Subtitle header mobile: "Matematika - Kelas X TKJ"
  usePageHeader({
    mobileSubtitle: `${examInfo.subject} - Kelas ${examInfo.className}`,
  });

  const totalParticipants = participants.length;

  const workingCount = participants.filter(
    (item) => item.status === "Mengerjakan"
  ).length;

  const completedCount = participants.filter(
    (item) => item.status === "Selesai"
  ).length;

  const notStartedCount = participants.filter(
    (item) => item.status === "Belum Mulai"
  ).length;

  const totalViolations = participants.reduce(
    (total, item) => total + item.violations,
    0
  );

  const filteredParticipants = useMemo(() => {
    return participants.filter((participant) => {
      const matchesSearch =
        participant.name
          .toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        participant.nis.includes(searchQuery);

      const matchesStatus =
        activeFilter === "Semua" ||
        participant.status === activeFilter;

      return matchesSearch && matchesStatus;
    });
  }, [participants, searchQuery, activeFilter]);

  const handleReset = () => {
    setSearchQuery("");
    setActiveFilter("Semua");
  };

  return (
    <>
      <section className="px-5 lg:px-8 xl:px-12 pt-6 lg:pt-9 pb-28 lg:pb-12 max-w-[1450px] mx-auto space-y-5">
        {/* BREADCRUMB */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
          <button
            onClick={() => router.push("/ujian")}
            className="hover:text-[#15395D]"
          >
            Daftar Ujian
          </button>
          <span>/</span>
          <button
            onClick={() => router.push(`/ujian/${id}`)}
            className="hover:text-[#15395D]"
          >
            Detail Ujian
          </button>
          <span>/</span>
          <span className="font-medium text-[#15395D]">
            Pemantauan Ujian
          </span>
        </div>

        {/* EXAM INFORMATION */}
        <section className="bg-white border border-[#E5EDF5] rounded-[16px] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">
                  {examInfo.subject}
                </h2>
                <span className="rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-semibold text-green-600">
                  {examInfo.state}
                </span>
              </div>

              <p className="text-xs text-slate-500 mt-1">
                Kelas {examInfo.className} • {examInfo.type}
              </p>

              <p className="text-xs text-slate-400 mt-2">
                {examInfo.date} • {examInfo.time}
              </p>
            </div>

            <button
              onClick={() => router.push(`/ujian/${id}`)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-xs font-medium hover:bg-[#F5F8FC] transition"
            >
              <ArrowLeft size={15} />
              Detail Ujian
            </button>
          </div>
        </section>

        {/* SUMMARY CARDS */}
        <section>
          <h3 className="font-bold text-sm mb-3">
            Ringkasan Peserta
          </h3>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E5EDF5] rounded-2xl p-4 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users size={18} />
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Total Peserta
              </p>
              <p className="text-xl font-bold mt-1">
                {totalParticipants}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Siswa terdaftar
              </p>
            </div>

            <div className="bg-white border border-[#E5EDF5] rounded-2xl p-4 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-green-50 text-green-600 flex items-center justify-center">
                <UserCheck size={18} />
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Sedang Mengerjakan
              </p>
              <p className="text-xl font-bold mt-1">
                {workingCount}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Peserta aktif
              </p>
            </div>

            <div className="bg-white border border-[#E5EDF5] rounded-2xl p-4 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Clock3 size={18} />
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Belum Selesai
              </p>
              <p className="text-xl font-bold mt-1">
                {totalParticipants - completedCount}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                {notStartedCount} belum mulai
              </p>
            </div>

            <div className="bg-white border border-[#E5EDF5] rounded-2xl p-4 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                <AlertTriangle size={18} />
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Total Pelanggaran
              </p>
              <p className="text-xl font-bold mt-1">
                {totalViolations}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Seluruh peserta
              </p>
            </div>
          </div>
        </section>

        {/* PARTICIPANT LIST */}
        <section className="bg-white border border-[#E5EDF5] rounded-[20px] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                Daftar Peserta
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Informasi pengerjaan dan aktivitas peserta ujian.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-green-600">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Monitoring aktif
            </div>
          </div>

          {error && (
            <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>
          )}

          {/* SEARCH */}
          <div className="relative mb-4">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa atau NIS..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E5EDF5] bg-white text-sm outline-none focus:border-[#15395D]"
            />
          </div>

          {/* STATUS FILTER */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {[
              "Semua",
              "Mengerjakan",
              "Selesai",
              "Terkunci",
              "Belum Mulai",
            ].map((status) => (
              <button
                key={status}
                onClick={() => setActiveFilter(status)}
                className={`shrink-0 rounded-full border px-3 py-2 text-xs transition ${
                  activeFilter === status
                    ? "bg-[#15395D] border-[#15395D] text-white"
                    : "bg-white border-[#E5EDF5] text-slate-500 hover:border-[#15395D]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between mt-4 mb-3">
            <p className="text-xs text-slate-500">
              {filteredParticipants.length} peserta
            </p>

            {(searchQuery || activeFilter !== "Semua") && (
              <button
                onClick={handleReset}
                className="text-xs text-blue-600 hover:underline"
              >
                Reset filter
              </button>
            )}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-y border-[#EEF2F7] text-xs text-slate-400">
                  <th className="px-3 py-4 font-medium">Peserta</th>
                  <th className="px-3 py-4 font-medium">NIS</th>
                  <th className="px-3 py-4 font-medium">Mulai Ujian</th>
                  <th className="px-3 py-4 font-medium">Status</th>
                  <th className="px-3 py-4 font-medium">Pelanggaran</th>
                  <th className="px-3 py-4 font-medium">Aktivitas Terakhir</th>
                  <th className="px-3 py-4 font-medium text-center">Detail</th>
                </tr>
              </thead>

              <tbody>
                {filteredParticipants.map((participant) => (
                  <tr
                    key={participant.id}
                    className="border-b border-[#EEF2F7] last:border-0 hover:bg-[#FAFCFE]"
                  >
                    <td className="px-3 py-4">
                      <p className="text-sm font-semibold">
                        {participant.name}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Kelas {participant.className}
                      </p>
                    </td>

                    <td className="px-3 py-4 text-sm text-slate-500">
                      {participant.nis}
                    </td>

                    <td className="px-3 py-4 text-sm text-slate-500">
                      {participant.startedAt}
                    </td>

                    <td className="px-3 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium ${statusStyles[participant.status]}`}
                      >
                        {participant.status}
                      </span>
                      {participant.status === "Terkunci" && (
                        <button
                          onClick={() => unlock(participant)}
                          className="ml-2 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                        >
                          Buka Kunci
                        </button>
                      )}
                    </td>

                    <td className="px-3 py-4">
                      <span
                        className={`inline-flex items-center gap-1 text-sm font-semibold ${
                          participant.violations > 0
                            ? "text-orange-600"
                            : "text-green-600"
                        }`}
                      >
                        {participant.violations > 0 && (
                          <AlertTriangle size={14} />
                        )}
                        {participant.violations} kali
                      </span>
                    </td>

                    <td className="px-3 py-4 text-sm text-slate-500">
                      {participant.lastActivity}
                    </td>

                    <td className="px-3 py-4 text-center">
                      <button
                        onClick={() =>
                          setSelectedParticipant(participant)
                        }
                        aria-label="Lihat detail peserta"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#2677C7] hover:bg-blue-50"
                      >
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* MOBILE PARTICIPANT CARDS */}
          <div className="md:hidden space-y-3">
            {filteredParticipants.map((participant) => (
              <div
                key={participant.id}
                className="rounded-xl border border-[#E5EDF5] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {participant.name}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      NIS {participant.nis} • {participant.className}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${statusStyles[participant.status]}`}
                  >
                    {participant.status}
                  </span>
                </div>

                <div className="mt-2 text-right">
                  {participant.status === "Terkunci" && (
                    <button
                      onClick={() => unlock(participant)}
                      className="ml-2 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                    >
                      Buka Kunci
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      Mulai Ujian
                    </p>
                    <p className="text-xs font-medium mt-1">
                      {participant.startedAt}
                    </p>
                  </div>

                  <div>
                    <p className="text-[10px] text-slate-400">
                      Aktivitas Terakhir
                    </p>
                    <p className="text-xs font-medium mt-1">
                      {participant.lastActivity}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#EEF2F7] flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      Jumlah Pelanggaran
                    </p>
                    <p
                      className={`mt-1 text-sm font-bold ${
                        participant.violations > 0
                          ? "text-orange-600"
                          : "text-green-600"
                      }`}
                    >
                      {participant.violations} kali
                    </p>
                  </div>

                  <button
                    onClick={() =>
                      setSelectedParticipant(participant)
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium text-[#2677C7] hover:bg-blue-50"
                  >
                    <Eye size={15} />
                    Detail
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* EMPTY STATE */}
          {filteredParticipants.length === 0 && (
            <div className="py-12 text-center">
              <Users
                size={30}
                className="mx-auto text-slate-300"
              />
              <p className="mt-3 text-sm font-semibold">
                Peserta tidak ditemukan
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Coba gunakan kata kunci atau filter yang berbeda.
              </p>
              <button
                onClick={handleReset}
                className="mt-3 text-xs font-medium text-blue-600"
              >
                Reset pencarian
              </button>
            </div>
          )}
        </section>

        {/* EXAM LOCK INFORMATION */}
        <section className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
          <ShieldCheck
            size={19}
            className="mt-0.5 shrink-0 text-blue-600"
          />
          <div>
            <p className="text-sm font-semibold text-[#15395D]">
              Monitoring Exam Lock
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Jumlah pelanggaran ditampilkan berdasarkan aktivitas
              yang terdeteksi oleh sistem Exam Lock. Detail jenis
              pelanggaran dapat dilihat pada informasi masing-masing
              peserta.
            </p>
          </div>
        </section>

        {/* BACK BUTTON */}
        <button
          onClick={() => router.push(`/ujian/${id}`)}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#15395D]"
        >
          <ArrowLeft size={17} />
          Kembali ke Detail Ujian
        </button>
      </section>

      {/* PARTICIPANT DETAIL MODAL */}
      {selectedParticipant && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setSelectedParticipant(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#15395D]">
                  Detail Peserta
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Informasi aktivitas siswa selama ujian.
                </p>
              </div>

              <button
                onClick={() => setSelectedParticipant(null)}
                aria-label="Tutup detail"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <div className="mt-5 rounded-xl bg-[#F5F8FC] p-4">
              <p className="text-sm font-bold">
                {selectedParticipant.name}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                NIS {selectedParticipant.nis} • Kelas{" "}
                {selectedParticipant.className}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E5EDF5] p-3">
                <p className="text-xs text-slate-400">Status</p>
                <p className="mt-2 text-sm font-semibold">
                  {selectedParticipant.status}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EDF5] p-3">
                <p className="text-xs text-slate-400">
                  Jumlah Pelanggaran
                </p>
                <p className="mt-2 text-sm font-bold text-orange-600">
                  {selectedParticipant.violations} kali
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EDF5] p-3">
                <p className="text-xs text-slate-400">Mulai Ujian</p>
                <p className="mt-2 text-sm font-semibold">
                  {selectedParticipant.startedAt}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EDF5] p-3">
                <p className="text-xs text-slate-400">
                  Aktivitas Terakhir
                </p>
                <p className="mt-2 text-sm font-semibold">
                  {selectedParticipant.lastActivity}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              Soal terjawab: {selectedParticipant.answered} dari {data?.totalQuestions ?? 0}
            </p>

            <div className="mt-3 max-h-40 overflow-y-auto text-xs text-slate-500">
              {selectedParticipant.log.length === 0 && <p>Belum ada pelanggaran.</p>}
              {selectedParticipant.log.map((item, index) => (
                <p key={index} className="flex justify-between border-b border-[#EEF2F7] py-1.5">
                  <span>{VIOLATION_LABEL[item.type] ?? item.type}</span>
                  <span>{item.time}</span>
                </p>
              ))}
            </div>

            <button
              onClick={() => setSelectedParticipant(null)}
              className="mt-5 w-full rounded-xl bg-[#15395D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#102F4D]"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
}
