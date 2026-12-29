import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";
import { BATAS, SEKARANG } from "@/lib/siswa-ujian";
import { KELAS_SQL } from "@/lib/label-kelas";

/** POKJA, pembuat ujian, atau guru pengampu. */
async function cekAkses(request: Request) {
  const user = await getImportUser();
  if (!user) return { error: NextResponse.json({ message: "Silakan login" }, { status: 401 }) };

  const id = new URL(request.url).searchParams.get("id") ?? "";
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COALESCE(s.name, e.title) AS subject, ${KELAS_SQL} AS className, e.exam_type AS type,
            DATE_FORMAT(e.start_at, '%d-%m-%Y') AS date,
            CONCAT(DATE_FORMAT(e.start_at, '%H:%i'), ' - ', COALESCE(DATE_FORMAT(e.end_at, '%H:%i'), '?'), ' WIB') AS time,
            CASE WHEN e.status <> 'PUBLISHED' THEN 'Draf'
                 WHEN e.start_at > ${SEKARANG} THEN 'Belum Dimulai'
                 WHEN e.end_at <= ${SEKARANG} THEN 'Berakhir'
                 ELSE 'Berlangsung' END AS state
     FROM exams e
     LEFT JOIN subjects s ON s.id = e.subject_id
     LEFT JOIN classes c ON c.id = e.class_id
     WHERE e.id = ? AND (? = 'POKJA' OR e.created_by = ? OR e.teacher_id = ?)`,
    [id, user.role, user.id, user.id]
  );

  return rows[0]
    ? { id, exam: rows[0] }
    : { error: NextResponse.json({ message: "Tidak punya akses ke ujian ini" }, { status: 403 }) };
}

export async function GET(request: Request) {
  try {
    const akses = await cekAkses(request);
    if (akses.error) return akses.error;

    const pool = getPool();

    // Kumpulkan otomatis peserta yang waktunya sudah habis (mis. browser ditutup).
    await pool.query(
      `UPDATE exam_participants p JOIN exams e ON e.id = p.exam_id
       SET p.status = 'SUBMITTED', p.submitted_at = ${BATAS}
       WHERE p.exam_id = ? AND p.status = 'IN_PROGRESS'
         AND ${BATAS} + INTERVAL 10 SECOND <= ${SEKARANG}`,
      [akses.id]
    );

    const [participants] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.nama AS name, p.nis, p.kelas AS className, p.status,
              DATE_FORMAT(p.started_at, '%H:%i') AS startedAt,
              (SELECT COUNT(*) FROM answers a
                WHERE a.exam_participant_id = p.id AND a.answer_text IS NOT NULL) AS answered,
              DATE_FORMAT(GREATEST(
                p.updated_at,
                COALESCE((SELECT MAX(a.answered_at) FROM answers a WHERE a.exam_participant_id = p.id), p.updated_at),
                COALESCE((SELECT MAX(v.occurred_at) FROM violations v WHERE v.exam_participant_id = p.id), p.updated_at)
              ), '%H:%i') AS lastActivity
       FROM exam_participants p WHERE p.exam_id = ? ORDER BY p.nama`,
      [akses.id]
    );

    const [violations] = await pool.query<RowDataPacket[]>(
      `SELECT v.exam_participant_id AS participantId, v.violation_type AS type,
              DATE_FORMAT(v.occurred_at, '%H:%i:%s') AS time
       FROM violations v JOIN exam_participants p ON p.id = v.exam_participant_id
       WHERE p.exam_id = ? ORDER BY v.occurred_at`,
      [akses.id]
    );

    const [total] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM questions WHERE exam_id = ?",
      [akses.id]
    );

    return NextResponse.json({
      exam: akses.exam,
      totalQuestions: Number(total[0].total),
      participants: participants.map((p) => ({
        ...p,
        log: violations.filter((v) => v.participantId === p.id),
      })),
    });
  } catch (error) {
    console.error("Pemantauan:", error);
    return NextResponse.json({ message: "Gagal mengambil data pemantauan" }, { status: 500 });
  }
}

/** Buka kunci satu peserta. Hitungan pelanggarannya mulai dari 0 lagi, riwayatnya tetap ada. */
export async function POST(request: Request) {
  try {
    const akses = await cekAkses(request);
    if (akses.error) return akses.error;

    const { participantId } = await request.json();
    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE exam_participants p JOIN exams e ON e.id = p.exam_id
       SET p.status = 'IN_PROGRESS', p.locked_at = ${SEKARANG}
       WHERE p.id = ? AND p.exam_id = ? AND p.status = 'LOCKED' AND ${BATAS} > ${SEKARANG}`,
      [String(participantId ?? ""), akses.id]
    );

    return result.affectedRows
      ? NextResponse.json({ message: "Kunci dibuka. Minta siswa buka link lagi dan isi nama serta NIS yang sama." })
      : NextResponse.json({ message: "Tidak bisa dibuka: peserta tidak terkunci atau waktunya sudah habis." }, { status: 409 });
  } catch (error) {
    console.error("Buka kunci:", error);
    return NextResponse.json({ message: "Gagal membuka kunci" }, { status: 500 });
  }
}
