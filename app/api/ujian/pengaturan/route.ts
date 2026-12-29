import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { pastikanToken } from "@/lib/exam-token";
import { getImportUser } from "@/lib/import/auth";
import { ambilPengaturan } from "@/lib/exam-lock";
import { randomUUID } from "crypto";

/** Hanya POKJA atau pembuat ujian. */
async function cekAkses(request: Request) {
  const user = await getImportUser();
  if (!user) return { error: NextResponse.json({ message: "Silakan login" }, { status: 401 }) };

  const id = new URL(request.url).searchParams.get("id") ?? "";
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT id FROM exams WHERE id = ? AND (? = 'POKJA' OR created_by = ?)",
    [id, user.role, user.id]
  );

  return rows.length
    ? { id }
    : { error: NextResponse.json({ message: "Tidak punya akses ke ujian ini" }, { status: 403 }) };
}

export async function GET(request: Request) {
  const akses = await cekAkses(request);
  if (akses.error) return akses.error;
  return NextResponse.json(await ambilPengaturan(akses.id));
}

export async function PUT(request: Request) {
  try {
    const akses = await cekAkses(request);
    if (akses.error) return akses.error;

    const b = await request.json();
    const limit = Number(b.violationLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
      return NextResponse.json({ message: "Batas pelanggaran harus 1-20" }, { status: 400 });
    }
    if (!["warning", "lock", "submit"].includes(b.violationAction)) {
      return NextResponse.json({ message: "Tindakan tidak valid" }, { status: 400 });
    }

    const nilai = [
      !!b.enabled, !!b.tabSwitch, !!b.fullscreen, !!b.windowBlur,
      !!b.copyPaste, !!b.rightClick, limit, b.violationAction,
    ];

    await getPool().query(
      `INSERT INTO exam_settings
         (id, exam_id, exam_lock_enabled, tab_switch, fullscreen, window_blur,
          copy_paste, right_click, violation_limit, violation_action)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         exam_lock_enabled = ?, tab_switch = ?, fullscreen = ?, window_blur = ?,
         copy_paste = ?, right_click = ?, violation_limit = ?, violation_action = ?`,
      [randomUUID(), akses.id, ...nilai, ...nilai]
    );

    // Pengaturan tersimpan = ujian siap: terbitkan dan buat link siswa.
    const [terbit] = await getPool().query<ResultSetHeader>(
      `UPDATE exams SET status = 'PUBLISHED'
       WHERE id = ? AND subject_id IS NOT NULL AND class_id IS NOT NULL AND start_at IS NOT NULL
         AND EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = exams.id)`,
      [akses.id]
    );
    if (!terbit.affectedRows) {
      return NextResponse.json({
        message: "Pengaturan tersimpan. Link siswa belum dibuat: lengkapi informasi ujian dan minimal 1 soal.",
      });
    }
    await pastikanToken(akses.id);

    return NextResponse.json({ message: "Pengaturan tersimpan. Link siswa ada di halaman Detail Ujian." });
  } catch (error) {
    console.error("Simpan pengaturan:", error);
    return NextResponse.json({ message: "Gagal menyimpan pengaturan" }, { status: 500 });
  }
}
