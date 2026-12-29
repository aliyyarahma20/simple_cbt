import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";
import { pastikanToken } from "@/lib/exam-token";
import { KELAS_SQL } from "@/lib/label-kelas";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");

    if (id && new URL(request.url).searchParams.has("soal")) {
        // wajib login, karena kunci jawaban ikut dikirim
        const user = await getImportUser();
        if (!user) {
            return NextResponse.json({ message: "Tidak punya akses" }, { status: 401 });
        }

        const [allowed] = await getPool().query<RowDataPacket[]>(
            `SELECT id FROM exams
             WHERE id = ? AND (? = 'POKJA' OR created_by = ? OR teacher_id = ?)
             LIMIT 1`,
            [id, user.role, user.id, user.id]
        );
        if (!allowed.length) {
            return NextResponse.json({ message: "Tidak punya akses ke ujian ini" }, { status: 403 });
        }

        const [questions] = await getPool().query<RowDataPacket[]>(
            `SELECT id, question_text AS text, question_type AS type,
                    correct_answer AS correctAnswer, points, passage_id AS passageId, question_number AS number
            FROM questions
            WHERE exam_id = ?
            ORDER BY question_number`,
            [id]
        );

        const [options] = await getPool().query<RowDataPacket[]>(
        `SELECT o.* FROM question_options o
         JOIN questions q ON q.id = o.question_id
         WHERE q.exam_id = ?`,
        [id]
        );

        const [files] = await getPool().query<RowDataPacket[]>(
        `SELECT f.id, f.question_id, f.file_name
        FROM question_files f
        JOIN questions q ON q.id = f.question_id
        WHERE q.exam_id = ?`,
        [id]
        );

        const [passages] = await getPool().query<RowDataPacket[]>(
        `SELECT id, passage_text, start_question_number, end_question_number
        FROM question_passages
        WHERE exam_id = ?`,
        [id]
        );

      return NextResponse.json(
        questions.map((q) => ({
          ...q,
            files: files.filter((f) => f.question_id === q.id),
            passage:
                passages.find((p) => p.id === q.passageId) ??
                passages.find(
                    (p) => q.number >= p.start_question_number && q.number <= p.end_question_number
                ) ??
                null,
          options: options
            .filter((o) => o.question_id === q.id)
            .sort((a, b) =>
              String(a.option_label ?? a.label ?? "").localeCompare(
                String(b.option_label ?? b.label ?? "")
              )
            )
            .map((o) => ({
            id: o.id,
            text: o.option_text,
            isCorrect: String(q.correctAnswer ?? "")
                .split(",")
                .map((s) => s.trim().toUpperCase())
                .includes(o.option_label.toUpperCase()),
            })),
        }))
      );
    }

    const user = await getImportUser();
        if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    const [rows] = await getPool().query<RowDataPacket[]>(
      `
      SELECT
        e.id,
        e.subject_id AS subjectId,
        e.class_id AS classId,
        e.teacher_id AS teacherId,
        t.full_name AS teacherName,
        COALESCE(s.name, e.title) AS subject,
        COALESCE(${KELAS_SQL}, '-') AS className,
        CASE e.exam_type
          WHEN 'UTS'   THEN 'UTS'
          WHEN 'UAS'   THEN 'UAS'
          WHEN 'DAILY' THEN 'Ulangan Harian'
          ELSE 'Lainnya'
        END AS type,
        e.exam_type AS examType,
        e.status AS publishStatus,
        (e.created_by = ? OR e.teacher_id = ? OR ? = 'POKJA') AS bolehLihatToken,
        e.description,
        e.duration_minutes AS duration,
        (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS totalQuestions,
        DATE_FORMAT(e.start_at, '%Y-%m-%d') AS date,
        DATE_FORMAT(e.start_at, '%H:%i')    AS startTime,
        DATE_FORMAT(e.end_at, '%H:%i')      AS endAtTime,
        DATE_FORMAT(
          COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE),
          '%H:%i'
        ) AS endTime,
        CASE
          WHEN e.start_at IS NULL
            OR e.start_at > UTC_TIMESTAMP() + INTERVAL 7 HOUR
            THEN 'Terjadwal'
          WHEN COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE)
            > UTC_TIMESTAMP() + INTERVAL 7 HOUR
            THEN 'Berlangsung'
          ELSE 'Selesai'
        END AS status
      FROM exams e
      LEFT JOIN subjects s ON s.id = e.subject_id
      LEFT JOIN classes  c ON c.id = e.class_id
      LEFT JOIN users    t ON t.id = e.teacher_id
      WHERE ${
        id
          ? "e.id = ? AND (? = 'POKJA' OR e.created_by = ? OR e.teacher_id = ?)"
          : "(? = 'POKJA' OR e.created_by = ? OR e.teacher_id = ?)"
      }
      ORDER BY e.start_at
      `,
      id
        ? [user.id, user.id, user.role, id, user.role, user.id, user.id]
        : [user.id, user.id, user.role, user.role, user.id, user.id]
    );

    if (!id) return NextResponse.json(rows);

    if (rows.length === 0) {
      return NextResponse.json({ message: "Ujian tidak ditemukan" }, { status: 404 });
    }
    const ujian = rows[0];
    // Link hanya untuk POKJA, pembuat ujian, atau guru pengampunya.
    const token =
      ujian.publishStatus === "PUBLISHED" && Number(ujian.bolehLihatToken)
        ? await pastikanToken(String(ujian.id))
        : null;
    return NextResponse.json({ ...ujian, token });
  } catch (error) {
    console.error("GET /api/ujian:", error);
    return NextResponse.json({ message: "Gagal mengambil data ujian" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json(
        { message: "Silakan login sebagai guru atau pokja" },
        { status: 401 }
      );
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
    }

    const body = await request.json();
    const {
      subjectId,
      classId,
      teacherId,
      type,
      date,
      startTime,
      duration,
      description,
    } = body;

    const hasTeacherId = Object.prototype.hasOwnProperty.call(body, "teacherId");
    const nextSubjectId =
      typeof subjectId === "string" && subjectId.trim() ? subjectId.trim() : null;
    const nextClassId =
      typeof classId === "string" && classId.trim() ? classId.trim() : null;
    const nextTeacherId =
      typeof teacherId === "string" && teacherId.trim() ? teacherId.trim() : null;
    const nextType = typeof type === "string" ? type.trim() : "";
    const nextDate = typeof date === "string" ? date.trim() : "";
    const nextStartTime = typeof startTime === "string" ? startTime.trim() : "";
    const nextDescription =
      typeof description === "string" ? description.trim() : "";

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

    const startAt = `${nextDate} ${nextStartTime}:00`;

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
    const nextTitle = `${subjectRows[0].name} - ${typeLabel} - ${classRows[0].name}`;

    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE exams
       SET title = ?,
           subject_id = ?,
           class_id = ?,
           teacher_id = IF(?, ?, teacher_id),
           exam_type = ?, start_at = ?, end_at = DATE_ADD(?, INTERVAL ? MINUTE),
           duration_minutes = ?, description = ?, updated_by = ?
       WHERE id = ? AND (? = 'POKJA' OR created_by = ?)`,
      [
        nextTitle,
        nextSubjectId,
        nextClassId,
        hasTeacherId ? 1 : 0,
        nextTeacherId,
        nextType,
        startAt,
        startAt,
        duration,
        duration,
        nextDescription,
        user.id,
        id,
        user.role,
        user.id,
      ]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Ujian tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Tersimpan" });
  } catch (error) {
    console.error("PUT /api/ujian:", error);
    return NextResponse.json({ message: "Gagal menyimpan ujian" }, { status: 500 });
  }
}

async function changeQuestion(request: Request, remove: boolean) {
  const user = await getImportUser();
  if (!user) return NextResponse.json({ message: "Silakan login" }, { status: 401 });

  const examId = new URL(request.url).searchParams.get("id");
  const q = await request.json();
  const options: { text: string; isCorrect: boolean }[] = q.options ?? [];

  if (!remove) {
    if (!q.text?.trim() || !q.type || !(Number(q.points) >= 0)) {
      return NextResponse.json({ message: "Data soal belum lengkap" }, { status: 400 });
    }
    if (options.length && (!options.some((o) => o.isCorrect) || options.some((o) => !o.text.trim()))) {
      return NextResponse.json({ message: "Isi semua pilihan dan tandai jawaban benar" }, { status: 400 });
    }
  }

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    const [exams] = await conn.query<RowDataPacket[]>(
      `SELECT id, subject_id, class_id, exam_type, start_at, duration_minutes, description
       FROM exams
       WHERE id = ? AND (? = 'POKJA' OR created_by = ?)
       FOR UPDATE`,
      [examId, user.role, user.id]
    );
    if (!exams.length) {
      await conn.rollback();
      return NextResponse.json({ message: "Tidak punya akses ke ujian ini" }, { status: 403 });
    }

    if (!remove) {
      const info = exams[0];
      const infoComplete = Boolean(
        info.subject_id &&
          info.class_id &&
          info.exam_type &&
          info.start_at &&
          Number(info.duration_minutes) >= 1 &&
          typeof info.description === "string" &&
          info.description.trim()
      );
      if (!infoComplete) {
        await conn.rollback();
        return NextResponse.json(
          {
            message:
              "Lengkapi dan simpan Informasi Ujian terlebih dahulu sebelum mengelola soal.",
          },
          { status: 400 }
        );
      }
    }

    if (remove) {
      await conn.query("DELETE FROM questions WHERE id = ? AND exam_id = ?", [q.id, examId]);
    } else {
      const labels = options.map((_, i) => String.fromCharCode(65 + i));
      const answer = options.length
        ? labels.filter((_, i) => options[i].isCorrect).join(",")
        : q.correctAnswer;

      const [found] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM questions WHERE id = ? AND exam_id = ?",
        [q.id, examId]
      );

      if (found.length) {
        await conn.query(
        `UPDATE questions SET question_type = ?, question_text = ?, points = ?,
        correct_answer = ?, updated_at = NOW() WHERE id = ?`,
        [q.type, q.text, q.points, answer ?? null, q.id]
        );
      } else {
        await conn.query(
          `INSERT INTO questions
             (id, exam_id, question_number, question_type, question_text, correct_answer, points)
           SELECT ?, ?, COALESCE(MAX(question_number), 0) + 1, ?, ?, ?, ?
           FROM questions WHERE exam_id = ?`,
          [q.id, examId, q.type, q.text, answer, q.points, examId]
        );
      }

      await conn.query("DELETE FROM question_options WHERE question_id = ?", [q.id]);
      for (const [i, o] of options.entries()) {
        await conn.query(
          `INSERT INTO question_options (id, question_id, option_label, option_text)
           VALUES (UUID(), ?, ?, ?)`,
          [q.id, labels[i], o.text]
        );
      }
    }

    await conn.commit();
    return NextResponse.json({ message: "Tersimpan" });
  } catch (error) {
    await conn.rollback();
    console.error("Ubah soal:", error);
    return NextResponse.json({ message: "Gagal mengubah soal" }, { status: 500 });
  } finally {
    conn.release();
  }
}

export async function PATCH(request: Request) {
  const user = await getImportUser();
  if (!user) {
    return NextResponse.json({ message: "Silakan login" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
  }

  const [result] = await getPool().query<ResultSetHeader>(
    `UPDATE exams SET status = 'PUBLISHED'
     WHERE id = ? AND (? = 'POKJA' OR created_by = ?)
       AND subject_id IS NOT NULL AND class_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = exams.id)`,
    [id, user.role, user.id]
  );

  if (result.affectedRows) await pastikanToken(id);

  return result.affectedRows
    ? NextResponse.json({ message: "Ujian diterbitkan" })
    : NextResponse.json(
        { message: "Simpan mapel, kelas, dan minimal 1 soal dulu" },
        { status: 400 }
      );
}

export const POST = (request: Request) => changeQuestion(request, false);

export async function DELETE(request: Request) {
  const url = new URL(request.url);

  // Jika tidak ada ?hapusUjian=1, tetap jalankan hapus soal seperti biasa
  if (!url.searchParams.has("hapusUjian")) {
    return changeQuestion(request, true);
  }

  const user = await getImportUser();
  if (!user) {
    return NextResponse.json({ message: "Silakan login" }, { status: 401 });
  }

  const examId = url.searchParams.get("id");
  if (!examId) {
    return NextResponse.json({ message: "ID ujian wajib diisi" }, { status: 400 });
  }

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    const [exams] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM exams WHERE id = ? AND (? = 'POKJA' OR created_by = ?) FOR UPDATE",
      [examId, user.role, user.id]
    );
    if (!exams.length) {
      await conn.rollback();
      return NextResponse.json(
        { message: "Ujian tidak ditemukan atau tidak punya akses" },
        { status: 403 }
      );
    }

    // Hapus data turunan dulu supaya aman kalau foreign key belum ON DELETE CASCADE
    await conn.query(
      `DELETE f FROM question_files f
       JOIN questions q ON q.id = f.question_id
       WHERE q.exam_id = ?`,
      [examId]
    );
    await conn.query(
      `DELETE pf FROM passage_files pf
       JOIN question_passages p ON p.id = pf.passage_id
       WHERE p.exam_id = ?`,
      [examId]
    );
    await conn.query(
      `DELETE o FROM question_options o
       JOIN questions q ON q.id = o.question_id
       WHERE q.exam_id = ?`,
      [examId]
    );
    await conn.query("DELETE FROM questions WHERE exam_id = ?", [examId]);
    await conn.query("DELETE FROM question_passages WHERE exam_id = ?", [examId]);
    await conn.query("DELETE FROM import_batches WHERE exam_id = ?", [examId]);
    await conn.query("DELETE FROM exams WHERE id = ?", [examId]);

    await conn.commit();
    return NextResponse.json({ message: "Ujian berhasil dihapus" });
  } catch (error) {
    await conn.rollback();
    console.error("DELETE /api/ujian:", error);
    return NextResponse.json({ message: "Gagal menghapus ujian" }, { status: 500 });
  } finally {
    conn.release();
  }
}