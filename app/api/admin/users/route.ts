import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const VALID_ROLES = ["POKJA", "GURU"] as const;
type AppRole = (typeof VALID_ROLES)[number];

type MysqlError = { code?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeUserInput(
  body: Record<string, unknown>,
  { requirePassword }: { requirePassword: boolean }
) {
  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const role = String(body.role ?? "GURU").trim().toUpperCase();
  const rawPassword =
    typeof body.password === "string" ? body.password : "";
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  if (!fullName) return { error: "Nama lengkap wajib diisi." };
  if (fullName.length > 255) return { error: "Nama lengkap maksimal 255 karakter." };
  if (!email || !EMAIL_RE.test(email)) return { error: "Format email tidak valid." };
  if (email.length > 255) return { error: "Email maksimal 255 karakter." };
  if (!VALID_ROLES.includes(role as AppRole)) {
    return { error: "Role harus POKJA atau GURU." };
  }

  if (requirePassword) {
    if (!rawPassword) return { error: "Password wajib diisi." };
    if (rawPassword.length < 6) {
      return { error: "Password minimal 6 karakter." };
    }
  } else if (rawPassword && rawPassword.length < 6) {
    return { error: "Password baru minimal 6 karakter." };
  }

  return {
    fullName,
    email,
    role: role as AppRole,
    password: rawPassword || null,
    isActive,
  };
}

async function requirePokja() {
  const user = await getImportUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { message: "Silakan login terlebih dahulu." },
        { status: 401 }
      ),
    };
  }
  if (user.role !== "POKJA") {
    return {
      error: NextResponse.json(
        { message: "Hanya POKJA aktif yang dapat mengelola akun pengguna." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET() {
  try {
    const auth = await requirePokja();
    if ("error" in auth) return auth.error;

    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id,
              full_name AS fullName,
              email,
              role,
              is_active AS isActive,
              created_at AS createdAt,
              updated_at AS updatedAt
       FROM users
       ORDER BY FIELD(role, 'POKJA', 'GURU'), full_name ASC`
    );

    return NextResponse.json(
      rows.map((row) => ({
        ...row,
        isActive: Boolean(row.isActive),
      }))
    );
  } catch (error) {
    console.error("GET /api/admin/users:", error);
    return NextResponse.json(
      { message: "Gagal mengambil data pengguna." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requirePokja();
    if ("error" in auth) return auth.error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { message: "Body request tidak valid." },
        { status: 400 }
      );
    }

    const parsed = normalizeUserInput(body, { requirePassword: true });
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(parsed.password!, 10);

    await getPool().query(
      `INSERT INTO users (id, full_name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        parsed.fullName,
        parsed.email,
        passwordHash,
        parsed.role,
        parsed.isActive ? 1 : 0,
      ]
    );

    return NextResponse.json(
      { id, message: "Akun berhasil ditambahkan." },
      { status: 201 }
    );
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "Email sudah digunakan." },
        { status: 409 }
      );
    }
    console.error("POST /api/admin/users:", error);
    return NextResponse.json(
      { message: "Gagal menambahkan akun." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requirePokja();
    if ("error" in auth) return auth.error;

    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi." }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { message: "Body request tidak valid." },
        { status: 400 }
      );
    }

    const parsed = normalizeUserInput(body, { requirePassword: false });
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    if (id === auth.user.id && !parsed.isActive) {
      return NextResponse.json(
        { message: "Anda tidak dapat menonaktifkan akun sendiri." },
        { status: 400 }
      );
    }
    if (id === auth.user.id && parsed.role !== "POKJA") {
      return NextResponse.json(
        { message: "Anda tidak dapat mengubah role akun sendiri." },
        { status: 400 }
      );
    }

    const pool = getPool();
    let result: ResultSetHeader;

    if (parsed.password) {
      const passwordHash = await bcrypt.hash(parsed.password, 10);
      [result] = await pool.query<ResultSetHeader>(
        `UPDATE users
         SET full_name = ?, email = ?, role = ?, password_hash = ?, is_active = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          parsed.fullName,
          parsed.email,
          parsed.role,
          passwordHash,
          parsed.isActive ? 1 : 0,
          id,
        ]
      );
    } else {
      [result] = await pool.query<ResultSetHeader>(
        `UPDATE users
         SET full_name = ?, email = ?, role = ?, is_active = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          parsed.fullName,
          parsed.email,
          parsed.role,
          parsed.isActive ? 1 : 0,
          id,
        ]
      );
    }

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: "Perubahan akun berhasil disimpan." });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "Email sudah digunakan." },
        { status: 409 }
      );
    }
    console.error("PUT /api/admin/users:", error);
    return NextResponse.json(
      { message: "Gagal menyimpan perubahan akun." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePokja();
    if ("error" in auth) return auth.error;

    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi." }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { message: "Status akun harus berupa boolean." },
        { status: 400 }
      );
    }

    if (id === auth.user.id && !body.isActive) {
      return NextResponse.json(
        { message: "Anda tidak dapat menonaktifkan akun sendiri." },
        { status: 400 }
      );
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `UPDATE users
       SET is_active = ?, updated_at = NOW()
       WHERE id = ?`,
      [body.isActive ? 1 : 0, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: body.isActive
        ? "Akun berhasil diaktifkan."
        : "Akun berhasil dinonaktifkan.",
    });
  } catch (error) {
    console.error("PATCH /api/admin/users:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui status akun." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requirePokja();
    if ("error" in auth) return auth.error;

    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ message: "ID wajib diisi." }, { status: 400 });
    }

    if (id === auth.user.id) {
      return NextResponse.json(
        { message: "Anda tidak dapat menghapus akun sendiri." },
        { status: 400 }
      );
    }

    const [result] = await getPool().query<ResultSetHeader>(
      `DELETE FROM users WHERE id = ?`,
      [id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: "Akun berhasil dihapus." });
  } catch (error) {
    if ((error as MysqlError)?.code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        {
          message:
            "Akun masih terhubung ke data lain (misalnya ujian atau impor). Nonaktifkan saja statusnya.",
        },
        { status: 409 }
      );
    }
    console.error("DELETE /api/admin/users:", error);
    return NextResponse.json(
      { message: "Gagal menghapus akun." },
      { status: 500 }
    );
  }
}
