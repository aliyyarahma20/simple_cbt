import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { ambilPeserta, SEKARANG } from "@/lib/siswa-ujian";

export async function PUT(request: NextRequest) {
  try {
    const peserta = await ambilPeserta(request);
    if (!peserta) return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401 });
    if (peserta.status !== "IN_PROGRESS") {
      return NextResponse.json({ message: "Ujian sudah ditutup." }, { status: 409 });
    }

    const body = await request.json().catch(() => ({}));
    const questionId = String(body?.questionId ?? "");
    const answer = String(body?.answer ?? "").slice(0, 10000) || null;

    const [soal] = await getPool().query<RowDataPacket[]>(
      "SELECT id FROM questions WHERE id = ? AND exam_id = ?",
      [questionId, peserta.examId]
    );
    if (!soal.length) return NextResponse.json({ message: "Soal tidak ditemukan." }, { status: 404 });

    await getPool().query(
      `INSERT INTO answers (exam_participant_id, question_id, answer_text, answered_at)
       VALUES (?, ?, ?, ${SEKARANG})
       ON DUPLICATE KEY UPDATE answer_text = ?, answered_at = ${SEKARANG}`,
      [peserta.id, questionId, answer, answer]
    );

    return NextResponse.json({ message: "Tersimpan" });
  } catch (error) {
    console.error("Simpan jawaban:", error);
    return NextResponse.json({ message: "Gagal menyimpan jawaban." }, { status: 500 });
  }
}
