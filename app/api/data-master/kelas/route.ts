import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

type MysqlError = { code?: string };

function normalizeInput(body: Record<string, unknown>) {
  const name = String(body.name ?? "").trim();
  const grade = String(body.grade ?? "").trim();

  if (!name) return { error: "Nama kelas wajib diisi" };
  if (name.length > 50) return { error: "Nama kelas maksimal 50 karakter" };
  if (!grade) return { error: "Tingkat kelas wajib diisi" };
  if (grade.length > 20) return { error: "Tingkat kelas maksimal 20 karakter" };

  return { name, grade };
}

export async function GET() {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }

    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id, name, grade, created_at AS createdAt
       FROM classes
       ORDER BY grade ASC, name ASC`
    );

    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/data-master/kelas:", error);
    return NextResponse.json({ message: "Gagal mengambil data kelas" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menambah kelas" }, { status: 403 });
    }

    const parsed = normalizeInput(await request.json());
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const id = randomUUID();
    await getPool().query(
      `INSERT INTO classes (id, name, grade) VALUES (?, ?, ?)`,
      [id, parsed.name, parsed.grade]
    );

    return NextResponse.json({ id, message: "Kelas ditambahkan" }, { status: 201 });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Kelas sudah ada" }, { status: 409 });
    }
    console.error("POST /api/data-master/kelas:", error);
    return NextResponse.json({ message: "Gagal menambah kelas" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat mengubah kelas" }, { status: 403 });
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
      `UPDATE classes SET name = ?, grade = ? WHERE id = ?`,
      [parsed.name, parsed.grade, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Kelas tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Perubahan disimpan" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Kelas sudah ada" }, { status: 409 });
    }
    console.error("PUT /api/data-master/kelas:", error);
    return NextResponse.json({ message: "Gagal menyimpan kelas" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menghapus kelas" }, { status: 403 });
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `DELETE FROM classes WHERE id = ?`,
      [id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Kelas tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Kelas dihapus" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        { message: "Kelas masih dipakai di ujian atau siswa, tidak bisa dihapus" },
        { status: 409 }
      );
    }
    console.error("DELETE /api/data-master/kelas:", error);
    return NextResponse.json({ message: "Gagal menghapus kelas" }, { status: 500 });
  }
}