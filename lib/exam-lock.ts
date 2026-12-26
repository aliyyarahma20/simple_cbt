import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";

export type LockSettings = {
  enabled: boolean;
  tabSwitch: boolean;
  fullscreen: boolean;
  windowBlur: boolean;
  copyPaste: boolean;
  rightClick: boolean;
  violationLimit: number;
  violationAction: "warning" | "lock" | "submit";
};

export const LOCK_BAWAAN: LockSettings = {
  enabled: true,
  tabSwitch: true,
  fullscreen: true,
  windowBlur: true,
  copyPaste: false,
  rightClick: false,
  violationLimit: 3,
  violationAction: "warning",
};

export async function ambilPengaturan(examId: string): Promise<LockSettings> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT * FROM exam_settings WHERE exam_id = ?",
    [examId]
  );
  const r = rows[0];
  if (!r) return LOCK_BAWAAN;

  return {
    enabled: !!r.exam_lock_enabled,
    tabSwitch: !!r.tab_switch,
    fullscreen: !!r.fullscreen,
    windowBlur: !!r.window_blur,
    copyPaste: !!r.copy_paste,
    rightClick: !!r.right_click,
    violationLimit: r.violation_limit,
    violationAction: r.violation_action,
  };
}

/** Pengaturan yang berlaku untuk siswa: kalau Exam Lock mati, semua deteksi mati. */
export async function pengaturanSiswa(examId: string): Promise<LockSettings> {
  const lock = await ambilPengaturan(examId);
  return lock.enabled
    ? lock
    : { ...lock, tabSwitch: false, fullscreen: false, windowBlur: false, copyPaste: false, rightClick: false };
}
