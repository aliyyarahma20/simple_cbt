
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api";
import {
  ShieldCheck,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";

type LoginResponse = {
  success: boolean;
  message: string;
  data: {
    user: {
      id: string;
      full_name: string;
      email: string;
      role: "POKJA" | "GURU";
    };
  };
};

export default function LoginPage() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);

  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setErrorMessage("");

    try {
      setIsLoading(true);

      const result = await apiRequest<LoginResponse>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            email: identity.trim(),
            password,
          }),
        }
      );

      if (result.data.user.role === "POKJA") {
        router.push("/dashboard");
      } else if (result.data.user.role === "GURU") {
        router.push("/dashboard");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat login."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F5F8FC] flex items-center justify-center px-4 py-8 sm:px-6 lg:px-10 lg:py-12">

      {/* MAIN CONTAINER */}
      <div className="w-full max-w-[1100px] grid grid-cols-1 md:grid-cols-2 bg-white rounded-[28px] md:rounded-[32px] overflow-hidden shadow-[0_15px_50px_rgba(21,57,93,0.08)]">

        {/* LEFT PANEL - BRANDING */}
        <section className="relative bg-[#15395D] text-white text-center flex flex-col items-center justify-center px-6 pt-10 pb-28 md:py-16 md:px-10 md:min-h-[650px]">

          {/* Logo */}
          <div className="flex items-center justify-center gap-2">
            <ShieldCheck size={32} strokeWidth={1.8} />

            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
              SIMPLE-CBT
            </h1>
          </div>

          {/* Accent */}
          <div className="w-8 h-[3px] bg-[#F59E42] rounded-full mt-7 mb-5" />

          {/* Greeting */}
          <h2 className="text-2xl md:text-3xl lg:text-[34px] font-bold">
            Selamat Datang!
          </h2>

          <p className="text-sm md:text-base text-blue-100 mt-3 leading-relaxed max-w-[320px]">
            Masuk ke platform ujian online SMKN 2 Garut
          </p>

          {/* Desktop Additional Branding */}
          <div className="hidden md:block mt-14 max-w-[310px]">
            <div className="flex justify-center mb-5">
              <div className="w-20 h-20 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                <ShieldCheck size={44} strokeWidth={1.3} />
              </div>
            </div>

            <p className="text-sm text-blue-100 leading-relaxed">
              Sistem ujian berbasis komputer untuk mendukung
              pelaksanaan evaluasi pembelajaran yang lebih
              terstruktur dan aman.
            </p>
          </div>

          {/* Mobile Accent Decoration */}
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 hidden md:block">
            <div className="flex gap-2">
              <span className="w-2 h-2 rounded-full bg-white/80" />
              <span className="w-2 h-2 rounded-full bg-white/30" />
              <span className="w-2 h-2 rounded-full bg-white/30" />
            </div>
          </div>

        </section>

        {/* RIGHT PANEL - LOGIN FORM */}
        <section className="-mt-8 md:mt-0 relative bg-white rounded-t-[28px] md:rounded-none px-6 py-8 sm:px-10 md:px-10 lg:px-14 md:flex md:flex-col md:justify-center">

          <div className="w-full max-w-[390px] mx-auto">

            {/* Form Heading */}
            <div className="mb-7">
              <h2 className="text-xl md:text-2xl font-bold text-[#15395D]">
                Masuk ke Akun
              </h2>

              <p className="text-sm text-slate-400 mt-2">
                Khusus guru dan POKJA. Siswa masuk lewat link ujian.
              </p>
            </div>

            <form onSubmit={handleSubmit}>

              <div>

                  {/* EMAIL */}
                  <div className="mb-5">

                    <label className="block text-sm font-semibold text-[#15395D] mb-2">
                      Email
                    </label>

                    <div className="relative">

                      <UserRound
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                      />

                      <input
                        type="email"
                        required
                        value={identity}
                        onChange={(e) => setIdentity(e.target.value)}
                        placeholder="Masukkan email Anda"
                        autoComplete="username"
                        className="w-full h-[54px] pl-11 pr-4 rounded-xl border border-slate-200 bg-[#F8FAFD] text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-[#15395D] focus:ring-2 focus:ring-blue-100 transition"
                      />

                    </div>
                  </div>

                  {/* PASSWORD */}
                  <div className="mb-4">

                    <label className="block text-sm font-semibold text-[#15395D] mb-2">
                      Kata Sandi
                    </label>

                    <div className="relative">

                      <LockKeyhole
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                      />

                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        autoComplete="current-password"
                        className="w-full h-[54px] pl-11 pr-12 rounded-xl border border-slate-200 bg-[#F8FAFD] text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-[#15395D] focus:ring-2 focus:ring-blue-100 transition"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={
                          showPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#15395D] transition"
                      >
                        {showPassword ? (
                          <EyeOff size={19} />
                        ) : (
                          <Eye size={19} />
                        )}
                      </button>

                    </div>
                  </div>

                  {/* FORGOT PASSWORD */}
                  <div className="flex justify-end mb-7">
                    <button
                      type="button"
                      onClick={() =>
                        alert("Silakan hubungi Admin Sekolah untuk bantuan kata sandi.")
                      }
                      className="text-sm font-medium text-blue-600 hover:underline"
                    >
                      Lupa Kata Sandi?
                    </button>
                  </div>

                </div>

              {/* ERROR MESSAGE */}
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600"
                >
                  {errorMessage}
                </div>
              )}

              {/* SUBMIT BUTTON */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-[54px] bg-[#15395D] hover:bg-[#102E4C] active:scale-[0.99] text-white font-semibold rounded-xl transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? "Memproses..." : "Masuk"}
              </button>

            </form>

            {/* FOOTER */}
            <footer className="text-center mt-8 text-sm">

              <p className="text-slate-400 mb-1">
                Butuh bantuan?
              </p>

              <button
                type="button"
                onClick={() =>
                  alert("Silakan hubungi Admin Sekolah.")
                }
                className="text-[#15395D] font-medium underline underline-offset-2 hover:text-blue-700"
              >
                Hubungi Admin Sekolah
              </button>

            </footer>

          </div>

        </section>

      </div>

    </main>
  );
}
