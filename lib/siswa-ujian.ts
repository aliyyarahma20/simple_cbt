import type { NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { bacaSesiSiswa, SISWA_COOKIE } from "@/lib/siswa-server";

// Semua jam di database dalam WIB.
export const SEKARANG = "(UTC_TIMESTAMP() + INTERVAL 7 HOUR)";

export interface Peserta extends RowDataPacket {
  id: string;
  name: string;
  className: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "LOCKED";
  examId: string;
  examStatus: string;
  subject: string;
  type: string;
  teacher: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number;
  totalQuestions: number;
  answered: number;
  submittedAt: string | null;
  remainingSeconds: number | null;
}

// Batas waktu: mana yang lebih dulu, durasi habis atau jadwal ujian berakhir.
export const BATAS = `LEAST(
  p.started_at + INTERVAL e.duration_minutes MINUTE,
  COALESCE(e.end_at, p.started_at + INTERVAL e.duration_minutes MINUTE))`;

/** Peserta dari cookie. Ujian yang waktunya habis otomatis dikumpulkan. */
export async function ambilPeserta(request: NextRequest): Promise<Peserta | null> {
  const id = bacaSesiSiswa(request.cookies.get(SISWA_COOKIE)?.value);
  if (!id) return null;

  const pool = getPool();

  // Toleransi 10 detik untuk jawaban yang sedang dikirim saat waktu habis.
  await pool.query<ResultSetHeader>(
    `UPDATE exam_participants p JOIN exams e ON e.id = p.exam_id
     SET p.status = 'SUBMITTED', p.submitted_at = ${BATAS}
     WHERE p.id = ? AND p.status = 'IN_PROGRESS'
       AND ${BATAS} + INTERVAL 10 SECOND <= ${SEKARANG}`,
    [id]
  );

  const [rows] = await pool.query<Peserta[]>(
    `SELECT p.id, p.nama AS name, p.kelas AS className, p.status,
            e.id AS examId, e.status AS examStatus,
            COALESCE(s.name, e.title) AS subject, e.exam_type AS type,
            u.full_name AS teacher,
            DATE_FORMAT(e.start_at, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.start_at, '%H:%i') AS startTime,
            DATE_FORMAT(e.end_at, '%H:%i') AS endTime,
            e.duration_minutes AS durationMinutes,
            (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS totalQuestions,
            (SELECT COUNT(*) FROM answers a
              WHERE a.exam_participant_id = p.id AND a.answer_text IS NOT NULL) AS answered,
            DATE_FORMAT(p.submitted_at, '%Y-%m-%d %H:%i') AS submittedAt,
            GREATEST(0, TIMESTAMPDIFF(SECOND, ${SEKARANG}, ${BATAS})) AS remainingSeconds
     FROM exam_participants p
     JOIN exams e ON e.id = p.exam_id
     LEFT JOIN subjects s ON s.id = e.subject_id
     LEFT JOIN users u ON u.id = e.created_by
     WHERE p.id = ?`,
    [id]
  );

  return rows[0] ?? null;
}

/** Pelanggaran yang dihitung: hanya sejak kunci terakhir dibuka. */
export async function hitungPelanggaran(participantId: string) {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM violations v
     JOIN exam_participants p ON p.id = v.exam_participant_id
     WHERE p.id = ? AND (p.locked_at IS NULL OR v.occurred_at > p.locked_at)`,
    [participantId]
  );
  return Number(rows[0].total);
}
