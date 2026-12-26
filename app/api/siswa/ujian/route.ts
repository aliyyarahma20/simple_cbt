import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { pengaturanSiswa } from "@/lib/exam-lock";
import { ambilPeserta } from "@/lib/siswa-ujian";

export async function GET(request: NextRequest) {
  try {
    const peserta = await ambilPeserta(request);
    if (!peserta) {
      return NextResponse.json({ message: "Sesi tidak ditemukan. Masuk lagi dengan token." }, { status: 401 });
    }

    const lock = await pengaturanSiswa(peserta.examId);
    const [hitung] = await getPool().query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM violations WHERE exam_participant_id = ?",
      [peserta.id]
    );
    const violations = Number(hitung[0].total);

    // Soal hanya dikirim selama ujian berjalan.
    if (peserta.status !== "IN_PROGRESS") {
      return NextResponse.json({ exam: peserta, lock, violations, questions: [], answers: {} });
    }

    const pool = getPool();
    const [questions, options, files, passages, passageFiles, answers] = (
      await Promise.all([
        // correct_answer SENGAJA tidak diambil.
        pool.query<RowDataPacket[]>(
          `SELECT id, question_number AS number, question_type AS type,
                  question_text AS text, passage_id AS passageId
           FROM questions WHERE exam_id = ? ORDER BY question_number`,
          [peserta.examId]
        ),
        pool.query<RowDataPacket[]>(
          `SELECT o.question_id, o.option_label AS label, o.option_text AS text
           FROM question_options o JOIN questions q ON q.id = o.question_id
           WHERE q.exam_id = ? ORDER BY o.option_label`,
          [peserta.examId]
        ),
        pool.query<RowDataPacket[]>(
          `SELECT f.id, f.question_id FROM question_files f
           JOIN questions q ON q.id = f.question_id WHERE q.exam_id = ?`,
          [peserta.examId]
        ),
        pool.query<RowDataPacket[]>(
          `SELECT id, passage_text AS text, start_question_number AS mulai,
                  end_question_number AS akhir
           FROM question_passages WHERE exam_id = ?`,
          [peserta.examId]
        ),
        pool.query<RowDataPacket[]>(
          `SELECT f.id, f.passage_id FROM passage_files f
           JOIN question_passages b ON b.id = f.passage_id WHERE b.exam_id = ?`,
          [peserta.examId]
        ),
        pool.query<RowDataPacket[]>(
          "SELECT question_id, answer_text FROM answers WHERE exam_participant_id = ? AND answer_text IS NOT NULL",
          [peserta.id]
        ),
      ])
    ).map(([rows]) => rows);

    return NextResponse.json({
      exam: peserta,
      lock,
      violations,
      questions: questions.map((q) => {
        const bacaan =
          passages.find((b) => b.id === q.passageId) ??
          passages.find((b) => q.number >= b.mulai && q.number <= b.akhir);

        return {
          id: q.id,
          number: q.number,
          type: q.type,
          text: q.text,
          options: options
            .filter((o) => o.question_id === q.id)
            .map((o) => ({ label: o.label, text: o.text })),
          images: files.filter((f) => f.question_id === q.id).map((f) => f.id),
          passage: bacaan
            ? {
                text: bacaan.text,
                images: passageFiles.filter((f) => f.passage_id === bacaan.id).map((f) => f.id),
              }
            : null,
        };
      }),
      answers: Object.fromEntries(answers.map((a) => [a.question_id, a.answer_text])),
    });
  } catch (error) {
    console.error("GET /api/siswa/ujian:", error);
    return NextResponse.json({ message: "Gagal mengambil ujian." }, { status: 500 });
  }
}
