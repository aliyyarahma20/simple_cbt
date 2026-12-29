import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";
import {KELAS_SQL} from "@/lib/label-kelas";

export async function GET() {
  const user = await getImportUser();
  if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });

  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT b.id, b.exam_id AS examId, b.file_name AS fileName,
            COALESCE(s.name, 'Tanpa Mapel') AS subject,
            COALESCE(${KELAS_SQL}, '-') AS className,
            (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS total
     FROM import_batches b
     JOIN exams e ON e.id = b.exam_id
     LEFT JOIN subjects s ON s.id = e.subject_id
     LEFT JOIN classes c ON c.id = e.class_id
     WHERE ? = 'POKJA' OR e.created_by = ?
     ORDER BY subject, className, fileName`,
    [user.role, user.id]
  );

  return NextResponse.json(rows);
}