import jwt from "jsonwebtoken";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { KELAS_SQL } from "./label-kelas";

export const SISWA_COOKIE = "siswa_token";

export interface UjianDariToken extends RowDataPacket {
  examId: string;
  tokenId: string;
  subject: string;
  className: string;
}

/** Ujian yang tokennya sah DAN sedang dalam jadwal (jam WIB). */
export async function cariUjian(token: unknown): Promise<UjianDariToken | null> {
  const kode = String(token ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(kode)) return null;

  const [rows] = await getPool().query<UjianDariToken[]>(
    `SELECT e.id AS examId, t.id AS tokenId,
            COALESCE(s.name, e.title) AS subject, ${KELAS_SQL} AS className
     FROM exam_tokens t
     JOIN exams e ON e.id = t.exam_id
     JOIN classes c ON c.id = e.class_id
     LEFT JOIN subjects s ON s.id = e.subject_id
     WHERE t.token = ? AND t.is_active = 1 AND e.status = 'PUBLISHED'
       AND (t.expires_at IS NULL OR t.expires_at > UTC_TIMESTAMP() + INTERVAL 7 HOUR)
       AND e.start_at <= UTC_TIMESTAMP() + INTERVAL 7 HOUR
       AND COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE)
           > UTC_TIMESTAMP() + INTERVAL 7 HOUR
     LIMIT 1`,
    [kode]
  );

  return rows[0] ?? null;
}

function rahasia() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET belum diatur di .env.local");
  return secret;
}

export function buatSesiSiswa(participantId: string) {
  return jwt.sign({ role: "SISWA" }, rahasia(), { subject: participantId, expiresIn: "8h" });
}

/** Mengembalikan id peserta dari cookie, atau null. */
export function bacaSesiSiswa(cookie: string | undefined): string | null {
  if (!cookie) return null;
  try {
    const data = jwt.verify(cookie, rahasia());
    return typeof data !== "string" && data.role === "SISWA" && data.sub ? data.sub : null;
  } catch {
    return null;
  }
}