import { readFile } from "fs/promises";
import path from "path";
import type { NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { ambilPeserta } from "@/lib/siswa-ujian";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const peserta = await ambilPeserta(request);
  if (peserta?.status !== "IN_PROGRESS") return new Response(null, { status: 401 });

  const { id } = await params;
  // Hanya gambar milik ujian yang sedang dikerjakan.
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT f.storage_path FROM question_files f
       JOIN questions q ON q.id = f.question_id
      WHERE f.id = ? AND q.exam_id = ?
     UNION ALL
     SELECT f.storage_path FROM passage_files f
       JOIN question_passages b ON b.id = f.passage_id
      WHERE f.id = ? AND b.exam_id = ?`,
    [id, peserta.examId, id, peserta.examId]
  );
  if (!rows[0]) return new Response(null, { status: 404 });

  const base = path.join(process.cwd(), "private_uploads", "question-images");
  const stored = String(rows[0].storage_path).replaceAll("\\", "/");
  const file = path.resolve(base, stored.split("question-images/").pop()!.replace(/^\/+/, ""));
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(base + path.sep)) return new Response(null, { status: 404 });

  try {
    return new Response(await readFile(file), {
      headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
