"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Home,
  ClipboardList,
  Files,
  UserRound,
  BookOpen,
  School,
  Users,
  ChartNoAxesCombined,
  SlidersHorizontal,
  LogOut,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type SidebarProps = {
  activePage: string;
  onNavigate: (label: string) => void;
  onAction?: (label: string) => void;
  onLogout?: () => void;
  isLoggingOut?: boolean;
  userName: string;
  userRole: string;
};

type MenuItem = { label: string; icon: LucideIcon };
type MenuGroup = { title?: string; adminOnly?: boolean; items: MenuItem[] };

// Menu yang belum ada di sini tetap ditangani onNavigate (AppShell)
const routes: Record<string, string> = {
  Beranda: "/dashboard",
  Ujian: "/ujian",
  "Bank Soal": "/bank-soal",
  "Hasil Ujian": "/hasil-ujian",
  "Mata Pelajaran": "/data-master?tab=mapel",
  "Kelas & Jurusan": "/data-master?tab=kelas",
  "Manajemen Akun": "/pengguna",
};

const menuGroups: MenuGroup[] = [
  { items: [{ label: "Beranda", icon: Home }] },
  {
    title: "Ujian",
    items: [
      { label: "Ujian", icon: ClipboardList },
      { label: "Bank Soal", icon: Files },
      { label: "Hasil Ujian", icon: ChartNoAxesCombined },
    ],
  },
  {
    title: "Data Master",
    adminOnly: true,
    items: [
      { label: "Mata Pelajaran", icon: BookOpen },
      { label: "Kelas & Jurusan", icon: School },
    ],
  },
  {
    title: "Administrasi",
    adminOnly: true,
    items: [{ label: "Manajemen Akun", icon: Users }],
  },
  {
    title: "Akun",
    items: [
      // "Profil" bisa dihapus setelah menu profil di Topbar tersedia
      { label: "Profil", icon: UserRound },
      { label: "Pengaturan", icon: SlidersHorizontal },
    ],
  },
];

export default function Sidebar(props: SidebarProps) {
  return (
    <Suspense fallback={null}>
      <SidebarContent {...props} />
    </Suspense>
  );
}

function SidebarContent({
  activePage,
  onNavigate,
  onLogout,
  isLoggingOut = false,
  userRole,
}: SidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");

  // Hanya menyembunyikan menu. Hak akses tetap harus dijaga di server / RLS Supabase.
  const isAdmin = userRole.toUpperCase().includes("POKJA");

  return (
    <aside className="hidden lg:flex w-[250px] shrink-0 bg-white border-r border-slate-100 flex-col fixed inset-y-0 left-0 z-30">

      {/* LOGO */}
      <div className="h-[88px] shrink-0 bg-[#15395D] text-white flex items-center px-7 gap-3 border-b border-white/10">
        <ShieldCheck size={32} strokeWidth={1.8} />
        <span className="text-xl font-bold tracking-tight">
          SIMPLE-CBT
        </span>
      </div>

      {/* NAVIGATION */}
      <nav className="px-5 py-6 flex-1 overflow-y-auto space-y-6">
        {menuGroups
          .filter((group) => !group.adminOnly || isAdmin)
          .map((group) => (
            <div key={group.title ?? "utama"}>
              {group.title && (
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
                  {group.title}
                </p>
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const href = routes[item.label];
                  const [hrefPath, hrefQuery] = (href ?? "").split("?");
                  // Halaman /import termasuk bagian Bank Soal
                  const currentPath = pathname.startsWith("/import") ? "/bank-soal" : pathname;
                  const active = href
                    ? hrefQuery
                      ? currentPath === hrefPath &&
                        (currentTab
                          ? `tab=${currentTab}` === hrefQuery
                          : hrefQuery === "tab=mapel")
                      : currentPath === hrefPath || currentPath.startsWith(`${hrefPath}/`)
                    : activePage === item.label;

                  return (
                    <button
                      key={item.label}
                      onClick={() => (href ? router.push(href) : onNavigate(item.label))}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition ${
                        active
                          ? "bg-[#EAF2FC] text-[#15395D]"
                          : "text-slate-500 hover:bg-slate-50 hover:text-[#15395D]"
                      }`}
                    >
                      <Icon size={19} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </nav>

      {/* LOGOUT */}
      <div className="p-5 border-t border-slate-100">
        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <LogOut size={19} />
          {isLoggingOut ? "Keluar..." : "Keluar"}
        </button>
      </div>

    </aside>
  );
}