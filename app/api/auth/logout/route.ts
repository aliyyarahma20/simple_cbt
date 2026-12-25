
import { NextResponse } from "next/server";


export async function POST(request: Request) {
  try {
    const response = NextResponse.json({
      success: true,
      message: "Logout berhasil.",
    });

    response.cookies.delete("auth_token");

    return response;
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