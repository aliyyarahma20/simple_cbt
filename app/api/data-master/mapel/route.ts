import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const VALID_CATEGORIES = ["UMUM", "KEJURUAN"] as const;

type MysqlError = { code?: string };

function normalizeInput(body: Record<string, unknown>) {
  const name = String(body.name ?? "").trim();
  const rawCode = String(body.code ?? "").trim().toUpperCase();
  const code = rawCode ? rawCode : null; // string kosong jadi NULL biar tidak bentrok UNIQUE
  const category = String(body.category ?? "UMUM").trim().toUpperCase();

  if (!name) return { error: "Nama mata pelajaran wajib diisi" };
  if (name.length > 150) return { error: "Nama maksimal 150 karakter" };
  if (code && code.length > 30) return { error: "Kode maksimal 30 karakter" };
  if (!VALID_CATEGORIES.includes(category as (typeof VALID_CATEGORIES)[number])) {
    return { error: "Kategori harus UMUM atau KEJURUAN" };
  }

  return { name, code, category };
}

export async function GET() {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }

    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id, name, code, category, created_at AS createdAt
       FROM subjects
       ORDER BY name ASC`
    );

    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/mapel:", error);
    return NextResponse.json({ message: "Gagal mengambil data mapel" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    // Hapus blok ini kalau guru juga boleh tambah mapel
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menambah mapel" }, { status: 403 });
    }

    const parsed = normalizeInput(await request.json());
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const id = randomUUID();
    await getPool().query(
      `INSERT INTO subjects (id, name, code, category) VALUES (?, ?, ?, ?)`,
      [id, parsed.name, parsed.code, parsed.category]
    );

    return NextResponse.json({ id, message: "Mata pelajaran ditambahkan" }, { status: 201 });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Kode mata pelajaran sudah digunakan" }, { status: 409 });
    }
    console.error("POST /api/mapel:", error);
    return NextResponse.json({ message: "Gagal menambah mata pelajaran" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat mengubah mapel" }, { status: 403 });
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
    }

    const parsed = normalizeInput(await request.json());
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE subjects SET name = ?, code = ?, category = ? WHERE id = ?`,
      [parsed.name, parsed.code, parsed.category, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Perubahan disimpan" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Kode mata pelajaran sudah digunakan" }, { status: 409 });
    }
    console.error("PUT /api/mapel:", error);
    return NextResponse.json({ message: "Gagal menyimpan mata pelajaran" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menghapus mapel" }, { status: 403 });
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `DELETE FROM subjects WHERE id = ?`,
      [id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Mata pelajaran dihapus" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        { message: "Mapel masih dipakai di ujian, tidak bisa dihapus" },
        { status: 409 }
      );
    }
    console.error("DELETE /api/mapel:", error);
    return NextResponse.json({ message: "Gagal menghapus mata pelajaran" }, { status: 500 });
  }
}