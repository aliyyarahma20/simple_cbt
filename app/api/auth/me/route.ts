import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { withAuthenticatedUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  // Memastikan route menggunakan request-time rendering.
  await connection();

  try {
    const result = await withAuthenticatedUser(
      request,
      async (_connection, user) => ({
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
      })
    );

    if (!result.success) {
      return result.response;
    }

    return NextResponse.json({
      success: true,
      message: "Autentikasi berhasil.",
      data: {
        user: result.data,
      },
    });
  } catch (error) {
    console.error("Auth me error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kesalahan pada server.",
      },
      { status: 500 }
    );
  }
}