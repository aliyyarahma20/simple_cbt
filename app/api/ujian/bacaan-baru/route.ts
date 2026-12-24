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
    "SELECT id FROM exams WHERE id = ? AND (? = 'POKJA' OR created_by = ?)",
    [examId, user.role, user.id]
  );
  if (!exams.length) return gagal("Tidak punya akses", 403);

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