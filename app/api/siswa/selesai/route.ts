import { NextResponse, type NextRequest } from "next/server";
import { getPool } from "@/lib/db";
import { ambilPeserta, SEKARANG } from "@/lib/siswa-ujian";

export async function POST(request: NextRequest) {
  try {
    const peserta = await ambilPeserta(request);
    if (!peserta) return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401 });

    await getPool().query(
      `UPDATE exam_participants SET status = 'SUBMITTED', submitted_at = ${SEKARANG}
       WHERE id = ? AND status = 'IN_PROGRESS'`,
      [peserta.id]
    );

    return NextResponse.json({ message: "Jawaban dikumpulkan." });
  } catch (error) {
    console.error("Kumpulkan ujian:", error);
    return NextResponse.json({ message: "Gagal mengumpulkan ujian." }, { status: 500 });
  }
}
