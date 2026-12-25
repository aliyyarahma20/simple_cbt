
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPool } from "@/lib/db";

export async function GET(request: Request) {
  try {
    // 1. Verifikasi session
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Silakan login terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    // 2. Validasi role POKJA
    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("id, role, is_active")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      !profile ||
      profile.role !== "POKJA" ||
      !profile.is_active
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden. Hanya POKJA yang dapat mengakses audit logs.",
        },
        { status: 403 }
      );
    }

    // 3. Ambil parameter query
    const { searchParams } = new URL(request.url);

    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") || "1", 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(searchParams.get("limit") || "10", 10) || 10
      )
    );

    const offset = (page - 1) * limit;

    const action = searchParams.get("action") || "";
    const role = searchParams.get("role") || "";
    const status = searchParams.get("status") || "";
    const search = searchParams.get("search")?.trim() || "";

    // 4. Validasi filter
    const allowedActions = [
      "LOGIN",
      "LOGOUT",
      "PAGE_ACCESS",
    ];

    const allowedRoles = ["POKJA", "GURU"];

    const allowedStatuses = ["SUCCESS", "FAILED"];

    if (action && !allowedActions.includes(action)) {
      return NextResponse.json(
        { success: false, message: "Filter action tidak valid." },
        { status: 400 }
      );
    }

    if (role && !allowedRoles.includes(role)) {
      return NextResponse.json(
        { success: false, message: "Filter role tidak valid." },
        { status: 400 }
      );
    }

    if (status && !allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, message: "Filter status tidak valid." },
        { status: 400 }
      );
    }

    // 5. Bangun query secara dinamis
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (action) {
      conditions.push("action = ?");
      params.push(action);
    }

    if (role) {
      conditions.push("actor_role = ?");
      params.push(role);
    }

    if (status) {
      conditions.push("status = ?");
      params.push(status);
    }

    if (search) {
      conditions.push(
        "(actor_id LIKE ? OR entity_id LIKE ? OR description LIKE ?)"
      );

      const keyword = `%${search}%`;

      params.push(keyword, keyword, keyword);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const pool = getPool();

    // 6. Ambil total data sesuai filter
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM audit_logs
       ${whereClause}`,
      params
    );

    const total = Number(
      (countRows as { total: number }[])[0]?.total ?? 0
    );

    // 7. Ambil data audit logs
    const [rows] = await pool.execute(
      `SELECT
        id,
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        old_values,
        new_values,
        status,
        description,
        ip_address,
        user_agent,
        created_at
      FROM audit_logs
      ${whereClause}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // 8. Statistik keseluruhan
    const [statsRows] = await pool.execute(`
      SELECT
        COUNT(*) AS total,
        SUM(status = 'SUCCESS') AS success,
        SUM(status = 'FAILED') AS failed
      FROM audit_logs
    `);

    const stats = (statsRows as {
      total: number;
      success: number;
      failed: number;
    }[])[0];

    return NextResponse.json({
      success: true,
      message: "Audit logs berhasil diambil.",
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total: Number(stats.total),
        success: Number(stats.success),
        failed: Number(stats.failed),
      },
    });

  } catch (error) {
    console.error("Get audit logs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kesalahan saat mengambil audit logs.",
      },
      { status: 500 }
    );
  }
}
