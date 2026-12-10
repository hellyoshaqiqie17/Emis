import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import {
  type AccessActor,
  canAccess,
  decodeAllowedPathsMask,
  homeForActor,
} from "@/lib/nav";

// Public routes accessible without login
const PUBLIC_EXACT = new Set([
  "/",
  "/lembaga",
  "/spmb",
  "/hubungi-kami",
  "/api/auth/clear-session",
]);
const PUBLIC_PREFIXES = ["/profil", "/informasi", "/api/health"];

// Only bypass middleware for genuine static asset file extensions
const STATIC_ASSET_EXT =
  /\.(ico|svg|png|jpe?g|gif|webp|avif|css|js|mjs|map|woff2?|ttf|eot)$/i;

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

/**
 * Builds canonical redirect responses without blindly trusting untrusted X-Forwarded-Host headers.
 * Uses process.env.APP_URL when configured, otherwise passes request.nextUrl.origin so Next.js emits a
 * clean relative Location header preserving the caller's loopback/LAN/proxy origin.
 */
function buildRedirectResponse(
  request: NextRequest,
  pathname: string,
  query?: [string, string],
): NextResponse {
  const safePath =
    pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
  const configuredAppUrl = process.env.APP_URL?.trim();
  let origin = request.nextUrl.origin;
  if (configuredAppUrl) {
    try {
      origin = new URL(configuredAppUrl).origin;
    } catch {
      // Keep request.nextUrl.origin if APP_URL is malformed
    }
  }
  const url = new URL(safePath, origin);
  if (query) {
    url.searchParams.set(query[0], query[1]);
  }
  return NextResponse.redirect(url);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    STATIC_ASSET_EXT.test(pathname)
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  const actor: AccessActor | null = session
    ? {
        role: session.role,
        customRoleId: session.customRoleId ?? null,
        customAllowedPaths: session.customPermMask
          ? decodeAllowedPathsMask(session.customPermMask)
          : null,
      }
    : null;

  if (pathname === "/login") {
    if (actor) {
      // Allow /login to clear invalid cookies via clear-session; valid JWT redirects home
      return buildRedirectResponse(request, homeForActor(actor));
    }
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Authenticated QR attendance JSON APIs enforce fine-grained RBAC inside each route handler
  if (pathname.startsWith("/api/qr-attendance/")) {
    if (!actor) {
      return NextResponse.json(
        { ok: false, message: "Sesi login diperlukan." },
        { status: 401 },
      );
    }
    return NextResponse.next();
  }

  if (!actor) {
    return buildRedirectResponse(request, "/login", ["next", pathname]);
  }

  if (!canAccess(actor, pathname)) {
    return buildRedirectResponse(request, homeForActor(actor), ["denied", "1"]);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
