import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser, daftarIdentitas } from "@/lib/import/auth";

export async function GET() {
  const user = await getImportUser();
  if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });
  return NextResponse.json({ ...(await daftarIdentitas()), role: user.role });
}

export async function POST(request: Request) {
  const user = await getImportUser();
  if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ message: "Data ujian tidak valid" }, { status: 400 });
    }

    const nextSubjectId =
      typeof body.subjectId === "string" && body.subjectId.trim()
        ? body.subjectId.trim()
        : null;
    const nextClassId =
      typeof body.classId === "string" && body.classId.trim()
        ? body.classId.trim()
        : null;
    const nextTeacherId =
      typeof body.teacherId === "string" && body.teacherId.trim()
        ? body.teacherId.trim()
        : null;
    const nextType = typeof body.type === "string" ? body.type.trim() : "";
    const nextDate = typeof body.date === "string" ? body.date.trim() : "";
    const nextStartTime =
      typeof body.startTime === "string" ? body.startTime.trim() : "";
    const duration = Number(body.duration);
    const nextDescription =
      typeof body.description === "string" ? body.description.trim() : "";

    const missingFields: string[] = [];
    if (!nextSubjectId) missingFields.push("mata pelajaran");
    if (!nextClassId) missingFields.push("kelas");
    if (!nextType) missingFields.push("jenis ujian");
    if (!nextDate) missingFields.push("tanggal ujian");
    if (!nextStartTime) missingFields.push("waktu mulai");
    if (!Number.isInteger(duration) || duration < 1) {
      missingFields.push("durasi pengerjaan");
    }
    if (!nextDescription) missingFields.push("deskripsi ujian");

    if (missingFields.length > 0) {
      return NextResponse.json(
        { message: `Wajib diisi: ${missingFields.join(", ")}` },
        { status: 400 }
      );
    }

    const pool = getPool();
    const [subjectRows] = await pool.query<RowDataPacket[]>(
      "SELECT id, name FROM subjects WHERE id = ? LIMIT 1",
      [nextSubjectId]
    );
    if (!subjectRows.length) {
      return NextResponse.json(
        { message: "Mata pelajaran tidak ditemukan" },
        { status: 400 }
      );
    }
    const [classRows] = await pool.query<RowDataPacket[]>(
      "SELECT id, name FROM classes WHERE id = ? LIMIT 1",
      [nextClassId]
    );
    if (!classRows.length) {
      return NextResponse.json(
        { message: "Kelas tidak ditemukan" },
        { status: 400 }
      );
    }
    if (nextTeacherId) {
      const [teacherRows] = await pool.query<RowDataPacket[]>(
        "SELECT id FROM users WHERE id = ? AND role = 'GURU' LIMIT 1",
        [nextTeacherId]
      );
      if (!teacherRows.length) {
        return NextResponse.json(
          { message: "Guru pengampu tidak ditemukan" },
          { status: 400 }
        );
      }
    }

    const typeLabel =
      nextType === "UTS"
        ? "UTS"
        : nextType === "UAS"
          ? "UAS"
          : nextType === "DAILY"
            ? "Ulangan Harian"
            : nextType === "OTHER"
              ? "Lainnya"
              : nextType;
    const title = `${subjectRows[0].name} - ${typeLabel} - ${classRows[0].name}`;
    const startAt = `${nextDate} ${nextStartTime}:00`;
    const id = randomUUID();

    await pool.query(
      `INSERT INTO exams
         (id, title, subject_id, class_id, teacher_id, exam_type, start_at, end_at,
          duration_minutes, description, status, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, DATE_ADD(?, INTERVAL ? MINUTE), ?, ?, 'DRAFT', ?, ?)`,
      [
        id,
        title,
        nextSubjectId,
        nextClassId,
        nextTeacherId,
        nextType,
        startAt,
        startAt,
        duration,
        duration,
        nextDescription,
        user.id,
        user.id,
      ]
    );

    return NextResponse.json(
      { id, message: "Ujian baru tersimpan sebagai draf" },
      { status: 201 }
    );
  } catch (error) {
    console.error("Tambah ujian:", error);
    return NextResponse.json({ message: "Gagal membuat ujian" }, { status: 500 });
  }
}