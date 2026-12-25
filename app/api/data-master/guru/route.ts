import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

type MysqlError = { code?: string };

function normalizeInput(body: Record<string, unknown>) {
  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const isActive = body.isActive === undefined ? 1 : body.isActive ? 1 : 0;

  if (!fullName) return { error: "Nama lengkap wajib diisi" };
  if (fullName.length > 255) return { error: "Nama maksimal 255 karakter" };
  if (!email || !email.includes("@")) return { error: "Email tidak valid" };
  if (email.length > 255) return { error: "Email maksimal 255 karakter" };

  return { fullName, email, isActive };
}

export async function GET() {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }

    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id,
              full_name AS fullName,
              email,
              is_active AS isActive,
              created_at AS createdAt,
              updated_at AS updatedAt
       FROM users
       WHERE role = 'GURU'
       ORDER BY full_name ASC`
    );

    return NextResponse.json(
      rows.map((row) => ({ ...row, isActive: Boolean(row.isActive) }))
    );
  } catch (error) {
    console.error("GET /api/data-master/guru:", error);
    return NextResponse.json({ message: "Gagal mengambil data guru" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menambah guru" }, { status: 403 });
    }

    const parsed = normalizeInput(await request.json());
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const id = randomUUID();
    await getPool().query(
      `INSERT INTO users (id, full_name, email, role, is_active)
       VALUES (?, ?, ?, 'GURU', ?)`,
      [id, parsed.fullName, parsed.email, parsed.isActive]
    );

    return NextResponse.json({ id, message: "Guru ditambahkan" }, { status: 201 });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Email sudah digunakan" }, { status: 409 });
    }
    console.error("POST /api/data-master/guru:", error);
    return NextResponse.json({ message: "Gagal menambah guru" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat mengubah guru" }, { status: 403 });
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
      `UPDATE users
       SET full_name = ?, email = ?, is_active = ?, updated_at = NOW()
       WHERE id = ? AND role = 'GURU'`,
      [parsed.fullName, parsed.email, parsed.isActive, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Guru tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Perubahan disimpan" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ message: "Email sudah digunakan" }, { status: 409 });
    }
    console.error("PUT /api/data-master/guru:", error);
    return NextResponse.json({ message: "Gagal menyimpan data guru" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getImportUser();
    if (!user) {
      return NextResponse.json({ message: "Silakan login" }, { status: 401 });
    }
    if (user.role !== "POKJA") {
      return NextResponse.json({ message: "Hanya POKJA yang dapat menghapus guru" }, { status: 403 });
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi" }, { status: 400 });
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `DELETE FROM users WHERE id = ? AND role = 'GURU'`,
      [id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ message: "Guru tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ message: "Guru dihapus" });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        { message: "Guru masih terhubung ke data lain (misalnya ujian). Nonaktifkan saja statusnya." },
        { status: 409 }
      );
    }
    console.error("DELETE /api/data-master/guru:", error);
    return NextResponse.json({ message: "Gagal menghapus guru" }, { status: 500 });
  }
}