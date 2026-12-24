
import { getPool } from "@/lib/db";

interface AuditLogInput {
  actorId?: string | null;
  actorRole?: string | null;

  action: "LOGIN" | "LOGOUT" | "PAGE_ACCESS";

  entityType?: string | null;
  entityId?: string | null;

  status: "SUCCESS" | "FAILED";
  description: string;

  newValues?: Record<string, unknown> | null;
  request?: Request;
}


export async function writeAuditLog(data: AuditLogInput) {
  try {
    const pool = getPool();

    const forwardedFor =
      data.request?.headers.get("x-forwarded-for");

    const ipAddress =
      forwardedFor?.split(",")[0]?.trim() ||
      data.request?.headers.get("x-real-ip") ||
      null;

    const userAgent =
      data.request?.headers.get("user-agent") || null;

    await pool.execute(
      `INSERT INTO audit_logs (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        new_values,
        status,
        description,
        ip_address,
        user_agent
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.actorId ?? null,
        data.actorRole ?? null,
        data.action,
        data.entityType ??
          (data.action === "PAGE_ACCESS" ? "PAGE" : "AUTH"),
        data.entityId ?? null,
        data.newValues
          ? JSON.stringify(data.newValues)
          : null,
        data.status,
        data.description,
        ipAddress,
        userAgent,
      ]
    );
  } catch (error) {
    console.error("Audit log error:", error);
  }
}
