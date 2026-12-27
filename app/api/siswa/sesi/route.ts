import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { bacaSesiSiswa, SISWA_COOKIE } from "@/lib/siswa-server";

export async function GET(request: NextRequest) {
  const id = bacaSesiSiswa(request.cookies.get(SISWA_COOKIE)?.value);
  if (!id) return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401 });

  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT nama AS name, nis, kelas AS className, status, exam_id AS examId FROM exam_participants WHERE id = ?",
    [id]
  );

  return rows[0]
    ? NextResponse.json(rows[0])
    : NextResponse.json({ message: "Peserta tidak ditemukan." }, { status: 401 });
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Keluar" });
  response.cookies.delete(SISWA_COOKIE);
  return response;
}