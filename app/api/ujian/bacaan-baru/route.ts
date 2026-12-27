import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const gagal = (message: string, status = 400) => NextResponse.json({ message }, { status });

export async function POST(request: Request) {
  const user = await getImportUser();
  if (!user) return gagal("Silakan login", 401);

  const examId = new URL(request.url).searchParams.get("id");
  const { text, start, end } = await request.json();
  if (!text?.trim() || !Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
    return gagal("Isi bacaan dan rentang nomor dengan benar");
  }

  const pool = getPool();
  const [exams] = await pool.query<RowDataPacket[]>(
    `SELECT id, subject_id, class_id, exam_type, start_at, duration_minutes, description
     FROM exams
     WHERE id = ? AND (? = 'POKJA' OR created_by = ?)`,
    [examId, user.role, user.id]
  );
  if (!exams.length) return gagal("Tidak punya akses", 403);

  const info = exams[0];
  const infoComplete = Boolean(
    info.subject_id &&
      info.class_id &&
      info.exam_type &&
      info.start_at &&
      Number(info.duration_minutes) >= 1 &&
      typeof info.description === "string" &&
      info.description.trim()
  );
  if (!infoComplete) {
    return gagal(
      "Lengkapi dan simpan Informasi Ujian terlebih dahulu sebelum menambah bacaan.",
      400
    );
  }

  const [overlap] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM question_passages
     WHERE exam_id = ? AND start_question_number <= ? AND end_question_number >= ?`,
    [examId, end, start]
  );
  if (overlap.length) return gagal("Rentang bertabrakan dengan bacaan lain");

  const passageId = randomUUID();
  await pool.query(
    `INSERT INTO question_passages
       (id, exam_id, passage_text, passage_number, start_question_number, end_question_number)
     SELECT ?, ?, ?, COALESCE(MAX(passage_number), 0) + 1, ?, ?
     FROM question_passages WHERE exam_id = ?`,
    [passageId, examId, text.trim(), start, end, examId]
  );
  await pool.query(
    "UPDATE questions SET passage_id = ? WHERE exam_id = ? AND question_number BETWEEN ? AND ?",
    [passageId, examId, start, end]
  );

  return NextResponse.json({ message: "Tersimpan" });
}