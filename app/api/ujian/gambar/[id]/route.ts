import { readFile } from "fs/promises";
import path from "path";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};


export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await getImportUser())) return new Response(null, { status: 401 });

  const { id } = await params;
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT storage_path FROM question_files WHERE id = ?",
    [id]
  );
  if (!rows[0]) return new Response(null, { status: 404 });

  const base = path.join(process.cwd(), "private_uploads", "question-images");

  // ambil bagian setelah "question-images/", apa pun awalannya
  const stored = String(rows[0].storage_path).replaceAll("\\", "/");
  const relative = stored.split("question-images/").pop()!.replace(/^\/+/, "");
  const file = path.resolve(base, relative);

  console.log({ stored, file });

  // cegah membaca file di luar folder gambar
  if (!file.startsWith(base + path.sep)) return new Response(null, { status: 404 });

  try {
    return new Response(await readFile(file), {
      headers: { "Content-Type": TYPES[path.extname(file).toLowerCase()], "Cache-Control": "private, max-age=86400" },
    });
  } catch (error) {
    console.error("Gambar tidak terbaca:", file, error);
    return new Response(null, { status: 404 });
  }
}