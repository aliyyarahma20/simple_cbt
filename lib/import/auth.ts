
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getPool } from "@/lib/db";
import { RowDataPacket } from "mysql2";

export type ImportRole = "POKJA" | "GURU";

export interface ImportUser {
  id: string;
  nama: string;
  email: string;
  role: ImportRole;
  mode: ImportRole;
  canImport: boolean;
}

interface UserRow extends RowDataPacket {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: number | boolean;
}

interface GuruRow extends RowDataPacket {
  id: string;
  full_name: string;
}

export async function getImportUser(): Promise<ImportUser | null> {
  // 1. Validasi session Supabase Auth
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  // 2. Ambil profil dari MySQL
  const pool = getPool();

  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, full_name, email, role, is_active
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [user.id]
  );

  const profile = rows[0];

  // 3. Validasi profil dan hak akses
  if (
    !profile ||
    !Boolean(profile.is_active) ||
    (profile.role !== "POKJA" && profile.role !== "GURU")
  ) {
    return null;
  }

  // 4. Return data user
  return {
    id: String(profile.id),
    nama: profile.full_name,
    email: profile.email,
    role: profile.role,
    mode: profile.role,
    canImport: true,
  };
}

export async function daftarGuru(): Promise<Record<string, string>> {
  const pool = getPool();

  const [rows] = await pool.execute<GuruRow[]>(
    `SELECT id, full_name
     FROM users
     WHERE role = 'GURU'
     AND is_active = 1`
  );

  return Object.fromEntries(
    rows.map((guru) => [guru.full_name, String(guru.id)])
  );
}

interface SubjectRow extends RowDataPacket {
  id: string;
  name: string;
  code: string | null;
}

interface ClassRow extends RowDataPacket {
  id: string;
  name: string;
  grade: string;
}

export interface OpsiIdentitas {
  subjects: SubjectRow[];
  classes: ClassRow[];
  teachers: GuruRow[];
}

export async function daftarIdentitas(): Promise<OpsiIdentitas> {
  const pool = getPool();

  const [[subjects], [classes], [teachers]] = await Promise.all([
    pool.execute<SubjectRow[]>(
      `SELECT id, name, code
       FROM subjects
       ORDER BY name`
    ),
    pool.execute<ClassRow[]>(
      `SELECT id, name, grade
       FROM classes
       ORDER BY grade, name`
    ),
    pool.execute<GuruRow[]>(
      `SELECT id, full_name
       FROM users
       WHERE role = 'GURU'
       AND is_active = 1
       ORDER BY full_name`
    ),
  ]);

  return { subjects, classes, teachers };
}