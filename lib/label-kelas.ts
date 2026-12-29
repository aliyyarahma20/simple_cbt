// Teks kelas di dropdown dan halaman
export function labelKelas(c: { name: string; grade?: string | null }) {
  if (!c.grade || c.name.startsWith(`${c.grade} `)) return c.name;
  return `${c.name} (${c.grade})`;
}

// Untuk query yang tabel classes-nya beralias "c"
export const KELAS_SQL = `CASE
  WHEN c.name LIKE CONCAT(c.grade, ' %') THEN c.name
  ELSE CONCAT(c.name, ' (', c.grade, ')')
END`;