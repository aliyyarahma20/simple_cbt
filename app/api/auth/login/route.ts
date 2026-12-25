
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit-log";

const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const validation = loginSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Email atau password tidak valid.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password } = validation.data;
    const supabase = await createClient();

    // Login melalui Supabase Auth
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    // 1. Kredensial tidak valid
    if (authError || !authData.user) {
      await writeAuditLog({
        action: "LOGIN",
        status: "FAILED",
        description: "Percobaan login gagal: kredensial tidak valid.",
        newValues: {
          email,
          reason: "INVALID_CREDENTIALS",
        },
        request,
      });

      return NextResponse.json(
        {
          success: false,
          message: "Email atau password salah.",
        },
        { status: 401 }
      );
    }

    // Ambil profil aplikasi
    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("id, full_name, email, role, is_active")
      .eq("id", authData.user.id)
      .single();

    // 2. Profil tidak ditemukan
    if (profileError || !profile) {
      await writeAuditLog({
        actorId: authData.user.id,
        action: "LOGIN",
        status: "FAILED",
        description: "Login ditolak: profil pengguna belum terdaftar.",
        newValues: {
          email,
          reason: "PROFILE_NOT_FOUND",
        },
        request,
      });

      await supabase.auth.signOut();

      return NextResponse.json(
        {
          success: false,
          message: "Profil pengguna belum terdaftar.",
        },
        { status: 403 }
      );
    }

    // 3. Akun tidak aktif
    if (!profile.is_active) {
      await writeAuditLog({
        actorId: profile.id,
        actorRole: profile.role,
        action: "LOGIN",
        status: "FAILED",
        description: "Login ditolak: akun tidak aktif.",
        newValues: {
          email: profile.email,
          reason: "ACCOUNT_INACTIVE",
        },
        request,
      });

      await supabase.auth.signOut();

      return NextResponse.json(
        {
          success: false,
          message: "Akun tidak aktif. Hubungi POKJA.",
        },
        { status: 403 }
      );
    }

    // 4. Role tidak valid
    if (profile.role !== "POKJA" && profile.role !== "GURU") {
      await writeAuditLog({
        actorId: profile.id,
        actorRole: profile.role,
        action: "LOGIN",
        status: "FAILED",
        description: "Login ditolak: role pengguna tidak valid.",
        newValues: {
          email: profile.email,
          reason: "INVALID_ROLE",
        },
        request,
      });

      await supabase.auth.signOut();

      return NextResponse.json(
        {
          success: false,
          message: "Role pengguna tidak valid.",
        },
        { status: 403 }
      );
    }

    // 5. Login berhasil
    await writeAuditLog({
      actorId: profile.id,
      actorRole: profile.role,
      action: "LOGIN",
      status: "SUCCESS",
      description: "Pengguna berhasil login.",
      newValues: {
        email: profile.email,
      },
      request,
    });

    return NextResponse.json({
      success: true,
      message: "Login berhasil.",
      data: {
        user: {
          id: profile.id,
          full_name: profile.full_name,
          email: profile.email,
          role: profile.role,
        },
      },
    });

  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kesalahan pada server.",
      },
      { status: 500 }
    );
  }
}
