"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { id: string; name?: string; full_name?: string };
type Opsi = { subjects: Item[]; classes: Item[]; teachers: Item[]; role: string };

export default function TambahUjianPage() {
  const router = useRouter();
  const [opsi, setOpsi] = useState<Opsi | null>(null);
  const [form, setForm] = useState({ subjectId: "", classId: "", teacherId: "", type: "DAILY", duration: 90 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/ujian/baru").then(async (res) => {
      if (res.ok) setOpsi(await res.json());
      else alert("Gagal memuat pilihan");
    });
  }, []);

  const field = "w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm";

  const select = (key: "subjectId" | "classId" | "teacherId", label: string, items: Item[]) => (
    <label className="block text-sm font-medium">
      {label}
      <select className={`${field} mt-2`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
        <option value="">Pilih...</option>
        {items.map((i) => <option key={i.id} value={i.id}>{i.name ?? i.full_name}</option>)}
      </select>
    </label>
  );

  const save = async () => {
    setSaving(true);
    const res = await fetch("/api/ujian/baru", { method: "POST", body: JSON.stringify(form) });
    const data = await res.json();
    if (res.ok) router.push(`/ujian/${data.id}/edit`);
    else {
      alert(data.message);
      setSaving(false);
    }
  };

  if (!opsi) return <p className="p-6 text-sm">Memuat...</p>;

  return (
    <section className="mx-auto max-w-xl space-y-4 px-5 pt-6 pb-28">
      <h2 className="text-xl font-bold text-[#15395D]">Tambah Ujian</h2>
      {select("subjectId", "Mata Pelajaran", opsi.subjects)}
      {select("classId", "Kelas", opsi.classes)}
      {opsi.role === "POKJA" && select("teacherId", "Guru", opsi.teachers)}

      <label className="block text-sm font-medium">
        Jenis Ujian
        <select className={`${field} mt-2`} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          <option value="DAILY">Ulangan Harian</option>
          <option value="UTS">UTS</option>
          <option value="UAS">UAS</option>
        </select>
      </label>

      <label className="block text-sm font-medium">
        Durasi (menit)
        <input type="number" min={1} className={`${field} mt-2`} value={form.duration} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })} />
      </label>

      <button onClick={save} disabled={saving} className="w-full rounded-xl bg-[#15395D] py-3 text-sm font-semibold text-white disabled:opacity-50">
        {saving ? "Membuat..." : "Buat & Isi Soal"}
      </button>
    </section>
  );
}