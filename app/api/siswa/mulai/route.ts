import { NextResponse, type NextRequest } from "next/server";
import { getPool } from "@/lib/db";
import { ambilPeserta, SEKARANG } from "@/lib/siswa-ujian";

export async function POST(request: NextRequest) {
  try {
    const peserta = await ambilPeserta(request);
    if (!peserta) return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401 });
    if (peserta.status === "IN_PROGRESS") return NextResponse.json({ message: "Lanjut" });
    if (peserta.status !== "NOT_STARTED" || peserta.examStatus !== "PUBLISHED" || !peserta.totalQuestions) {
      return NextResponse.json({ message: "Ujian tidak bisa dimulai. Hubungi pengawas." }, { status: 403 });
    }

    await getPool().query(
      `UPDATE exam_participants p JOIN exams e ON e.id = p.exam_id
       SET p.status = 'IN_PROGRESS', p.started_at = ${SEKARANG}
       WHERE p.id = ? AND p.status = 'NOT_STARTED' AND e.start_at <= ${SEKARANG}
         AND COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE) > ${SEKARANG}`,
      [peserta.id]
    );

    const sesudah = await ambilPeserta(request);
    return sesudah?.status === "IN_PROGRESS"
      ? NextResponse.json({ message: "Mulai" })
      : NextResponse.json({ message: "Ujian sedang tidak berlangsung." }, { status: 403 });
  } catch (error) {
    console.error("Mulai ujian:", error);
    return NextResponse.json({ message: "Gagal memulai ujian." }, { status: 500 });
  }
}
