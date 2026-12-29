
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PilihanIdentitas } from "@/app/import/periksa-soal";
import { hitungLevel } from "@/lib/import/level";

import { getPool } from "@/lib/db";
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

import { isUuid } from "@/lib/import/util";
import type { Level } from "@/lib/import/types";
import { KELAS_SQL } from "@/lib/label-kelas";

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

    // 6b. Opsional: tambah soal ke ujian yang sudah ada.
    const rawExamId = form.get("examId");
    const targetExamId =
      typeof rawExamId === "string" && rawExamId.trim()
        ? rawExamId.trim()
        : undefined;

    let targetExam: {
      id: string;
      subject: string;
      className: string;
      type: string;
      existingQuestions: number;
    } | null = null;

    if (targetExamId) {
      if (!isUuid(targetExamId)) {
        return NextResponse.json(
          { error: "ID ujian tujuan tidak valid." },
          { status: 400 }
        );
      }

      const [examRows] = await getPool().execute<RowDataPacket[]>(
        `SELECT
           e.id,
           e.created_by,
           e.subject_id,
           e.class_id,
           e.exam_type,
           e.start_at,
           e.duration_minutes,
           e.description,
           COALESCE(s.name, e.title) AS subject,
           COALESCE(${KELAS_SQL}, '-') AS className,
           CASE e.exam_type
             WHEN 'UTS'   THEN 'UTS'
             WHEN 'UAS'   THEN 'UAS'
             WHEN 'DAILY' THEN 'Ulangan Harian'
             ELSE 'Lainnya'
           END AS type,
           (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS existingQuestions
         FROM exams e
         LEFT JOIN subjects s ON s.id = e.subject_id
         LEFT JOIN classes c ON c.id = e.class_id
         WHERE e.id = ?
         LIMIT 1`,
        [targetExamId]
      );

      const found = examRows[0];
      if (!found) {
        return NextResponse.json(
          { error: "Ujian tujuan tidak ditemukan." },
          { status: 404 }
        );
      }

      if (user.role !== "POKJA" && String(found.created_by) !== user.id) {
        return NextResponse.json(
          { error: "Tidak punya akses ke ujian tujuan ini." },
          { status: 403 }
        );
      }

      const infoComplete = Boolean(
        found.subject_id &&
          found.class_id &&
          found.exam_type &&
          found.start_at &&
          Number(found.duration_minutes) >= 1 &&
          typeof found.description === "string" &&
          found.description.trim()
      );
      if (!infoComplete) {
        return NextResponse.json(
          {
            error:
              "Lengkapi dan simpan Informasi Ujian terlebih dahulu sebelum mengimpor soal.",
          },
          { status: 400 }
        );
      }

      targetExam = {
        id: String(found.id),
        subject: String(found.subject ?? "-"),
        className: String(found.className ?? "-"),
        type: String(found.type ?? "-"),
        existingQuestions: Number(found.existingQuestions ?? 0),
      };
    }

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

    if (!dryRun && !targetExamId) {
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

    // 8. Ambil daftar guru, mapel, dan kelas.
    const guruMap = await daftarGuru();
    const identitas = await daftarIdentitas();

    // 9. Jalankan parser.
    const hasilParser = await panggilParser(file, {
      mode: user.mode,
      uploaderId: user.id,
      guruMap,
      lengkap: true,
      subjects: identitas.subjects,
      classes: identitas.classes,
    });

    // 10. Jika preview, jangan simpan ke database.
    if (dryRun) {

      return NextResponse.json({
        dryRun: true,
        mode: user.mode,
        ringkasan: hasilParser.ringkasan,
        files: hasilParser.files.map(keRingkasan),
        identitas,
        targetExam,
      });
    }

    // 11. Simpan hasil parser.
    const hasil = [];

    for (const [i, parsedFile] of hasilParser.files.entries()) {
      const level = hitungLevel(
        parsedFile.level,
        [...(parsedFile.errors ?? []), ...(parsedFile.warnings ?? [])],
        identitasValues[i],
        Boolean(targetExamId)
      );

      if (!hanya.includes(level)) {
        hasil.push({
          file: parsedFile.file,
          status: "DILEWATI" as const,
          alasan: `Level ${level} tidak termasuk pilihan penyimpanan.`,
        });
        continue;
      }

      hasil.push(
        await simpanSatu(
          parsedFile,
          user.id,
          user.role,
          guruMap,
          identitasValues[i],
          targetExamId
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
