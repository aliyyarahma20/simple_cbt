import { NextResponse } from "next/server";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";

import { getPool } from "@/lib/db";
import { getImportUser } from "@/lib/import/auth";

const updateTeacherSchema = z.object({
  is_active: z.boolean({
    message: "Status akun harus berupa boolean.",
  }),
});

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

interface TeacherRow extends RowDataPacket {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: number | boolean;
}

export async function PATCH(
  request: Request,
  context: RouteContext
) {
  try {
    // 1. Validasi ID guru
    const { id } = await context.params;

    const idValidation = z.string().uuid().safeParse(id);

    if (!idValidation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "ID guru tidak valid.",
        },
        { status: 400 }
      );
    }

    // 2. Validasi body request
    const body: unknown = await request.json().catch(() => null);
    const validation = updateTeacherSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Data perubahan tidak valid.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { is_active } = validation.data;

    // 3. Ambil pengguna dari helper session aplikasi
    const user = await getImportUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Belum terautentikasi.",
        },
        { status: 401 }
      );
    }

    // 4. Pastikan pengguna adalah POKJA aktif
    // getImportUser hanya mengembalikan profil aktif.
    if (user.role !== "POKJA") {
      return NextResponse.json(
        {
          success: false,
          message:
            "Akses ditolak. Hanya POKJA aktif yang dapat mengelola akun guru.",
        },
        { status: 403 }
      );
    }

    // 5. Cegah POKJA menonaktifkan akunnya sendiri
    if (id === user.id && !is_active) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak dapat menonaktifkan akun sendiri.",
        },
        { status: 400 }
      );
    }

    const pool = getPool();

    // 6. Periksa akun guru tujuan
    const [teachers] = await pool.execute<TeacherRow[]>(
      `SELECT id, full_name, email, role, is_active
       FROM users
       WHERE id = ? AND role = ?
       LIMIT 1`,
      [id, "GURU"]
    );

    if (teachers.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Akun guru tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    // 7. Perbarui status akun guru
    await pool.execute(
      `UPDATE users
       SET is_active = ?
       WHERE id = ? AND role = ?`,
      [is_active ? 1 : 0, id, "GURU"]
    );

    const teacher = teachers[0];

    return NextResponse.json({
      success: true,
      message: is_active
        ? "Akun guru berhasil diaktifkan."
        : "Akun guru berhasil dinonaktifkan.",
      data: {
        teacher: {
          id: teacher.id,
          full_name: teacher.full_name,
          email: teacher.email,
          role: teacher.role,
          is_active,
        },
      },
    });
  } catch (error) {
    console.error("Update teacher error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kesalahan pada server.",
      },
      { status: 500 }
    );
  }
}