import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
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

//   const { subjectId, classId, teacherId, type, duration } = await request.json();
//   const { subjects, classes, teachers } = await daftarIdentitas();
//   const subject = subjects.find((s) => s.id === subjectId);
//   const kelas = classes.find((c) => c.id === classId);
//   const owner = user.role === "GURU" ? user.id : teachers.find((t) => t.id === teacherId)?.id;

//   if (!subject || !kelas || !owner || !["UTS", "UAS", "DAILY"].includes(type) || !(duration >= 1)) {
//     return NextResponse.json({ message: "Lengkapi semua isian" }, { status: 400 });
//   }

  const id = randomUUID();
//   try {
//     await getPool().query(
//       `INSERT INTO exams (id, title, description, exam_type, duration_minutes, status, created_by, subject_id, class_id)
//        VALUES (?, ?, '', ?, ?, 'PUBLISHED', ?, ?, ?)`,
//       [id, `${subject.name} - ${type} - ${kelas.name}`, type, duration, owner, subjectId, classId]
//     );
//     return NextResponse.json({ id });
//   } catch (error) {
//     console.error("Tambah ujian:", error);
//     return NextResponse.json({ message: "Gagal membuat ujian" }, { status: 500 });
//   }
  try {
    await getPool().query(
      `INSERT INTO exams (id, title, description, exam_type, duration_minutes, status, created_by)
       VALUES (?, 'Ujian Baru', '', 'DAILY', 90, 'DRAFT', ?)`,
      [id, user.id]
    );
    return NextResponse.json({ id });
  } catch (error) {
    console.error("Tambah ujian:", error);
    return NextResponse.json({ message: "Gagal membuat ujian" }, { status: 500 });
  }
}