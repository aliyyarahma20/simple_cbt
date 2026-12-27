import { NextResponse } from "next/server";
import { cariUjian } from "@/lib/siswa-server";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const ujian = await cariUjian(body?.token);

    if (!ujian) {
      return NextResponse.json(
        { message: "Token tidak valid atau ujian belum/sudah tidak berlangsung." },
        { status: 404 }
      );
    }

    return NextResponse.json({ subject: ujian.subject, className: ujian.className });
  } catch (error) {
    console.error("Cek token:", error);
    return NextResponse.json({ message: "Gagal memeriksa token." }, { status: 500 });
  }
}