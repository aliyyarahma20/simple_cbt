
import "server-only";

import { getPool } from "@/lib/db";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { randomUUID } from "crypto";
import path from "path";
import fs from "fs/promises";

import type {
  HasilSimpan,
  ParserFile,
  PratinjauFile,
  ItemPeriksa,
} from "./types";

import { isUuid, mimeDari } from "./util";
import type { PilihanIdentitas } from "@/app/import/periksa-soal";

const STORAGE_DIR = path.join(
  process.cwd(),
  "private_uploads",
  "question-images"
);

type Baris = Record<string, any>;

/**
 * Daftar kolom yang diizinkan untuk setiap tabel.
 * Mencegah nama kolom dari objek parser digunakan langsung dalam SQL.
 */
const KOLOM_DB = {
  exams: [
    "id",
    "title",
    "description",
    "exam_type",
    "start_at",
    "end_at",
    "duration_minutes",
    "status",
    "created_by",
    "created_at",
    "updated_at",
    "subject_id",
    "class_id",
    "teacher_id",
  ],

  import_batches: [
    "id",
    "exam_id",
    "uploaded_by",
    "file_name",
    "file_type",
    "storage_path",
    "status",
    "total_questions",
    "success_count",
    "failed_count",
    "error_message",
    "created_at",
    "updated_at",
  ],

  question_passages: [
    "id",
    "exam_id",
    "passage_text",
    "passage_number",
    "start_question_number",
    "end_question_number",
    "created_at",
  ],

  questions: [
    "id",
    "exam_id",
    "import_batch_id",
    "question_number",
    "question_type",
    "question_text",
    "correct_answer",
    "points",
    "passage_id",
    "created_at",
    "updated_at",
  ],

  question_options: [
    "id",
    "question_id",
    "option_label",
    "option_text",
    "created_at",
    "updated_at",
  ],

  question_files: [
    "id",
    "question_id",
    "file_type",
    "file_name",
    "storage_path",
    "created_at",
    "updated_at",
  ],

  passage_files: [
    "id",
    "passage_id",
    "file_type",
    "file_name",
    "storage_path",
    "created_at",
    "updated_at",
  ],
} as const;

type NamaTabel = keyof typeof KOLOM_DB;

/**
 * Menyimpan sekumpulan baris ke tabel MySQL.
 */
async function insertRows(
  connection: PoolConnection,
  table: NamaTabel,
  rows: Baris[]
): Promise<void> {
  const allowedColumns = KOLOM_DB[table] as readonly string[];

  for (const row of rows) {
    const columns = allowedColumns.filter(
      (column) => row[column] !== undefined
    );

    if (columns.length === 0) continue;

    const columnNames = columns
      .map((column) => `\`${column}\``)
      .join(", ");

    const placeholders = columns
      .map(() => "?")
      .join(", ");

    const values = columns.map((column) => row[column]);

    await connection.execute(
      `INSERT INTO \`${table}\` (${columnNames}) VALUES (${placeholders})`,
      values
    );
  }
}

/**
 * Menyimpan gambar ke private_uploads.
 * Nama file dibuat unik agar tidak saling menimpa.
 */
async function simpanGambarLokal(
  examId: string,
  fileName: string,
  base64: string
): Promise<{
  storagePath: string;
  absolutePath: string;
}> {
  const baseName = path.basename(fileName);

  if (!baseName || baseName === "." || baseName === "..") {
    throw new Error("Nama file gambar tidak valid.");
  }

  const folder = path.join(STORAGE_DIR, examId);

  await fs.mkdir(folder, {
    recursive: true,
  });

  const namaUnik = `${randomUUID()}-${baseName}`;

  const absolutePath = path.join(folder, namaUnik);

  await fs.writeFile(
    absolutePath,
    Buffer.from(base64, "base64")
  );

  return {
    storagePath: `question-images/${examId}/${namaUnik}`,
    absolutePath,
  };
}

/**
 * Menghapus file gambar yang sudah terlanjur disimpan
 * ketika transaksi database gagal.
 */
async function hapusGambarLokal(
  paths: string[]
): Promise<void> {
  for (const filePath of paths) {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.error(
        "Gagal membersihkan gambar sementara:",
        filePath,
        error
      );
    }
  }
}

export function keRingkasan(f: ParserFile): PratinjauFile {
  const exam = f.rows?.exams?.[0];
  return {
    file: f.file,
    level: f.level,
    jumlah_soal: f.jumlah_soal,
    mapel: f.meta?.mapel?.nilai ?? null,
    kelas: f.meta?.kelas?.nilai ?? null,
    jenis: f.meta?.jenis?.nilai ?? null,
    guru: f.meta?.guru?.nilai ?? null,
    start_at: exam?.start_at ?? null,
    end_at: exam?.end_at ?? null,
    duration_minutes: exam?.duration_minutes ?? null,
    catatan: [...(f.errors ?? []), ...(f.warnings ?? [])],
    ringkasan: f.ringkasan,
    butir: keButir(f),
  };
}

function tambahCatatan(
  exam: Record<string, any>,
  catatan: string
): void {
  exam.description = [
    exam.description,
    catatan,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Menyimpan satu hasil import ke MySQL.
 */
export async function simpanSatu(
  f: ParserFile,
  uploaderId: string,
  role: "POKJA" | "GURU",
  guruMap: Record<string, string>,
  identitas?: PilihanIdentitas,
  targetExamId?: string
): Promise<HasilSimpan> {
  if (!f.rows || f.jumlah_soal === 0) {
    return {
      file: f.file,
      status: "DILEWATI",
      alasan: "Tidak ada soal yang dapat disimpan.",
    };
  }

  const rows = structuredClone(f.rows);
  const exam = rows.exams?.[0];
  const isAppendMode = Boolean(targetExamId);
  const examId = targetExamId ?? exam?.id;

  if (
    (!isAppendMode && !exam) ||
    !examId ||
    !rows.import_batches?.[0] ||
    !Array.isArray(rows.questions) ||
    !Array.isArray(rows.question_options) ||
    !Array.isArray(rows.question_files)
  ) {
    return {
      file: f.file,
      status: "DITOLAK",
      alasan: "Struktur data hasil parser tidak lengkap.",
    };
  }

  const passages = rows.question_passages ?? [];
  const passageFiles = rows.passage_files ?? [];

  if (!isAppendMode) {
    // Identitas kosong tidak menggagalkan import, diisi default.
    const jenis =
      identitas?.exam_type || (role === "GURU" ? "DAILY" : "OTHER");

    if (!["UTS", "UAS", "DAILY", "OTHER"].includes(jenis)) {
      return {
        file: f.file,
        status: "DITOLAK",
        alasan: "Jenis ujian tidak valid.",
      };
    }

    const keMysqlDateTime = (val?: string | null) => {
      if (!val) return null;
      const s = val.trim().replace("T", " ");
      return s.length === 16 ? `${s}:00` : s;
    };

    exam.subject_id = identitas?.subject_id || null;
    exam.class_id = identitas?.class_id || null;
    exam.teacher_id = identitas?.teacher_id || null;
    exam.exam_type = jenis;
    exam.start_at = keMysqlDateTime(identitas?.start_at || exam.start_at);
    exam.end_at = keMysqlDateTime(identitas?.end_at || exam.end_at);
    exam.duration_minutes =
      Number(identitas?.duration_minutes) || exam.duration_minutes || 90;
      }

  // Validasi bacaan.
  const errorBacaan = (f.errors ?? []).filter(
    (e) => e.startsWith("Bacaan")
  );

  if (errorBacaan.length > 0) {
    return {
      file: f.file,
      status: "DITOLAK",
      alasan: `Bacaan bermasalah: ${errorBacaan[0]}`,
    };
  }

  // Validasi relasi bacaan.
  const passageIds = new Set(
    passages.map((p: Baris) => p.id)
  );

  const soalYatim = rows.questions.some(
    (q: Baris) =>
      q.passage_id &&
      !passageIds.has(q.passage_id)
  );

  const berkasYatim = passageFiles.some(
    (b: Baris) =>
      !passageIds.has(b.passage_id)
  );

  if (soalYatim || berkasYatim) {
    return {
      file: f.file,
      status: "DITOLAK",
      alasan: "Relasi bacaan ke soal tidak konsisten.",
    };
  }

  // Validasi jenis ujian dan pembuat untuk ujian baru.
  if (!isAppendMode) {
    if (role === "GURU" && exam.exam_type !== "DAILY") {
      return {
        file: f.file,
        status: "DITOLAK",
        alasan: "Guru hanya dapat mengimpor ujian DAILY/kuis.",
      };
    }

    exam.created_by =role === "POKJA" ? identitas?.teacher_id || uploaderId : uploaderId;
  }

  // Identitas uploader berasal dari session terverifikasi.
  rows.import_batches[0].exam_id = examId;
  rows.import_batches[0].uploaded_by = uploaderId;
  rows.import_batches[0].storage_path = null;

  const pool = getPool();

  const uploadedPaths: string[] = [];

  let connection: PoolConnection | null = null;
  let transactionStarted = false;

  try {
    connection = await pool.getConnection();

    // Validasi akses ujian tujuan sebelum menulis file gambar ke disk.
    if (isAppendMode) {
      const [examRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id, created_by
         FROM exams
         WHERE id = ?
         LIMIT 1`,
        [examId]
      );

      if (!examRows.length) {
        return {
          file: f.file,
          status: "DITOLAK",
          alasan: "Ujian tujuan tidak ditemukan.",
        };
      }

      if (role !== "POKJA" && String(examRows[0].created_by) !== uploaderId) {
        return {
          file: f.file,
          status: "DITOLAK",
          alasan: "Tidak punya akses ke ujian tujuan ini.",
        };
      }
    }

    // Simpan gambar lokal terlebih dahulu.
    const semuaGambar = [
      ...rows.question_files,
      ...passageFiles,
    ];

    for (const berkas of semuaGambar) {
      const fileName = String(
        berkas.file_name ?? ""
      );

      const baseName = path.basename(fileName);

      if (
        !baseName ||
        baseName === "." ||
        baseName === ".."
      ) {
        throw new Error(
          "Nama file gambar tidak valid."
        );
      }

      const base64 = f.images?.[fileName];

      if (!base64) {
        throw new Error(
          `Gambar ${baseName} tidak ditemukan pada hasil parser.`
        );
      }

      const hasil = await simpanGambarLokal(
        examId,
        fileName,
        base64
      );

      uploadedPaths.push(hasil.absolutePath);

      berkas.storage_path = hasil.storagePath;
    }

    // Mulai transaksi MySQL.
    await connection.beginTransaction();
    transactionStarted = true;

    if (isAppendMode) {
      const [lockedExams] = await connection.execute<RowDataPacket[]>(
        `SELECT id, created_by
         FROM exams
         WHERE id = ?
         FOR UPDATE`,
        [examId]
      );

      if (!lockedExams.length) {
        throw new Error("Ujian tujuan tidak ditemukan.");
      }

      if (role !== "POKJA" && String(lockedExams[0].created_by) !== uploaderId) {
        throw new Error("Tidak punya akses ke ujian tujuan ini.");
      }

      const [qMaxRows] = await connection.execute<RowDataPacket[]>(
        `SELECT COALESCE(MAX(question_number), 0) AS maxNo
         FROM questions
         WHERE exam_id = ?`,
        [examId]
      );
      const questionOffset = Number(qMaxRows[0]?.maxNo ?? 0);

      const [pMaxRows] = await connection.execute<RowDataPacket[]>(
        `SELECT COALESCE(MAX(passage_number), 0) AS maxNo
         FROM question_passages
         WHERE exam_id = ?`,
        [examId]
      );
      const passageOffset = Number(pMaxRows[0]?.maxNo ?? 0);

      for (const p of passages) {
        p.exam_id = examId;
        if (p.passage_number !== undefined && p.passage_number !== null) {
          p.passage_number = Number(p.passage_number) + passageOffset;
        }
        if (
          p.start_question_number !== undefined &&
          p.start_question_number !== null
        ) {
          p.start_question_number =
            Number(p.start_question_number) + questionOffset;
        }
        if (
          p.end_question_number !== undefined &&
          p.end_question_number !== null
        ) {
          p.end_question_number =
            Number(p.end_question_number) + questionOffset;
        }
      }

      for (const q of rows.questions) {
        q.exam_id = examId;
        if (q.question_number !== undefined && q.question_number !== null) {
          q.question_number = Number(q.question_number) + questionOffset;
        }
      }
    } else {
      // 1. Data ujian baru.
      await insertRows(
        connection,
        "exams",
        rows.exams
      );
    }

    // 2. Data batch import.
    await insertRows(
      connection,
      "import_batches",
      rows.import_batches
    );

    // 3. Data bacaan.
    if (passages.length > 0) {
      await insertRows(
        connection,
        "question_passages",
        passages
      );
    }

    // 4. Data soal.
    await insertRows(
      connection,
      "questions",
      rows.questions
    );

    // 5. Opsi jawaban.
    if (rows.question_options.length > 0) {
      await insertRows(
        connection,
        "question_options",
        rows.question_options
      );
    }

    // 6. Gambar soal.
    if (rows.question_files.length > 0) {
      await insertRows(
        connection,
        "question_files",
        rows.question_files
      );
    }

    // 7. Gambar bacaan.
    if (passageFiles.length > 0) {
      await insertRows(
        connection,
        "passage_files",
        passageFiles
      );
    }

    await connection.commit();
    transactionStarted = false;

    return {
      file: f.file,
      status: "TERSIMPAN",
      exam_id: examId,
      jumlah_soal: rows.questions.length,
    };
  } catch (error) {
    if (connection && transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(
          "Gagal melakukan rollback:",
          rollbackError
        );
      }
    }

    await hapusGambarLokal(uploadedPaths);

    console.error(
      "Gagal menyimpan hasil import:",
      error
    );

    return {
      file: f.file,
      status: "DITOLAK",
      alasan:
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan.",
    };
  } finally {
    connection?.release();
  }
}

const MAKS_GAMBAR_B64 = 400_000;

// Menyusun butir pemeriksaan dari hasil parser.
export function keButir(
  f: ParserFile
): ItemPeriksa[] {
  const soal = [
    ...((f.soal ?? []) as Baris[]),
  ].sort(
    (a, b) =>
      Number(a.no ?? 0) -
      Number(b.no ?? 0)
  );

  const bacaan = (f.bacaan ?? []) as Baris[];

  if (soal.length === 0) return [];

  const pesan = [
    ...(f.errors ?? []),
    ...(f.warnings ?? []),
  ];

  const gambar = (nama: unknown): string[] =>
    (Array.isArray(nama) ? nama : [])
      .map((n) => {
        const fileName = String(n ?? "");

        const b64 = f.images?.[fileName];

        if (
          !b64 ||
          b64.length > MAKS_GAMBAR_B64
        ) {
          return null;
        }

        const base =
          fileName.split(/[\\/]/).pop() ??
          fileName;

        return `data:${mimeDari(base)};base64,${b64}`;
      })
      .filter((x): x is string => !!x);

  const labelBacaan = (b: Baris) =>
    `Bacaan ${
      b.rentang_mentah ||
      `${b.mulai}-${b.akhir}`
    }`;

  const hasil: ItemPeriksa[] = [];

  const sudahTampil = new Set<string>();

  soal.forEach((s, i) => {
    const no = Number(s.no ?? i + 1);

    const b = s.bacaan_id
      ? bacaan.find(
          (x) => x.id === s.bacaan_id
        )
      : undefined;

    // Bacaan ditampilkan sekali sebelum soal pertama.
    if (b && !sudahTampil.has(b.id)) {
      sudahTampil.add(b.id);

      const label = labelBacaan(b);

      hasil.push({
        id: `b-${b.id}`,
        tipe: "bacaan",
        teks: String(b.teks ?? ""),
        gambar: gambar(b.gambar),
        rumus: b.rumus?.length
          ? b.rumus
          : undefined,
        no_mulai: Number(b.mulai ?? no),
        jumlah_soal: soal.filter(
          (x) => x.bacaan_id === b.id
        ).length,
        peringatan: pesan.filter(
          (m) =>
            m.includes(`${label}:`) ||
            m.includes(`${label} dan `) ||
            m.includes(` dan ${label}:`)
        ),
      });
    }

    const jenisMentah = String(
      s.jenis ?? "PG"
    ).toUpperCase();

    const jenis:
      | "PG"
      | "PGK"
      | "ESAI"
      | "LAIN" =
      jenisMentah === "PG" ||
      jenisMentah === "PGK" ||
      jenisMentah === "ESAI"
        ? jenisMentah
        : "LAIN";

    const kunciHuruf = String(
      s.kunci ?? ""
    )
      .split(",")
      .map((k) => k.trim().toUpperCase())
      .filter(Boolean);

    const opsi = Object.entries(
      (s.opsi ?? {}) as Record<
        string,
        unknown
      >
    )
      .map(([label, teks]) => ({
        label,
        teks: String(teks ?? ""),
        benar:
          jenis !== "ESAI" &&
          kunciHuruf.includes(
            label.toUpperCase()
          ),
      }))
      .sort(
        (x, y) =>
          x.label.localeCompare(y.label)
      );

    const polaNo = new RegExp(
      `^(?:Soal|No)\\s+${no}(?!\\d)`,
      "i"
    );

    hasil.push({
      id: `s-${no}-${i}`,
      tipe: "soal",
      no,
      jenis,
      teks: String(s.soal ?? ""),
      gambar: gambar(s.gambar),
      rumus: s.rumus?.length
        ? s.rumus
        : undefined,
      opsi: opsi.length
        ? opsi
        : undefined,
      kunci: s.kunci ?? undefined,
      bacaan_no: b
        ? Number(b.mulai)
        : undefined,
      peringatan: pesan.filter(
        (m) => polaNo.test(m)
      ),
    });
  });

  return hasil;
}
