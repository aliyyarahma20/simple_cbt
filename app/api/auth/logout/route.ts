
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit-log";


export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Ambil identitas sebelum session dihapus
    const { data: { user } } = await supabase.auth.getUser();

    let profile = null;

    if (user) {
      const { data } = await supabase
        .from("users")
        .select("id, full_name, role")
        .eq("id", user.id)
        .single();

      profile = data;
    }

    const { error } = await supabase.auth.signOut();

    if (error) {
      return NextResponse.json(
        {
          success: false,
          message: "Gagal melakukan logout.",
        },
        { status: 500 }
      );
    }

    // Catat logout setelah Supabase berhasil signOut
    if (user) {
      await writeAuditLog({
        actorId: profile?.id ?? user.id,
        actorRole: profile?.role ?? null,
        action: "LOGOUT",
        status: "SUCCESS",
        description: "Pengguna berhasil logout.",
        newValues: {
          email: user.email,
        },
        request,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Logout berhasil.",
    });

  } catch (error) {
    console.error("Logout error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kesalahan saat logout.",
      },
      { status: 500 }
    );
  }
}
