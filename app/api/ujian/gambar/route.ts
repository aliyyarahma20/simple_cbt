import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(request: Request) {
  const user = await getImportUser();
  if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });

  const examId = new URL(request.url).searchParams.get("id");
  const form = await request.formData();
  const file = form.get("file") as File | null;
  const questionId = String(form.get("questionId"));

  if (!file || !EXT[file.type] || file.size > 2 * 1024 * 1024) {
    return NextResponse.json({ message: "Gambar tidak valid" }, { status: 400 });
  }

  const [found] = await getPool().query<RowDataPacket[]>(
    `SELECT q.id FROM questions q JOIN exams e ON e.id = q.exam_id
     WHERE q.id = ? AND e.id = ? AND (? = 'POKJA' OR e.created_by = ?)`,
    [questionId, examId, user.role, user.id]
  );
  if (!found.length) return NextResponse.json({ message: "Tidak punya akses" }, { status: 403 });

  const fileId = randomUUID();
  const name = `${fileId}.${EXT[file.type]}`;
  const dir = path.join(process.cwd(), "private_uploads", "question-images", examId!);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));

  await getPool().query(
    `INSERT INTO question_files (id, question_id, file_type, file_name, storage_path)
     VALUES (?, ?, 'IMAGE', ?, ?)`,
    [fileId, questionId, name, `question-images/${examId}/${name}`]
  );

  return NextResponse.json({ message: "Tersimpan" });
}