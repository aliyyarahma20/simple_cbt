"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  ShieldCheck,
  UserCheck,
  Plus,
  Minus,
  Search,
  PencilLine,
  Trash2,
  X,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";

import { useAuth } from "@/components/providers/AuthProvider";

type UserRole = "POKJA" | "GURU";
type RoleFilter = "ALL" | UserRole;
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

type UserItem = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
};

const EMPTY_FORM = {
  fullName: "",
  email: "",
  role: "GURU" as UserRole,
  password: "",
  isActive: true,
};

export default function ManajemenAkunPage() {
  const { user: currentUser, status: authStatus } = useAuth();
  const isPokja = currentUser?.role === "POKJA";

  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) =>
    setExpandedId((prev) => (prev === id ? null : id));

  const isEditingSelf = editingId !== null && editingId === currentUser?.id;

  const loadUsers = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message ?? "Gagal memuat data pengguna.");
      }
      setUsers(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data pengguna."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus !== "authenticated" || !isPokja) return;
    let active = true;
    fetch("/api/admin/users", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.message ?? "Gagal memuat data pengguna.");
        }
        if (active) setUsers(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat data pengguna."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authStatus, isPokja]);

  const counts = useMemo(
    () => ({
      ALL: users.length,
      POKJA: users.filter((u) => u.role === "POKJA").length,
      GURU: users.filter((u) => u.role === "GURU").length,
    }),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" ? u.isActive : !u.isActive);
      const matchesSearch =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q);
      return matchesRole && matchesStatus && matchesSearch;
    });
  }, [users, roleFilter, statusFilter, search]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      role: roleFilter === "POKJA" ? "POKJA" : "GURU",
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const openEditModal = (item: UserItem) => {
    setEditingId(item.id);
    setForm({
      fullName: item.fullName,
      email: item.email,
      role: item.role,
      password: "",
      isActive: item.isActive,
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId
        ? `/api/admin/users?id=${encodeURIComponent(editingId)}`
        : "/api/admin/users";

      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          role: form.role,
          password: form.password,
          isActive: form.isActive,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        alert(data?.message ?? "Gagal menyimpan akun.");
        return;
      }

      setModalOpen(false);
      setLoading(true);
      await loadUsers();
    } catch {
      alert("Gagal menyimpan akun.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: UserItem) => {
    if (item.id === currentUser?.id) return;
    setTogglingId(item.id);
    try {
      const res = await fetch(
        `/api/admin/users?id=${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !item.isActive }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        alert(data?.message ?? "Gagal mengubah status akun.");
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === item.id ? { ...u, isActive: !item.isActive } : u
        )
      );
    } catch {
      alert("Gagal mengubah status akun.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (item: UserItem) => {
    if (item.id === currentUser?.id) return;
    if (!confirm(`Yakin mau hapus akun "${item.fullName}" (${item.email})?`)) {
      return;
    }

    setDeletingId(item.id);
    try {
      const res = await fetch(
        `/api/admin/users?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        alert(data?.message ?? "Gagal menghapus akun.");
        return;
      }
      setLoading(true);
      await loadUsers();
    } catch {
      alert("Gagal menghapus akun.");
    } finally {
      setDeletingId(null);
    }
  };

  if (authStatus === "authenticated" && !isPokja) {
    return (
      <div className="px-5 lg:px-8 xl:px-12 pt-8 max-w-[1450px] mx-auto">
        <section className="rounded-[20px] border border-red-200 bg-red-50 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
            <Lock size={22} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#15395D]">
            Akses Ditolak
          </h2>
          <p className="mt-1 text-sm text-red-700">
            Halaman Manajemen Akun hanya dapat diakses oleh POKJA.
          </p>
        </section>
      </div>
    );
  }

  const cards: { key: RoleFilter; label: string; icon: typeof Users }[] = [
    { key: "ALL", label: "Semua Akun", icon: Users },
    { key: "POKJA", label: "POKJA", icon: ShieldCheck },
    { key: "GURU", label: "Guru", icon: UserCheck },
  ];

  return (
    <div className="px-5 lg:px-8 xl:px-12 pt-4 lg:pt-8 pb-28 lg:pb-10 max-w-[1450px] mx-auto space-y-5 lg:space-y-6">
      {/* HEADER CARD */}
      <section className="bg-white border border-[#E7EEF6] rounded-[22px] p-5 sm:p-6 lg:p-7 shadow-[0_6px_20px_rgba(21,57,93,0.04)]">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2677C7] flex items-center justify-center shrink-0">
            <Users size={24} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#15395D] leading-tight">
              Manajemen Akun
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Kelola akun POKJA dan Guru, role, kata sandi, serta status aktif.
            </p>
          </div>
        </div>
      </section>

      {/* SUMMARY / ROLE FILTER CARDS */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {cards.map(({ key, label, icon: Icon }) => {
          const active = roleFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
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
                {label}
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

      {/* TABLE SECTION */}
      <section className="bg-white border border-[#E5EDF5] rounded-[20px] shadow-[0_6px_20px_rgba(21,57,93,0.04)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EEF2F7] space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F2F6FB] text-[#15395D] flex items-center justify-center shrink-0">
                <Users size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#15395D]">
                  Daftar Akun{" "}
                  {roleFilter === "ALL"
                    ? "Pengguna"
                    : roleFilter === "POKJA"
                      ? "POKJA"
                      : "Guru"}
                </h2>
                <p className="text-xs text-slate-400">
                  Klik badge status untuk mengaktifkan atau menonaktifkan akun.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 bg-[#F28B3C] hover:bg-[#E97829] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl transition shrink-0"
            >
              <Plus size={17} />
              Tambah Akun
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau email pengguna..."
                className="w-full rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] pl-10 pr-4 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white placeholder:text-slate-400 transition"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#15395D] outline-none focus:border-[#2677C7] focus:bg-white transition sm:w-44"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
            </select>
          </div>
        </div>

        <div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Memuat data pengguna...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Belum ada akun yang sesuai dengan filter.
            </div>
          ) : (
            <>
              {/* MOBILE LIST */}
              <div className="divide-y divide-[#EEF2F7] md:hidden">
                {filteredUsers.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  const isOpen = expandedId === item.id;

                  return (
                    <div key={item.id} className={isOpen ? "bg-[#F8FBFF]" : ""}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleExpand(item.id)}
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
                        <div className="min-w-0 flex-1 flex items-center gap-2">
                          <span className="text-sm font-medium text-[#15395D] break-words">
                            {item.fullName}
                          </span>
                          {isSelf && (
                            <span className="rounded-full bg-[#EAF3FC] px-2 py-0.5 text-[10px] font-semibold text-[#2677C7] shrink-0">
                              Anda
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                            item.role === "POKJA"
                              ? "bg-[#EAF3FC] text-[#15395D]"
                              : "bg-[#FFF1E4] text-[#E97829]"
                          }`}
                        >
                          {item.role === "POKJA" ? "POKJA" : "Guru"}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pl-14 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-slate-400 shrink-0">Email</span>
                            <span className="font-medium text-[#15395D] text-right break-all">
                              {item.email}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Status</span>
                            <button
                              type="button"
                              disabled={isSelf || togglingId === item.id}
                              onClick={() => handleToggleStatus(item)}
                              title={
                                isSelf
                                  ? "Anda tidak dapat menonaktifkan akun sendiri"
                                  : item.isActive
                                    ? "Klik untuk nonaktifkan"
                                    : "Klik untuk aktifkan"
                              }
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                item.isActive
                                  ? "bg-green-50 text-green-700 hover:bg-green-100"
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              {togglingId === item.id
                                ? "..."
                                : item.isActive
                                  ? "Aktif"
                                  : "Nonaktif"}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="text-slate-400">Aksi</span>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label="Edit akun"
                                className="w-8 h-8 rounded-lg border border-[#E5EDF5] text-[#15395D] flex items-center justify-center hover:bg-[#EAF3FC] hover:border-[#B9D1EA] transition"
                              >
                                <PencilLine size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || deletingId === item.id}
                                onClick={() => handleDelete(item)}
                                aria-label="Hapus akun"
                                title={
                                  isSelf
                                    ? "Anda tidak dapat menghapus akun sendiri"
                                    : "Hapus akun"
                                }
                                className="w-8 h-8 rounded-lg border border-[#F5DADA] text-red-500 flex items-center justify-center hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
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
                      <th className="px-4 sm:px-5 py-3.5">Nama Lengkap</th>
                      <th className="px-4 sm:px-5 py-3.5">Email</th>
                      <th className="px-4 sm:px-5 py-3.5">Role</th>
                      <th className="px-4 sm:px-5 py-3.5">Status</th>
                      <th className="px-4 sm:px-5 py-3.5 text-right w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7]">
                    {filteredUsers.map((item, idx) => {
                      const isSelf = item.id === currentUser?.id;
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#F8FBFF] transition"
                        >
                          <td className="px-4 sm:px-5 py-3.5 text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 font-medium text-[#15395D]">
                            <div className="flex items-center gap-2">
                              <span>{item.fullName}</span>
                              {isSelf && (
                                <span className="rounded-full bg-[#EAF3FC] px-2 py-0.5 text-[10px] font-semibold text-[#2677C7]">
                                  Anda
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-slate-500">
                            {item.email}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                item.role === "POKJA"
                                  ? "bg-[#EAF3FC] text-[#15395D]"
                                  : "bg-[#FFF1E4] text-[#E97829]"
                              }`}
                            >
                              {item.role === "POKJA" ? "POKJA" : "Guru"}
                            </span>
                          </td>
                          <td className="px-4 sm:px-5 py-3.5">
                            <button
                              type="button"
                              disabled={isSelf || togglingId === item.id}
                              onClick={() => handleToggleStatus(item)}
                              title={
                                isSelf
                                  ? "Anda tidak dapat menonaktifkan akun sendiri"
                                  : item.isActive
                                    ? "Klik untuk nonaktifkan"
                                    : "Klik untuk aktifkan"
                              }
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                item.isActive
                                  ? "bg-green-50 text-green-700 hover:bg-green-100"
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              {togglingId === item.id
                                ? "..."
                                : item.isActive
                                  ? "Aktif"
                                  : "Nonaktif"}
                            </button>
                          </td>
                          <td className="px-4 sm:px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label="Edit akun"
                                className="w-8 h-8 rounded-lg border border-[#E5EDF5] text-[#15395D] flex items-center justify-center hover:bg-[#EAF3FC] hover:border-[#B9D1EA] transition"
                              >
                                <PencilLine size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || deletingId === item.id}
                                onClick={() => handleDelete(item)}
                                aria-label="Hapus akun"
                                title={
                                  isSelf
                                    ? "Anda tidak dapat menghapus akun sendiri"
                                    : "Hapus akun"
                                }
                                className="w-8 h-8 rounded-lg border border-[#F5DADA] text-red-500 flex items-center justify-center hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>

      {/* MODAL TAMBAH / EDIT */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-[22px] bg-white p-5 sm:p-6 shadow-xl border border-[#E5EDF5]">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2 className="text-lg font-bold text-[#15395D]">
                {editingId ? "Edit Akun" : "Tambah Akun"}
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
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  maxLength={255}
                  value={form.fullName}
                  onChange={(e) =>
                    setForm({ ...form, fullName: e.target.value })
                  }
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="email"
                  maxLength={255}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Contoh: budi@sekolah.sch.id"
                  className="w-full rounded-xl border border-[#DCE6F0] px-4 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                  Role <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={isEditingSelf}
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as UserRole })
                  }
                  className="w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#2677C7] disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="GURU">Guru</option>
                  <option value="POKJA">POKJA</option>
                </select>
                {isEditingSelf && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Role akun sendiri tidak dapat diubah.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#15395D]">
                  {editingId
                    ? "Password Baru (opsional)"
                    : "Password "}
                  {!editingId && <span className="text-red-500">*</span>}
                </label>
                <div className="relative">
                  <input
                    required={!editingId}
                    type={showPassword ? "text" : "password"}
                    minLength={editingId ? undefined : 6}
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    placeholder={
                      editingId
                        ? "Kosongkan jika tidak ingin diubah"
                        : "Minimal 6 karakter"
                    }
                    className="w-full rounded-xl border border-[#DCE6F0] px-4 pr-11 py-2.5 text-sm outline-none focus:border-[#2677C7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Lihat password"
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#15395D]"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {editingId && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Minimal 6 karakter jika diisi untuk reset password.
                  </p>
                )}
              </div>

              <label
                className={`flex items-center gap-2.5 pt-1 ${
                  isEditingSelf ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  disabled={isEditingSelf}
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#15395D]"
                />
                <span className="text-sm text-[#15395D]">Akun aktif</span>
              </label>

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
