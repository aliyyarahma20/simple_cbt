import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { buatSesiSiswa, cariUjian, SISWA_COOKIE } from "@/lib/siswa-server";

const gagal = (message: string, status: number) => NextResponse.json({ message }, { status });

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const nama = String(body?.name ?? "").trim().replace(/\s+/g, " ");
    const nis = String(body?.nis ?? "").trim();

    if (nama.length < 3 || nama.length > 150) return gagal("Nama lengkap 3-150 karakter.", 400);
    if (!/^\d{4,20}$/.test(nis)) return gagal("NIS harus berupa angka (4-20 digit).", 400);

    const ujian = await cariUjian(body?.token);
    if (!ujian) return gagal("Token tidak valid atau ujian tidak berlangsung.", 404);

    const pool = getPool();

    // Satu NIS hanya satu peserta per ujian (dijaga UNIQUE KEY uq_peserta).
    await pool.query(
      `INSERT IGNORE INTO exam_participants (exam_id, token_id, nama, nis, kelas)
       VALUES (?, ?, ?, ?, ?)`,
      [ujian.examId, ujian.tokenId, nama, nis, ujian.className]
    );

    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT id, nama, status FROM exam_participants WHERE exam_id = ? AND nis = ?",
      [ujian.examId, nis]
    );
    const peserta = rows[0];

    if (!peserta || peserta.nama.toLowerCase() !== nama.toLowerCase()) {
      return gagal("NIS sudah terdaftar dengan nama lain. Hubungi pengawas.", 409);
    }
    if (peserta.status === "SUBMITTED" || peserta.status === "LOCKED") {
      return gagal("Ujian untuk NIS ini sudah selesai atau dikunci.", 403);
    }

    const response = NextResponse.json({ name: peserta.nama, className: ujian.className });
    response.cookies.set({
      name: SISWA_COOKIE,
      value: buatSesiSiswa(peserta.id),
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    return response;
  } catch (error) {
    console.error("Masuk ujian:", error);
    return gagal("Gagal masuk ujian.", 500);
  }
}