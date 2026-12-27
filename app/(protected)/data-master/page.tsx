"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  GraduationCap,
  Users,
  Plus,
  Minus,
  Search,
  PencilLine,
  Trash2,
  X,
  Database,
  ArrowRight,
} from "lucide-react";

type TabKey = "mapel" | "kelas";

type SubjectItem = {
  id: string;
  name: string;
  code: string | null;
  category: "UMUM" | "KEJURUAN";
};

type ClassItem = {
  id: string;
  name: string;
  grade: string;
};

const API_URL: Record<TabKey, string> = {
  mapel: "/api/data-master/mapel",
  kelas: "/api/data-master/kelas",
};

const TAB_META: Record<
  TabKey,
  {
    label: string;
    singular: string;
    icon: typeof BookOpen;
    placeholder: string;
    description: string;
  }
> = {
  mapel: {
    label: "Mata Pelajaran",
    singular: "Mapel",
    icon: BookOpen,
    placeholder: "Cari nama atau kode mapel...",
    description: "Daftar mata pelajaran umum dan kejuruan.",
  },
  kelas: {
    label: "Kelas & Jurusan",
    singular: "Kelas",
    icon: GraduationCap,
    placeholder: "Cari nama kelas atau tingkat...",
    description: "Daftar kelas beserta jurusan dan tingkatnya.",
  },
};

const EMPTY_FORM = {
  name: "",
  code: "",
  category: "UMUM" as "UMUM" | "KEJURUAN",
  grade: "",
};

export default function DataMasterPage() {
  return (
    <Suspense
      fallback={
        <div className="px-5 lg:px-8 xl:px-12 pt-6 text-sm text-[#15395D]">
          Memuat data master...
        </div>
      }
    >
      <DataMasterContent />
    </Suspense>
  );
}

function DataMasterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: TabKey = tabParam === "kelas" ? "kelas" : "mapel";

  const [searchState, setSearchState] = useState<{
    tab: TabKey;
    value: string;
  }>({ tab: activeTab, value: "" });
  const search = searchState.tab === activeTab ? searchState.value : "";
  const setSearch = (value: string) => setSearchState({ tab: activeTab, value });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) =>
    setExpandedId((prev) => (prev === id ? null : id));

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [resMapel, resKelas] = await Promise.all([
        fetch(API_URL.mapel, { cache: "no-store" }),
        fetch(API_URL.kelas, { cache: "no-store" }),
      ]);

      if (!resMapel.ok || !resKelas.ok) {
        throw new Error("Sebagian data gagal dimuat. Pastikan sudah login.");
      }

      const [dataMapel, dataKelas] = await Promise.all([
        resMapel.json(),
        resKelas.json(),
      ]);

      setSubjects(dataMapel);
      setClasses(dataKelas);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data master");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const counts: Record<TabKey, number> = {
    mapel: subjects.length,
    kelas: classes.length,
  };

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.code ?? "").toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [subjects, search]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.grade.toLowerCase().includes(q)
    );
  }, [classes, search]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: SubjectItem | ClassItem) => {
    setEditingId(item.id);
    if (activeTab === "mapel") {
      const s = item as SubjectItem;
      setForm({
        ...EMPTY_FORM,
        name: s.name,
        code: s.code ?? "",
        category: s.category,
      });
    } else {
      const c = item as ClassItem;
      setForm({
        ...EMPTY_FORM,
        name: c.name,
        grade: c.grade,
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body =
        activeTab === "mapel"
          ? { name: form.name, code: form.code, category: form.category }
          : { name: form.name, grade: form.grade };

      const url = editingId
        ? `${API_URL[activeTab]}?id=${encodeURIComponent(editingId)}`
        : API_URL[activeTab];

      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        alert(data?.message ?? "Gagal menyimpan data");
        return;
      }

      setModalOpen(false);
      await loadAll();
    } catch {
      alert("Gagal menyimpan data");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, label: string) => {
    if (!confirm(`Yakin mau hapus "${label}"?`)) return;

    setDeletingId(id);
    try {
      const res = await fetch(
        `${API_URL[activeTab]}?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        alert(data?.message ?? "Gagal menghapus data");
        return;
      }
      await loadAll();
    } catch {
      alert("Gagal menghapus data");
    } finally {
      setDeletingId(null);
    }
  };

  const meta = TAB_META[activeTab];
  const MetaIcon = meta.icon;

  return (
    <div className="px-5 lg:px-8 xl:px-12 pt-4 lg:pt-8 pb-28 lg:pb-10 max-w-[1450px] mx-auto space-y-5 lg:space-y-6">
      {/* HEADER CARD */}
      <section className="bg-white border border-[#E7EEF6] rounded-[22px] p-5 sm:p-6 lg:p-7 shadow-[0_6px_20px_rgba(21,57,93,0.04)]">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2677C7] flex items-center justify-center shrink-0">
            <Database size={24} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#15395D] leading-tight">
              Data Master
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Kelola mata pelajaran serta kelas dan jurusan.
            </p>
          </div>
        </div>
      </section>

      {/* SUMMARY / TAB CARDS */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-4">
        {(["mapel", "kelas"] as TabKey[]).map((key) => {
          const item = TAB_META[key];
          const Icon = item.icon;
          const active = activeTab === key;

          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSearchState({ tab: key, value: "" });
                router.replace(`/data-master?tab=${key}`, { scroll: false });
              }}
              className={`rounded-[18px] border p-3 sm:p-4 text-left transition ${
                active
                  ? "bg-[#15395D] border-[#15395D] text-white shadow-sm"
                  : "bg-white border-[#E5EDF5] text-[#15395D] hover:border-[#B9D1EA]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center ${
                    active
                      ? "bg-white/15 text-white"
                      : "bg-[#EAF3FC] text-[#2677C7]"
                  }`}
                >
                  <Icon size={19} />
                </div>
                <span
                  className={`text-base sm:text-xl font-bold ${
                    active ? "text-white" : "text-[#15395D]"
                  }`}
                >
                  {counts[key]}
                </span>
              </div>
              <p
                className={`mt-2.5 text-[11px] sm:text-sm font-medium truncate ${
                  active ? "text-white/90" : "text-slate-500"
                }`}
              >
                {item.label}
              </p>
            </button>
          );
        })}
      </section>

      {/* ERROR BANNER */}
      {error && (
        <div className="rounded-[15px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* AREA TAMBAH + TABEL DATA */}
      <section className="bg-white border border-[#E5EDF5] rounded-[20px] shadow-[0_6px_20px_rgba(21,57,93,0.04)] overflow-hidden">
        {/* HEADER SECTION TABEL (SEARCH + TOMBOL TAMBAH) */}
        <div className="p-4 sm:p-5 border-b border-[#EEF2F7] space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F2F6FB] text-[#15395D] flex items-center justify-center shrink-0">
                <MetaIcon size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#15395D]">
                  Daftar {meta.label}
                </h2>
                <p className="text-xs text-slate-400">{meta.description}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 bg-[#F28B3C] hover:bg-[#E97829] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl transition shrink-0"
            >
              <Plus size={17} />
              Tambah {meta.singular}
            </button>
          </div>

          <div className="relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={meta.placeholder}
              className="w-full rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] pl-10 pr-4 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white placeholder:text-slate-400 transition"
            />
          </div>
        </div>

        {/* TABEL DESKTOP & DAFTAR EXPANDABLE MOBILE */}
        <div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Memuat data {meta.label.toLowerCase()}...
            </div>
          ) : activeTab === "mapel" ? (
            filteredSubjects.length === 0 ? (
              <EmptyState label="Belum ada mata pelajaran" />
            ) : (
              <>
                {/* MOBILE LIST */}
                <div className="divide-y divide-[#EEF2F7] md:hidden">
                  {filteredSubjects.map((s) => {
                    const isOpen = expandedId === s.id;
                    return (
                      <div key={s.id} className={isOpen ? "bg-[#F8FBFF]" : ""}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleExpand(s.id)}
                          className="w-full px-4 py-3.5 flex items-center gap-3 text-left"
                        >
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                              isOpen
                                ? "bg-[#15395D] text-white"
                                : "bg-[#EAF3FC] text-[#2677C7]"
                            }`}
                          >
                            {isOpen ? <Minus size={15} /> : <Plus size={15} />}
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-medium text-[#15395D] break-words">
                            {s.name}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 pl-14 space-y-2.5 text-xs">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-slate-400">Kode</span>
                              <span className="font-medium text-[#15395D]">
                                {s.code || "-"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-slate-400">Kategori</span>
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                  s.category === "KEJURUAN"
                                    ? "bg-[#FFF1E4] text-[#E97829]"
                                    : "bg-[#EAF3FC] text-[#2677C7]"
                                }`}
                              >
                                {s.category === "KEJURUAN" ? "Kejuruan" : "Umum"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 pt-1">
                              <span className="text-slate-400">Aksi</span>
                              <RowActions
                                onEdit={() => openEditModal(s)}
                                onDelete={() => handleDelete(s.id, s.name)}
                                deleting={deletingId === s.id}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* DESKTOP TABLE */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F5F8FC] text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-[#E5EDF5]">
                      <tr>
                        <th className="px-4 sm:px-5 py-3.5 w-12">No</th>
                        <th className="px-4 sm:px-5 py-3.5">Nama Mata Pelajaran</th>
                        <th className="px-4 sm:px-5 py-3.5">Kode</th>
                        <th className="px-4 sm:px-5 py-3.5">Kategori</th>
                        <th className="px-4 sm:px-5 py-3.5 text-right w-28">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F7]">
                      {filteredSubjects.map((s, idx) => (
                        <tr key={s.id} className="hover:bg-[#F8FBFF] transition">
                          <td className="px-4 sm:px-5 py-3.5 text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 font-medium text-[#15395D]">
                            {s.name}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-slate-500">
                            {s.code || "-"}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                s.category === "KEJURUAN"
                                  ? "bg-[#FFF1E4] text-[#E97829]"
                                  : "bg-[#EAF3FC] text-[#2677C7]"
                              }`}
                            >
                              {s.category === "KEJURUAN" ? "Kejuruan" : "Umum"}
                            </span>
                          </td>
                          <td className="px-4 sm:px-5 py-3.5">
                            <RowActions
                              onEdit={() => openEditModal(s)}
                              onDelete={() => handleDelete(s.id, s.name)}
                              deleting={deletingId === s.id}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : filteredClasses.length === 0 ? (
            <EmptyState label="Belum ada data kelas" />
          ) : (
            <>
              {/* MOBILE LIST */}
              <div className="divide-y divide-[#EEF2F7] md:hidden">
                {filteredClasses.map((c) => {
                  const isOpen = expandedId === c.id;
                  return (
                    <div key={c.id} className={isOpen ? "bg-[#F8FBFF]" : ""}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleExpand(c.id)}
                        className="w-full px-4 py-3.5 flex items-center gap-3 text-left"
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                            isOpen
                              ? "bg-[#15395D] text-white"
                              : "bg-[#EAF3FC] text-[#2677C7]"
                          }`}
                        >
                          {isOpen ? <Minus size={15} /> : <Plus size={15} />}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-medium text-[#15395D] break-words">
                          {c.name}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pl-14 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Tingkat</span>
                            <span className="font-medium text-[#15395D]">
                              {c.grade}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="text-slate-400">Aksi</span>
                            <RowActions
                              onEdit={() => openEditModal(c)}
                              onDelete={() => handleDelete(c.id, c.name)}
                              deleting={deletingId === c.id}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TABLE */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F5F8FC] text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-[#E5EDF5]">
                    <tr>
                      <th className="px-4 sm:px-5 py-3.5 w-12">No</th>
                      <th className="px-4 sm:px-5 py-3.5">Nama Kelas & Jurusan</th>
                      <th className="px-4 sm:px-5 py-3.5">Tingkat</th>
                      <th className="px-4 sm:px-5 py-3.5 text-right w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7]">
                    {filteredClasses.map((c, idx) => (
                      <tr key={c.id} className="hover:bg-[#F8FBFF] transition">
                        <td className="px-4 sm:px-5 py-3.5 text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 sm:px-5 py-3.5 font-medium text-[#15395D]">
                          {c.name}
                        </td>
                        <td className="px-4 sm:px-5 py-3.5 text-slate-500">
                          {c.grade}
                        </td>
                        <td className="px-4 sm:px-5 py-3.5">
                          <RowActions
                            onEdit={() => openEditModal(c)}
                            onDelete={() => handleDelete(c.id, c.name)}
                            deleting={deletingId === c.id}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>

      {/* LINK KE MANAJEMEN AKUN */}
      <Link
        href="/pengguna"
        className="flex items-center justify-between gap-4 rounded-[18px] border border-[#E5EDF5] bg-white px-5 py-4 shadow-[0_6px_20px_rgba(21,57,93,0.04)] transition hover:border-[#B9D1EA] hover:bg-[#F8FBFF]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2677C7] flex items-center justify-center shrink-0">
            <Users size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#15395D]">
              Kelola Akun Guru & POKJA
            </p>
            <p className="text-xs text-slate-400">
              Manajemen akun pengguna, role, password, dan status aktif kini ada di halaman Manajemen Akun.
            </p>
          </div>
        </div>
        <ArrowRight size={18} className="text-slate-400 shrink-0" />
      </Link>

      {/* MODAL TAMBAH / EDIT */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-[22px] bg-white p-5 sm:p-6 shadow-xl border border-[#E5EDF5]">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2 className="text-lg font-bold text-[#15395D]">
                {editingId ? "Edit" : "Tambah"} {meta.singular}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#15395D]"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {activeTab === "mapel" && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                      Nama Mata Pelajaran
                    </label>
                    <input
                      required
                      maxLength={150}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Contoh: Matematika"
                      className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                      Kode (opsional)
                    </label>
                    <input
                      maxLength={30}
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      placeholder="Contoh: MTK"
                      className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm uppercase outline-none focus:border-[#2677C7]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                      Kategori
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          category: e.target.value as "UMUM" | "KEJURUAN",
                        })
                      }
                      className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                    >
                      <option value="UMUM">Umum</option>
                      <option value="KEJURUAN">Kejuruan</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === "kelas" && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                      Nama Kelas & Jurusan
                    </label>
                    <input
                      required
                      maxLength={50}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Contoh: X RPL 1"
                      className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                      Tingkat
                    </label>
                    <input
                      required
                      maxLength={20}
                      value={form.grade}
                      onChange={(e) => setForm({ ...form, grade: e.target.value })}
                      placeholder="Contoh: X / XI / XII"
                      className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                    />
                  </div>
                </>
              )}

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[#15395D] hover:bg-[#102F4D] px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="p-10 text-center text-sm text-slate-400">
      {label}
    </div>
  );
}

function RowActions({
  onEdit,
  onDelete,
  deleting,
}: {
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit"
        className="w-8 h-8 rounded-lg border border-[#E5EDF5] text-[#15395D] flex items-center justify-center hover:bg-[#EAF3FC] hover:border-[#B9D1EA] transition"
      >
        <PencilLine size={15} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={deleting}
        aria-label="Hapus"
        className="w-8 h-8 rounded-lg border border-[#E5EDF5] text-red-500 flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition disabled:opacity-50"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}