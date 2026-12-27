import { randomInt } from "crypto";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";

// Tanpa 0/O dan 1/I supaya tidak salah ketik.
const HURUF = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Membuat token untuk ujian jika belum ada, lalu mengembalikannya. */
export async function pastikanToken(examId: string): Promise<string> {
  const pool = getPool();

  for (let i = 0; i < 5; i++) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT token FROM exam_tokens WHERE exam_id = ?",
      [examId]
    );
    if (rows.length) return rows[0].token;

    const token = Array.from({ length: 10 }, () => HURUF[randomInt(HURUF.length)]).join("");
    // IGNORE: kalau token bentrok atau dibuat bersamaan, putaran berikutnya mengecek lagi.
    await pool.query("INSERT IGNORE INTO exam_tokens (exam_id, token) VALUES (?, ?)", [examId, token]);
  }

  throw new Error("Gagal membuat token ujian.");
}