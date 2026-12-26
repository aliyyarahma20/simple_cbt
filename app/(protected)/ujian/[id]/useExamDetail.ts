import { useEffect, useState } from "react";

export type ExamDetail = {
  id: string;
  subject: string;
  className: string;
  type: string;
  date: string;
  time: string;
  duration: number;
  totalQuestions: number | string;
  totalParticipants: number | string;
  status: "Berlangsung" | "Menunggu" | "Terjadwal" | "Selesai";
  description: string;
  token: string | null;
  instructions: string[];
};

const instructions = [
  "Pastikan koneksi internet stabil selama ujian berlangsung.",
  "Kerjakan soal secara mandiri dan teliti.",
  "Periksa kembali jawaban sebelum mengakhiri ujian.",
];

export function useExamDetail(id: string) {
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      setExam(null);

      try {
        const res = await fetch(`/api/ujian?id=${encodeURIComponent(id)}`, {
        cache: "no-store",
        });
        if (res.status === 404) return;
        if (!res.ok) throw new Error();
        const row = await res.json();

        setExam({
          ...row,
          date: row.date
            ? new Intl.DateTimeFormat("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(row.date))
            : "-",
          time: row.startTime ? `${row.startTime} - ${row.endTime} WIB` : "-",
          description: row.description ?? "Belum ada deskripsi.",
            className: row.className ?? row.class?.name ?? "-",
            totalQuestions: row.totalQuestions ?? 0,
            totalParticipants: row.totalParticipants ?? "-",
          instructions,
        });
      } catch {
        setError("Gagal mengambil detail ujian");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [id]);

  return { exam, loading, error };
}