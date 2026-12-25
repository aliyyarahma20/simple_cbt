"use client";

import { Fragment, useEffect, useState } from "react";

type AuditLog = {
  id: number | string;
  actor_id: string | null;
  actor_role: "POKJA" | "GURU" | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  old_values: unknown;
  new_values: unknown;
  status: "SUCCESS" | "FAILED";
  description: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

type LogsResponse = {
  success: boolean;
  message: string;
  data: AuditLog[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  stats: { total: number; success: number; failed: number };
};

const ACTION_LABEL: Record<string, string> = {
  LOGIN: "Login",
  LOGOUT: "Logout",
  PAGE_ACCESS: "Akses halaman",
};

const nf = new Intl.NumberFormat("id-ID");

function formatDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { date: "-", time: "" };
  return {
    date: d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

function toPretty(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value, null, 2);
}

function StatusBadge({ status }: { status: AuditLog["status"] }) {
  const ok = status === "SUCCESS";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-600" : "bg-rose-600"}`} />
      {ok ? "Berhasil" : "Gagal"}
    </span>
  );
}

function RoleBadge({ role }: { role: AuditLog["actor_role"] }) {
  if (!role) return <span className="text-stone-400">-</span>;
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
        role === "POKJA" ? "bg-indigo-50 text-indigo-800" : "bg-amber-50 text-amber-900"
      }`}
    >
      {role}
    </span>
  );
}

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [stats, setStats] = useState({ total: 0, success: 0, failed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | number | null>(null);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [action, setAction] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);

  const [reloadKey, setReloadKey] = useState(0);

  // Balik ke halaman 1 saat filter berubah
  useEffect(() => {
    setPage(1);
  }, [action, role, status, search, limit]);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (action) qs.set("action", action);
        if (role) qs.set("role", role);
        if (status) qs.set("status", status);
        if (search) qs.set("search", search);

        const res = await fetch(`/api/logs?${qs.toString()}`, { signal: controller.signal });
        const json: LogsResponse = await res.json();

        if (!res.ok || !json.success) {
          throw new Error(json.message || "Gagal mengambil audit logs.");
        }

        setLogs(json.data);
        setPagination(json.pagination);
        setStats(json.stats);
        setExpanded(null);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setError((e as Error).message || "Terjadi kesalahan.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [page, limit, action, role, status, search, reloadKey]);

  const hasFilter = Boolean(action || role || status || searchInput);
  const from = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const to = Math.min(pagination.page * pagination.limit, pagination.total);

  const selectCls =
    "h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20";

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 sm:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Audit logs</h1>
            <p className="mt-1 text-sm text-stone-600">
              Riwayat login, logout, dan akses halaman oleh pengguna.
            </p>
          </div>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="h-10 rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          >
            Muat ulang
          </button>
        </header>

        {/* Stats */}
        <section
          aria-label="Ringkasan"
          className="mb-6 grid grid-cols-1 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          {[
            { label: "Total aktivitas", value: stats.total, tone: "text-stone-900" },
            { label: "Berhasil", value: stats.success, tone: "text-emerald-700" },
            { label: "Gagal", value: stats.failed, tone: "text-rose-700" },
          ].map((s) => (
            <div key={s.label} className="px-5 py-4">
              <p className="text-sm text-stone-600">{s.label}</p>
              <p className={`mt-1 text-3xl font-semibold tabular-nums ${s.tone}`}>{nf.format(s.value)}</p>
            </div>
          ))}
        </section>

        {/* Filters */}
        <section aria-label="Filter" className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari ID pengguna, ID entitas, atau deskripsi"
              aria-label="Cari log"
              className="h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm placeholder:text-stone-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
            />
          </div>
          <select value={action} onChange={(e) => setAction(e.target.value)} className={selectCls} aria-label="Filter aksi">
            <option value="">Semua aksi</option>
            <option value="LOGIN">Login</option>
            <option value="LOGOUT">Logout</option>
            <option value="PAGE_ACCESS">Akses halaman</option>
          </select>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={selectCls} aria-label="Filter role">
            <option value="">Semua role</option>
            <option value="POKJA">POKJA</option>
            <option value="GURU">GURU</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="SUCCESS">Berhasil</option>
            <option value="FAILED">Gagal</option>
          </select>
          {hasFilter && (
            <button
              onClick={() => {
                setAction("");
                setRole("");
                setStatus("");
                setSearchInput("");
              }}
              className="h-10 px-2 text-sm font-medium text-indigo-700 hover:underline"
            >
              Hapus filter
            </button>
          )}
        </section>

        {/* Table */}
        <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          {error ? (
            <div className="px-6 py-14 text-center" role="alert">
              <p className="font-medium text-rose-800">Audit logs tidak bisa dimuat</p>
              <p className="mt-1 text-sm text-stone-600">{error}</p>
              <button
                onClick={() => setReloadKey((k) => k + 1)}
                className="mt-4 h-10 rounded-lg bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-700"
              >
                Coba lagi
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <tr>
                    <th className="w-10 px-4 py-3" aria-label="Detail" />
                    <th className="px-4 py-3 font-medium">Waktu</th>
                    <th className="px-4 py-3 font-medium">Pengguna</th>
                    <th className="px-4 py-3 font-medium">Aksi</th>
                    <th className="px-4 py-3 font-medium">Entitas</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {loading &&
                    Array.from({ length: Math.min(limit, 8) }).map((_, i) => (
                      <tr key={`sk-${i}`}>
                        <td colSpan={7} className="px-4 py-4">
                          <div className="h-4 w-full animate-pulse rounded bg-stone-100" />
                        </td>
                      </tr>
                    ))}

                  {!loading && logs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center">
                        <p className="font-medium">
                          {hasFilter ? "Tidak ada log yang cocok" : "Belum ada aktivitas tercatat"}
                        </p>
                        <p className="mt-1 text-stone-600">
                          {hasFilter
                            ? "Ubah atau hapus filter untuk melihat lebih banyak log."
                            : "Aktivitas login dan akses halaman akan muncul di sini."}
                        </p>
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    logs.map((log) => {
                      const { date, time } = formatDate(log.created_at);
                      const open = expanded === log.id;
                      const oldV = toPretty(log.old_values);
                      const newV = toPretty(log.new_values);
                      return (
                        <Fragment key={log.id}>
                          <tr className={open ? "bg-indigo-50/40" : "hover:bg-stone-50"}>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => setExpanded(open ? null : log.id)}
                                aria-expanded={open}
                                aria-label={open ? "Tutup detail" : "Lihat detail"}
                                className="flex h-6 w-6 items-center justify-center rounded text-stone-500 hover:bg-stone-200 focus:outline-none focus:ring-2 focus:ring-indigo-600/40"
                              >
                                <svg
                                  viewBox="0 0 20 20"
                                  className={`h-4 w-4 transition-transform ${open ? "rotate-90" : ""}`}
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <path d="M7 4l6 6-6 6V4z" />
                                </svg>
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="tabular-nums">{date}</div>
                              <div className="text-xs tabular-nums text-stone-500">{time}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <RoleBadge role={log.actor_role} />
                              </div>
                              <div className="mt-1 max-w-[180px] truncate text-xs text-stone-500" title={log.actor_id ?? ""}>
                                {log.actor_id ?? "Tidak diketahui"}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-medium">{ACTION_LABEL[log.action] ?? log.action}</td>
                            <td className="px-4 py-3">
                              <div>{log.entity_type ?? "-"}</div>
                              {log.entity_id && (
                                <div className="max-w-[200px] truncate text-xs text-stone-500" title={log.entity_id}>
                                  {log.entity_id}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={log.status} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-stone-600">
                              {log.ip_address ?? "-"}
                            </td>
                          </tr>

                          {open && (
                            <tr className="bg-indigo-50/40">
                              <td />
                              <td colSpan={6} className="px-4 pb-5 pt-1">
                                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                                  <div className="sm:col-span-2">
                                    <dt className="text-stone-500">Deskripsi</dt>
                                    <dd className="mt-0.5">{log.description || "-"}</dd>
                                  </div>
                                  <div className="sm:col-span-2">
                                    <dt className="text-stone-500">User agent</dt>
                                    <dd className="mt-0.5 break-words text-stone-700">{log.user_agent || "-"}</dd>
                                  </div>
                                  <div>
                                    <dt className="text-stone-500">Nilai sebelum</dt>
                                    <dd className="mt-1">
                                      {oldV ? (
                                        <pre className="max-h-48 overflow-auto rounded-lg border border-stone-200 bg-white p-3 text-xs">
                                          {oldV}
                                        </pre>
                                      ) : (
                                        "-"
                                      )}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-stone-500">Nilai sesudah</dt>
                                    <dd className="mt-1">
                                      {newV ? (
                                        <pre className="max-h-48 overflow-auto rounded-lg border border-stone-200 bg-white p-3 text-xs">
                                          {newV}
                                        </pre>
                                      ) : (
                                        "-"
                                      )}
                                    </dd>
                                  </div>
                                </dl>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {!error && (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-4 py-3 text-sm text-stone-600">
              <p className="tabular-nums">
                {pagination.total === 0
                  ? "0 log"
                  : `Menampilkan ${nf.format(from)}–${nf.format(to)} dari ${nf.format(pagination.total)} log`}
              </p>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2">
                  Per halaman
                  <select
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="h-9 rounded-lg border border-stone-300 bg-white px-2 text-sm"
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || loading}
                  className="h-9 rounded-lg border border-stone-300 bg-white px-3 font-medium text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <span className="tabular-nums">
                  {pagination.page} / {Math.max(1, pagination.totalPages)}
                </span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= pagination.totalPages || loading}
                  className="h-9 rounded-lg border border-stone-300 bg-white px-3 font-medium text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </footer>
          )}
        </section>
      </div>
    </main>
  );
}