import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { pengaturanSiswa } from "@/lib/exam-lock";
import { ambilPeserta, SEKARANG } from "@/lib/siswa-ujian";

const JENIS = {
  TAB_SWITCH: "tabSwitch",
  WINDOW_BLUR: "windowBlur",
  EXIT_FULLSCREEN: "fullscreen",
  COPY: "copyPaste",
  RIGHT_CLICK: "rightClick",
} as const;

export async function POST(request: NextRequest) {
  try {
    const peserta = await ambilPeserta(request);
    if (!peserta) return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401 });
    if (peserta.status !== "IN_PROGRESS") {
      return NextResponse.json({ message: "Ujian sudah ditutup." }, { status: 409 });
    }

    const body = await request.json().catch(() => ({}));
    const type = String(body?.type ?? "");
    const lock = await pengaturanSiswa(peserta.examId);
    if (!(type in JENIS) || !lock[JENIS[type as keyof typeof JENIS]]) {
      return NextResponse.json({ message: "Jenis pelanggaran tidak dipantau." }, { status: 400 });
    }

    const pool = getPool();
    await pool.query(
      `INSERT INTO violations (exam_participant_id, violation_type, occurred_at)
       VALUES (?, ?, ${SEKARANG})`,
      [peserta.id, type]
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM violations WHERE exam_participant_id = ?",
      [peserta.id]
    );
    const count = Number(rows[0].total);

    let status: string = peserta.status;
    if (count >= lock.violationLimit && lock.violationAction !== "warning") {
      const locked = lock.violationAction === "lock";
      status = locked ? "LOCKED" : "SUBMITTED";
      await pool.query(
        `UPDATE exam_participants SET status = ?, ${locked ? "locked_at" : "submitted_at"} = ${SEKARANG}
         WHERE id = ? AND status = 'IN_PROGRESS'`,
        [status, peserta.id]
      );
    }

    return NextResponse.json({ count, status });
  } catch (error) {
    console.error("Catat pelanggaran:", error);
    return NextResponse.json({ message: "Gagal mencatat pelanggaran." }, { status: 500 });
  }
}
