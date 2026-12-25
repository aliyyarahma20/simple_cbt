
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit-log";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },

        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // Verifikasi session
  const {
    data: claimsData,
    error: claimsError,
  } = await supabase.auth.getClaims();

  const claims = claimsError
    ? null
    : claimsData?.claims ?? null;

  const pathname = request.nextUrl.pathname;

  // Halaman yang wajib membutuhkan autentikasi
  const protectedRoutes = [
    "/dashboard",
    "/ujian",
    "/profil",
    "/admin",
  ];

  const isProtectedRoute = protectedRoutes.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  );

  // Redirect jika belum login dan mengakses halaman protected
  if (!claims && isProtectedRoute) {
    const redirectUrl = new URL("/", request.url);
    const redirectResponse = NextResponse.redirect(redirectUrl);

    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });

    return redirectResponse;
  }

  // Hindari mencatat request prefetch Next.js
  const isPrefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("sec-purpose")?.includes("prefetch");

  // Catat akses halaman untuk pengguna yang sudah login
  if (claims && !isPrefetch) {
    const actorId =
      typeof claims.sub === "string" ? claims.sub : null;

    if (actorId) {
      // Ambil role pengguna dari tabel users
      const { data: profile } = await supabase
        .from("users")
        .select("role")
        .eq("id", actorId)
        .maybeSingle();

      await writeAuditLog({
        actorId,
        actorRole: profile?.role ?? null,
        action: "PAGE_ACCESS",
        status: "SUCCESS",
        entityType: "PAGE",
        entityId: pathname,
        description: `Pengguna mengakses halaman ${pathname}`,
        request,
      });
    }
  }

  return supabaseResponse;
}
