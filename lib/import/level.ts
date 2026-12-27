type Level = "GREEN" | "YELLOW" | "RED";
type Identitas = { subject_id: string; class_id: string; exam_type: string };

const CATATAN_IDENTITAS = /^(pemilik \(guru\)|guru\b|mapel:|kelas:|jenis:)/i;

export const catatanSoal = (catatan: string[]) =>
  catatan.filter((c) => !CATATAN_IDENTITAS.test(c));

export function hitungLevel(
  awal: Level,
  catatan: string[],
  v: Identitas | undefined,
  tanpaIdentitas: boolean
): Level {
  if (awal === "RED") return "RED";
  if (catatanSoal(catatan).length > 0) return "YELLOW";
  if (tanpaIdentitas) return "GREEN";
  return v?.subject_id && v.class_id && v.exam_type ? "GREEN" : "YELLOW";
}