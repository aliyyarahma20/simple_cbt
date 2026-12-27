type Pilihan = {
  subject_id: string;
  class_id: string;
  exam_type: "" | "UTS" | "UAS" | "DAILY" | "OTHER";
  teacher_id: string;
};

type Berkas = {
  mapel?: string | null;
  kelas?: string | null;
  jenis?: string | null;
  guru?: string | null;
};

type Opsi = {
  subjects: { id: string; name: string; code: string | null }[];
  classes: { id: string; name: string; grade: string }[];
  teachers: { id: string; full_name: string }[];
};

const norm = (s?: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// terisi hanya kalau cocok tepat SATU
function cari<T extends { id: string }>(
  list: T[],
  value: string | null | undefined,
  keys: (x: T) => (string | null)[]
) {
  const target = norm(value);
  if (!target) return "";
  const hasil = list.filter((x) => keys(x).some((k) => norm(k) === target));
  return hasil.length === 1 ? hasil[0].id : "";
}

const JENIS: Record<string, Pilihan["exam_type"]> = {
  UTS: "UTS", PTS: "UTS",
  UAS: "UAS", PAS: "UAS",
  DAILY: "DAILY", KUIS: "DAILY",
  OTHER: "OTHER",
};

export function isiOtomatis(files: Berkas[], options: Opsi, prev: Record<number, Pilihan>) {
  const next: Record<number, Pilihan> = { ...prev };

  files.forEach((f, i) => {
    const old = prev[i];
    next[i] = {
      subject_id: old?.subject_id || cari(options.subjects, f.mapel, (s) => [s.name, s.code]),
      class_id: old?.class_id || cari(options.classes, f.kelas, (c) => [c.name, `${c.grade} ${c.name}`]),
      exam_type: old?.exam_type || JENIS[f.jenis?.toUpperCase() ?? ""] || "",
      teacher_id: old?.teacher_id || cari(options.teachers, f.guru, (t) => [t.full_name]),
    };
  });

  return next;
}