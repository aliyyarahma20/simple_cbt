import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { cariUjian } from "@/lib/siswa-server";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const ujian = await cariUjian(body?.token);

    if (!ujian) {
      // Link sah tapi jadwalnya belum mulai (jam WIB).
      const [rows] = await getPool().query<RowDataPacket[]>(
        `SELECT COALESCE(s.name, e.title) AS subject, c.name AS className,
                DATE_FORMAT(e.start_at, '%d-%m-%Y %H:%i') AS mulai,
                TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP() + INTERVAL 7 HOUR, e.start_at) AS sisaDetik
         FROM exam_tokens t
         JOIN exams e ON e.id = t.exam_id
         JOIN classes c ON c.id = e.class_id
         LEFT JOIN subjects s ON s.id = e.subject_id
         WHERE t.token = ? AND t.is_active = 1 AND e.status = 'PUBLISHED'
           AND e.start_at > UTC_TIMESTAMP() + INTERVAL 7 HOUR
         LIMIT 1`,
        [String(body?.token ?? "").trim().toUpperCase()]
      );
      if (rows.length) {
        return NextResponse.json({ belumMulai: true, ...rows[0] });
      }

      return NextResponse.json(
        { message: "Link tidak valid, atau ujian belum dimulai / sudah berakhir." },
        { status: 404 }
      );
    }

    return NextResponse.json({ subject: ujian.subject, className: ujian.className });
  } catch (error) {
    console.error("Cek token:", error);
    return NextResponse.json({ message: "Gagal memeriksa token." }, { status: 500 });
  }
}