import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";
import { pastikanToken } from "@/lib/exam-token";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");

    if (id && new URL(request.url).searchParams.has("soal")) {
        // wajib login, karena kunci jawaban ikut dikirim
        if (!(await getImportUser())) {
            return NextResponse.json({ message: "Tidak punya akses" }, { status: 401 });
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
        COALESCE(s.name, e.title) AS subject,
        COALESCE(c.name, '-')     AS className,
        CASE e.exam_type
          WHEN 'UTS'   THEN 'UTS'
          WHEN 'UAS'   THEN 'UAS'
          WHEN 'DAILY' THEN 'Ulangan Harian'
          ELSE 'Lainnya'
        END AS type,
        e.exam_type AS examType,
        e.status AS publishStatus,
        (e.created_by = ? OR ? = 'POKJA') AS bolehLihatToken,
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
      WHERE ${id ? "e.id = ?" : "(e.status <> 'DRAFT' OR ? = 'POKJA' OR e.created_by = ?)"}
      ORDER BY e.start_at
      `,
      id ? [user.id, user.role, id] : [user.id, user.role, user.role, user.id]
    );

    if (!id) return NextResponse.json(rows);

    if (rows.length === 0) {
      return NextResponse.json({ message: "Ujian tidak ditemukan" }, { status: 404 });
    }
    const ujian = rows[0];
    // Token hanya dikirim ke POKJA atau pembuat ujian.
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

    const { subjectId, classId,type, date, startTime, endTime, duration, description } =
      await request.json();

    if (!type || !Number.isInteger(duration) || duration < 1) {
      return NextResponse.json({ message: "Jenis atau durasi tidak valid" }, { status: 400 });
    }
    if ((date && !startTime) || (!date && (startTime || endTime))) {
      return NextResponse.json({ message: "Isi tanggal dan waktu mulai" }, { status: 400 });
    }

    const startAt = date ? `${date} ${startTime}:00` : null;
    const endAt = date && endTime ? `${date} ${endTime}:00` : null;

    if (startAt && endAt && endAt <= startAt) {
      return NextResponse.json({ message: "Waktu selesai harus setelah mulai" }, { status: 400 });
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE exams
       SET subject_id = COALESCE(?, subject_id),
           class_id = COALESCE(?, class_id),
           exam_type = ?, start_at = ?, end_at = ?,
           duration_minutes = ?, description = ?, updated_by = ?
       WHERE id = ? AND (? = 'POKJA' OR created_by = ?)`,
      [subjectId || null, classId || null, type, startAt, endAt, duration, description, user.id, id, user.role, user.id]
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

function getCurrentUser() {
    throw new Error("Function not implemented.");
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
      "SELECT id FROM exams WHERE id = ? AND (? = 'POKJA' OR created_by = ?) FOR UPDATE",
      [examId, user.role, user.id]
    );
    if (!exams.length) {
      await conn.rollback();
      return NextResponse.json({ message: "Tidak punya akses ke ujian ini" }, { status: 403 });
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
      `DELETE o FROM question_options o
       JOIN questions q ON q.id = o.question_id
       WHERE q.exam_id = ?`,
      [examId]
    );
    await conn.query("DELETE FROM questions WHERE exam_id = ?", [examId]);
    await conn.query("DELETE FROM question_passages WHERE exam_id = ?", [examId]);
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