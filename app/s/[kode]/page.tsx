"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Clock3 } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { getSiswaSession, startSiswaSession } from "@/lib/siswa-session";

type Jadwal = {
  belumMulai?: boolean;
  subject: string;
  className: string;
  mulai: string;
  sisaDetik: number;
};

function formatSisa(total: number) {
  const hari = Math.floor(total / 86400);
  const jam = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return hari ? `${hari} hari ${jam}` : jam;
}

/** Pintu masuk siswa dari link ujian. */
export default function LinkUjianPage() {
  return (
    <Suspense>
      <BukaLink />
    </Suspense>
  );
}

function BukaLink() {
  const router = useRouter();
  const { kode } = useParams<{ kode: string }>();
  const [error, setError] = useState("");
  const [tunggu, setTunggu] = useState<Jadwal | null>(null);

  const [sisa, setSisa] = useState(0);

  // Hitung mundur memakai sisa detik dari server, bukan jam HP/laptop siswa.
  useEffect(() => {
    if (!tunggu) return;
    const target = Date.now() + tunggu.sisaDetik * 1000;
    const hitung = () => setSisa(Math.max(0, Math.ceil((target - Date.now()) / 1000)));
    hitung();
    const id = setInterval(hitung, 1000);
    return () => clearInterval(id);
  }, [tunggu]);

  useEffect(() => {
    const token = String(kode).toUpperCase();

    let timer: ReturnType<typeof setTimeout>;

    apiRequest<Jadwal>("/api/siswa/token", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then((data) => {
        if (data.belumMulai) {
          setTunggu(data);
          // Muat ulang otomatis saat jam mulai (dicek lagi paling lama tiap 1 menit).
          timer = setTimeout(() => window.location.reload(), Math.min(data.sisaDetik + 1, 60) * 1000);
          return;
        }
        const { className } = data;
        const sesi = getSiswaSession();
        // Lanjutkan sesi yang masih berjalan, selain itu mulai dari biodata.
        if (sesi?.token !== token || sesi.finishedAt) {
          startSiswaSession(token, className);
        }
        router.replace("/siswa/biodata");
      })
      .catch((err) => setError(err.message));

    return () => clearTimeout(timer);
  }, [kode, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F8FC] px-4">
      <div className="max-w-sm rounded-[24px] bg-white p-8 text-center shadow-sm">
        {tunggu ? (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF4E0] text-[#C77B12]">
              <Clock3 size={34} />
            </div>
            <h1 className="mt-5 text-xl font-bold text-[#15395D]">Ujian Belum Dimulai</h1>
            <p className="mt-2 text-sm text-slate-500">
              {tunggu.subject} - Kelas {tunggu.className}
            </p>
            <p className="mt-5 text-xs text-slate-400">Dimulai dalam</p>
            <p role="timer" className="mt-1 text-4xl font-bold tabular-nums text-[#15395D]">
              {formatSisa(sisa)}
            </p>
            <p className="mt-4 rounded-xl bg-[#F8FAFD] px-4 py-3 text-sm font-semibold text-[#15395D]">
              Mulai {tunggu.mulai} WIB
            </p>
            <p className="mt-4 text-xs text-slate-400">Biarkan halaman ini terbuka, nanti lanjut otomatis.</p>
          </>
        ) : error ? (
          <>
            <p role="alert" className="text-sm text-red-600">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-[#15395D] px-5 py-3 text-sm font-semibold text-white"
            >
              Coba Lagi
            </button>
          </>
        ) : (
          <p className="text-sm text-slate-500">Membuka ujian...</p>
        )}
      </div>
    </main>
  );
}
