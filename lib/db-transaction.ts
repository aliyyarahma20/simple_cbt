
import "server-only";

import { getPool } from "@/lib/db";
import type { PoolConnection } from "mysql2/promise";

export async function withTransaction<T>(
  callback: (client: PoolConnection) => Promise<T>
): Promise<T> {
  const client = await getPool().getConnection();

  try {
    await client.beginTransaction();

    const result = await callback(client);

    await client.commit();

    return result;
  } catch (error) {
    await client.rollback();
    throw error;
  } finally {
    client.release();
  }
}
