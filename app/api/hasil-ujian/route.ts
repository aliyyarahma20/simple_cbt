import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";
import { KELAS_SQL } from "@/lib/label-kelas";

type QuestionRow = RowDataPacket & {
  id: string;
  examId: string;
  number: number;
  type: string;
  text: string;
  correctAnswer: string | null;
  points: number | string;
};

type AnswerRow = RowDataPacket & {
  id: string;
  participantId: string;
  questionId: string;
  answerText: string | null;
  answeredAt: string | null;
};

type OptionRow = RowDataPacket & {
  id: string;
  questionId: string;
  label: string;
  text: string;
};

type ViolationRow = RowDataPacket & {
  participantId: string;
  type: string;
  time: string;
};

type ParticipantRow = RowDataPacket & {
  id: string;
  examId: string;
  name: string;
  nis: string;
  className: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  lockedAt: string | null;
  durationSeconds: number | null;
};

function isObjectiveType(type: string) {
  const normalized = type.trim().toUpperCase();
  return normalized === "MULTIPLE_CHOICE" || normalized === "MULTIPLE_ANSWER";
}

function normalizeChoiceSet(value: string | null | undefined): string[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  ).sort();
}

function isAnswerCorrect(
  questionType: string,
  correctAnswer: string | null,
  studentAnswer: string | null
): boolean {
  if (!studentAnswer?.trim() || !correctAnswer?.trim()) return false;
  const type = questionType.trim().toUpperCase();

  if (type === "MULTIPLE_ANSWER") {
    const keySet = normalizeChoiceSet(correctAnswer);
    const ansSet = normalizeChoiceSet(studentAnswer);
    if (!keySet.length || keySet.length !== ansSet.length) return false;
    return keySet.every((token, idx) => token === ansSet[idx]);
  }

  return studentAnswer.trim().toUpperCase() === correctAnswer.trim().toUpperCase();
}

function roundScore(value: number): number {
  return Math.round(value * 10) / 10;
}

export async function GET(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }

    const id = new URL(request.url).searchParams.get("id")?.trim() || null;
    const pool = getPool();

    if (!id) {
      const [exams] = await pool.query<RowDataPacket[]>(
        `SELECT
           e.id,
           e.title,
           COALESCE(s.name, e.title) AS subject,
           COALESCE(${KELAS_SQL}, '-') AS className,
           t.full_name AS teacherName,
           CASE e.exam_type
             WHEN 'UTS'   THEN 'UTS'
             WHEN 'UAS'   THEN 'UAS'
             WHEN 'DAILY' THEN 'Ulangan Harian'
             ELSE 'Lainnya'
           END AS type,
           e.status AS publishStatus,
           e.duration_minutes AS duration,
           DATE_FORMAT(e.start_at, '%Y-%m-%d') AS date,
           DATE_FORMAT(e.start_at, '%H:%i') AS startTime,
           DATE_FORMAT(
             COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE),
             '%H:%i'
           ) AS endTime,
           CASE
             WHEN e.status <> 'PUBLISHED' THEN 'Draf'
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
         WHERE (? = 'POKJA' OR e.created_by = ? OR e.teacher_id = ?)
         ORDER BY COALESCE(e.start_at, e.created_at) DESC`,
        [user.role, user.id, user.id]
      );

      if (exams.length === 0) {
        return NextResponse.json({ role: user.role, exams: [] });
      }

      const examIds = exams.map((e) => String(e.id));
      const placeholders = examIds.map(() => "?").join(", ");

      const [questionRows] = await pool.query<QuestionRow[]>(
        `SELECT id, exam_id AS examId, question_number AS number,
                question_type AS type, question_text AS text,
                correct_answer AS correctAnswer, points
         FROM questions
         WHERE exam_id IN (${placeholders})`,
        examIds
      );

      const [participantRows] = await pool.query<ParticipantRow[]>(
        `SELECT id, exam_id AS examId, nama AS name, nis, kelas AS className, status
         FROM exam_participants
         WHERE exam_id IN (${placeholders})`,
        examIds
      );

      const [answerRows] = participantRows.length
        ? await pool.query<AnswerRow[]>(
            `SELECT a.id, a.exam_participant_id AS participantId,
                    a.question_id AS questionId, a.answer_text AS answerText
             FROM answers a
             JOIN exam_participants p ON p.id = a.exam_participant_id
             WHERE p.exam_id IN (${placeholders})`,
            examIds
          )
        : [[] as AnswerRow[]];

      const questionsByExam = new Map<string, QuestionRow[]>();
      for (const q of questionRows) {
        const list = questionsByExam.get(q.examId) ?? [];
        list.push(q);
        questionsByExam.set(q.examId, list);
      }

      const participantsByExam = new Map<string, ParticipantRow[]>();
      for (const p of participantRows) {
        const list = participantsByExam.get(p.examId) ?? [];
        list.push(p);
        participantsByExam.set(p.examId, list);
      }

      const answersByParticipant = new Map<string, Map<string, string | null>>();
      for (const a of answerRows) {
        let map = answersByParticipant.get(a.participantId);
        if (!map) {
          map = new Map();
          answersByParticipant.set(a.participantId, map);
        }
        map.set(a.questionId, a.answerText);
      }

      const result = exams.map((exam) => {
        const examId = String(exam.id);
        const qList = questionsByExam.get(examId) ?? [];
        const pList = participantsByExam.get(examId) ?? [];

        const objectiveQuestions = qList.filter((q) => isObjectiveType(q.type));
        const essayQuestions = qList.filter((q) => !isObjectiveType(q.type));
        const maxObjPoints = objectiveQuestions.reduce(
          (sum, q) => sum + Number(q.points ?? 0),
          0
        );

        const scores: number[] = [];
        if (maxObjPoints > 0) {
          for (const p of pList) {
            const ansMap = answersByParticipant.get(p.id);
            let earned = 0;
            for (const q of objectiveQuestions) {
              const studentAns = ansMap?.get(q.id) ?? null;
              if (isAnswerCorrect(q.type, q.correctAnswer, studentAns)) {
                earned += Number(q.points ?? 0);
              }
            }
            scores.push(roundScore((earned / maxObjPoints) * 100));
          }
        }

        const avgObjectiveScore = scores.length
          ? roundScore(scores.reduce((sum, s) => sum + s, 0) / scores.length)
          : null;

        return {
          ...exam,
          totalQuestions: qList.length,
          objectiveCount: objectiveQuestions.length,
          essayCount: essayQuestions.length,
          totalParticipants: pList.length,
          submittedCount: pList.filter((p) => p.status === "SUBMITTED").length,
          inProgressCount: pList.filter((p) => p.status === "IN_PROGRESS").length,
          lockedCount: pList.filter((p) => p.status === "LOCKED").length,
          avgObjectiveScore,
          highestObjectiveScore: scores.length ? Math.max(...scores) : null,
          lowestObjectiveScore: scores.length ? Math.min(...scores) : null,
        };
      });

      return NextResponse.json({ role: user.role, exams: result });
    }

    // Detail hasil untuk satu ujian
    const [examRows] = await pool.query<RowDataPacket[]>(
      `SELECT
         e.id,
         e.title,
         e.created_by AS createdBy,
         e.teacher_id AS teacherId,
         COALESCE(s.name, e.title) AS subject,
         COALESCE(${KELAS_SQL}, '-') AS className,
         t.full_name AS teacherName,
         CASE e.exam_type
           WHEN 'UTS'   THEN 'UTS'
           WHEN 'UAS'   THEN 'UAS'
           WHEN 'DAILY' THEN 'Ulangan Harian'
           ELSE 'Lainnya'
         END AS type,
         e.status AS publishStatus,
         e.duration_minutes AS duration,
         DATE_FORMAT(e.start_at, '%Y-%m-%d') AS date,
         DATE_FORMAT(e.start_at, '%H:%i') AS startTime,
         DATE_FORMAT(
           COALESCE(e.end_at, e.start_at + INTERVAL e.duration_minutes MINUTE),
           '%H:%i'
         ) AS endTime,
         CASE
           WHEN e.status <> 'PUBLISHED' THEN 'Draf'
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
       WHERE e.id = ?
       LIMIT 1`,
      [id]
    );

    const exam = examRows[0];
    if (!exam) {
      return NextResponse.json(
        { message: "Ujian tidak ditemukan" },
        { status: 404 }
      );
    }

    const canAccess =
      user.role === "POKJA" ||
      String(exam.createdBy) === user.id ||
      String(exam.teacherId ?? "") === user.id;

    if (!canAccess) {
      return NextResponse.json(
        { message: "Tidak punya akses ke hasil ujian ini" },
        { status: 403 }
      );
    }

    const [[questions], [options], [participants], [violations]] =
      await Promise.all([
        pool.query<QuestionRow[]>(
          `SELECT id, exam_id AS examId, question_number AS number,
                  question_type AS type, question_text AS text,
                  correct_answer AS correctAnswer, points
           FROM questions
           WHERE exam_id = ?
           ORDER BY question_number ASC`,
          [id]
        ),
        pool.query<OptionRow[]>(
          `SELECT o.id, o.question_id AS questionId,
                  o.option_label AS label, o.option_text AS text
           FROM question_options o
           JOIN questions q ON q.id = o.question_id
           WHERE q.exam_id = ?
           ORDER BY o.option_label ASC`,
          [id]
        ),
        pool.query<ParticipantRow[]>(
          `SELECT p.id, p.exam_id AS examId, p.nama AS name, p.nis,
                  p.kelas AS className, p.status,
                  DATE_FORMAT(p.started_at, '%d/%m/%Y %H:%i') AS startedAt,
                  DATE_FORMAT(p.submitted_at, '%d/%m/%Y %H:%i') AS submittedAt,
                  DATE_FORMAT(p.locked_at, '%d/%m/%Y %H:%i') AS lockedAt,
                  TIMESTAMPDIFF(SECOND, p.started_at, p.submitted_at) AS durationSeconds
           FROM exam_participants p
           WHERE p.exam_id = ?
           ORDER BY p.nama ASC`,
          [id]
        ),
        pool.query<ViolationRow[]>(
          `SELECT v.exam_participant_id AS participantId,
                  v.violation_type AS type,
                  DATE_FORMAT(v.occurred_at, '%d/%m/%Y %H:%i:%s') AS time
           FROM violations v
           JOIN exam_participants p ON p.id = v.exam_participant_id
           WHERE p.exam_id = ?
           ORDER BY v.occurred_at ASC`,
          [id]
        ),
      ]);

    const [answerRows] = participants.length
      ? await pool.query<AnswerRow[]>(
          `SELECT a.id, a.exam_participant_id AS participantId,
                  a.question_id AS questionId, a.answer_text AS answerText,
                  DATE_FORMAT(a.answered_at, '%d/%m/%Y %H:%i:%s') AS answeredAt
           FROM answers a
           JOIN exam_participants p ON p.id = a.exam_participant_id
           WHERE p.exam_id = ?`,
          [id]
        )
      : [[] as AnswerRow[]];

    const objectiveQuestions = questions.filter((q) => isObjectiveType(q.type));
    const essayQuestions = questions.filter((q) => !isObjectiveType(q.type));
    const maxObjectivePoints = objectiveQuestions.reduce(
      (sum, q) => sum + Number(q.points ?? 0),
      0
    );

    const optionsByQuestion = new Map<string, { label: string; text: string }[]>();
    for (const o of options) {
      const list = optionsByQuestion.get(o.questionId) ?? [];
      list.push({ label: o.label, text: o.text });
      optionsByQuestion.set(o.questionId, list);
    }

    const answersByParticipant = new Map<
      string,
      Map<string, { answerText: string | null; answeredAt: string | null }>
    >();
    for (const a of answerRows) {
      let map = answersByParticipant.get(a.participantId);
      if (!map) {
        map = new Map();
        answersByParticipant.set(a.participantId, map);
      }
      map.set(a.questionId, {
        answerText: a.answerText,
        answeredAt: a.answeredAt,
      });
    }

    const violationsByParticipant = new Map<string, { type: string; time: string }[]>();
    for (const v of violations) {
      const list = violationsByParticipant.get(v.participantId) ?? [];
      list.push({ type: v.type, time: v.time });
      violationsByParticipant.set(v.participantId, list);
    }

    const formattedParticipants = participants.map((p) => {
      const ansMap = answersByParticipant.get(p.id);
      const pViolations = violationsByParticipant.get(p.id) ?? [];

      let answeredCount = 0;
      let objectiveCorrect = 0;
      let objectiveWrong = 0;
      let objectiveUnanswered = 0;
      let essayAnswered = 0;
      let earnedObjectivePoints = 0;

      const answers = questions.map((q) => {
        const entry = ansMap?.get(q.id);
        const answerText = entry?.answerText?.trim() ? entry.answerText : null;
        const points = Number(q.points ?? 0);

        if (answerText) answeredCount += 1;

        if (isObjectiveType(q.type)) {
          if (!answerText) {
            objectiveUnanswered += 1;
            return {
              questionId: q.id,
              answerText: null,
              answeredAt: entry?.answeredAt ?? null,
              status: "unanswered" as const,
              earnedPoints: 0,
            };
          }

          const correct = isAnswerCorrect(q.type, q.correctAnswer, answerText);
          if (correct) {
            objectiveCorrect += 1;
            earnedObjectivePoints += points;
            return {
              questionId: q.id,
              answerText,
              answeredAt: entry?.answeredAt ?? null,
              status: "correct" as const,
              earnedPoints: points,
            };
          }

          objectiveWrong += 1;
          return {
            questionId: q.id,
            answerText,
            answeredAt: entry?.answeredAt ?? null,
            status: "wrong" as const,
            earnedPoints: 0,
          };
        }

        // Essay
        if (answerText) {
          essayAnswered += 1;
          return {
            questionId: q.id,
            answerText,
            answeredAt: entry?.answeredAt ?? null,
            status: "essay" as const,
            earnedPoints: null,
          };
        }

        return {
          questionId: q.id,
          answerText: null,
          answeredAt: entry?.answeredAt ?? null,
          status: "essay_empty" as const,
          earnedPoints: null,
        };
      });

      const objectiveScore =
        maxObjectivePoints > 0
          ? roundScore((earnedObjectivePoints / maxObjectivePoints) * 100)
          : null;

      return {
        id: p.id,
        name: p.name,
        nis: p.nis,
        className: p.className,
        status: p.status,
        startedAt: p.startedAt,
        submittedAt: p.submittedAt,
        lockedAt: p.lockedAt,
        durationSeconds:
          p.durationSeconds !== null && Number(p.durationSeconds) >= 0
            ? Number(p.durationSeconds)
            : null,
        answeredCount,
        objectiveCorrect,
        objectiveWrong,
        objectiveUnanswered,
        essayAnswered,
        earnedObjectivePoints: roundScore(earnedObjectivePoints),
        objectiveScore,
        violationsCount: pViolations.length,
        violations: pViolations,
        answers,
      };
    });

    // Urutkan nilai tertinggi dulu, lalu nama
    formattedParticipants.sort((a, b) => {
      const scoreDiff = (b.objectiveScore ?? -1) - (a.objectiveScore ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return a.name.localeCompare(b.name);
    });

    const validScores = formattedParticipants
      .map((p) => p.objectiveScore)
      .filter((s): s is number => s !== null);

    return NextResponse.json({
      exam: {
        id: String(exam.id),
        title: String(exam.title ?? ""),
        subject: String(exam.subject ?? "-"),
        className: String(exam.className ?? "-"),
        teacherName: exam.teacherName ? String(exam.teacherName) : null,
        type: String(exam.type ?? "-"),
        publishStatus: String(exam.publishStatus ?? ""),
        status: String(exam.status ?? ""),
        duration: Number(exam.duration ?? 0),
        date: exam.date ?? null,
        startTime: exam.startTime ?? null,
        endTime: exam.endTime ?? null,
      },
      summary: {
        totalQuestions: questions.length,
        objectiveCount: objectiveQuestions.length,
        essayCount: essayQuestions.length,
        maxObjectivePoints: roundScore(maxObjectivePoints),
        totalParticipants: formattedParticipants.length,
        submittedCount: formattedParticipants.filter(
          (p) => p.status === "SUBMITTED"
        ).length,
        inProgressCount: formattedParticipants.filter(
          (p) => p.status === "IN_PROGRESS"
        ).length,
        lockedCount: formattedParticipants.filter((p) => p.status === "LOCKED")
          .length,
        notStartedCount: formattedParticipants.filter(
          (p) => p.status === "NOT_STARTED"
        ).length,
        avgScore: validScores.length
          ? roundScore(
              validScores.reduce((sum, s) => sum + s, 0) / validScores.length
            )
          : null,
        highestScore: validScores.length ? Math.max(...validScores) : null,
        lowestScore: validScores.length ? Math.min(...validScores) : null,
      },
      questions: questions.map((q) => ({
        id: q.id,
        number: Number(q.number),
        type: q.type,
        text: q.text,
        correctAnswer: q.correctAnswer,
        points: Number(q.points ?? 0),
        options: optionsByQuestion.get(q.id) ?? [],
      })),
      participants: formattedParticipants,
    });
  } catch (error) {
    console.error("GET /api/hasil-ujian:", error);
    return NextResponse.json(
      { message: "Gagal mengambil data hasil ujian" },
      { status: 500 }
    );
  }
}
