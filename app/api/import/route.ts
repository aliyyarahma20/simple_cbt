
import { NextResponse } from "next/server";
import type { PilihanIdentitas } from "@/app/import/periksa-soal";

import {
  getImportUser,
  daftarGuru,
  daftarIdentitas
} from "@/lib/import/auth";

import { panggilParser } from "@/lib/import/parser";

import {
  keRingkasan,
  simpanSatu,
} from "@/lib/import/save";

import type { Level } from "@/lib/import/types";

export async function POST(request: Request) {
  try {
    // 1. Verifikasi session.
    const user = await getImportUser();

    if (!user) {
      return NextResponse.json(
        {
          error: "Session tidak valid. Silakan login kembali.",
        },
        { status: 401 }
      );
    }

    // 2. Verifikasi hak akses.
    if (!user.canImport) {
      return NextResponse.json(
        {
          error: "Role ini tidak memiliki akses impor.",
        },
        { status: 403 }
      );
    }

    // 3. Ambil data form.
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File wajib diunggah." },
        { status: 400 }
      );
    }

    // 4. Validasi ekstensi dan MIME.
    const ekstensiValid = /\.(docx|xlsx|zip)$/i.test(
      file.name
    );

    const mimeValid = new Set([
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/zip",
      "application/x-zip-compressed",
      "application/octet-stream",
    ]);

    if (!ekstensiValid || !mimeValid.has(file.type)) {
      return NextResponse.json(
        {
          error: "Format yang didukung hanya DOCX, XLSX, dan ZIP.",
        },
        { status: 400 }
      );
    }

    // 5. Validasi ukuran file.
    const maxMb = Number(process.env.MAX_FILE_MB ?? 20);

    if (
      !Number.isFinite(maxMb) ||
      maxMb <= 0 ||
      file.size > maxMb * 1024 * 1024
    ) {
      return NextResponse.json(
        {
          error: `Ukuran file maksimal ${maxMb} MB.`,
        },
        { status: 413 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "File yang diunggah kosong." },
        { status: 400 }
      );
    }

    // 6. Mode preview atau penyimpanan.
    const dryRun = form.get("dryRun") !== "false";

    // 7. Validasi pilihan level.
    const pilihanLevel = form.get("hanya");

    if (
      pilihanLevel !== null &&
      pilihanLevel !== "GREEN" &&
      pilihanLevel !== "GREEN_YELLOW"
    ) {
      return NextResponse.json(
        { error: "Pilihan level impor tidak valid." },
        { status: 400 }
      );
    }

    const hanya: Level[] =
      pilihanLevel === "GREEN_YELLOW"
        ? ["GREEN", "YELLOW"]
        : ["GREEN"];
    
    let identitasValues: Record<number, PilihanIdentitas> = {};

    if (!dryRun) {
      const rawIdentitas = form.get("identitas");

      if (typeof rawIdentitas !== "string") {
        return NextResponse.json(
          { error: "Data identitas ujian tidak ditemukan." },
          { status: 400 }
        );
      }

      try {
        identitasValues = JSON.parse(rawIdentitas);
      } catch {
        return NextResponse.json(
          { error: "Format data identitas tidak valid." },
          { status: 400 }
        );
      }

      if (
        !identitasValues ||
        typeof identitasValues !== "object" ||
        Array.isArray(identitasValues)
      ) {
        return NextResponse.json(
          { error: "Data identitas tidak valid." },
          { status: 400 }
        );
      }
    }

    // 8. Ambil daftar guru dari MySQL.
    const guruMap = await daftarGuru();

    // 9. Jalankan parser.
    const hasilParser = await panggilParser(file, {
      mode: user.mode,
      uploaderId: user.id,
      guruMap,
      lengkap: true,
    });

    // 10. Jika preview, jangan simpan ke database.
    if (dryRun) {
      const identitas = await daftarIdentitas();

      return NextResponse.json({
        dryRun: true,
        mode: user.mode,
        ringkasan: hasilParser.ringkasan,
        files: hasilParser.files.map(keRingkasan),
        identitas,
      });
    }

    // 11. Simpan hasil parser.
    const hasil = [];

    for (const parsedFile of hasilParser.files) {
      if (!hanya.includes(parsedFile.level)) {
        hasil.push({
          file: parsedFile.file,
          status: "DILEWATI" as const,
          alasan: `Level ${parsedFile.level} tidak termasuk pilihan penyimpanan.`,
        });

        continue;
      }

      hasil.push(
        await simpanSatu(
          parsedFile,
          user.id,
          user.role,
          guruMap,
          identitasValues[hasilParser.files.indexOf(parsedFile)]
        )
      );
    }

    return NextResponse.json({
      dryRun: false,
      hasil,
    });
  } catch (error) {
    console.error("Import error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memproses impor.",
      },
      { status: 500 }
    );
  }
}
