import { NextRequest, NextResponse } from "next/server";

function readJwtPayload(token: string): any | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;

    const payload = parts[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(parts[1].length / 4) * 4, "=");

    const json = Buffer.from(payload, "base64").toString("utf8");
    const obj = JSON.parse(json);
    return obj && typeof obj === "object" ? obj : null;
  } catch {
    return null;
  }
}

function getRoleFromToken(token: string | undefined): "GM" | "SM" | null {
  if (!token) return null;
  const payload = readJwtPayload(token);

  const role = payload?.role ?? payload?.user_role ?? payload?.submitted_by_role;
  if (role === "GM") return "GM";
  if (role === "SM") return "SM";
  return null;
}

function isPublicPath(pathname: string) {
  if (pathname.startsWith("/_next")) return true;
  if (pathname === "/favicon.ico") return true;
  if (pathname === "/robots.txt") return true;
  if (pathname.startsWith("/sitemap")) return true;

  // Login + auth must be reachable
  if (pathname === "/login") return true;
  if (pathname.startsWith("/api/auth/")) return true;

  return false;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isPublicPath(pathname)) return NextResponse.next();

  const token = req.cookies.get("auth_token")?.value;
  const role = getRoleFromToken(token);

  // Not logged in => go login
  if (!token || !role) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // GM-only pages (block SM)
  const isGmPage =
    pathname === "/gm" ||
    pathname.startsWith("/gm/") ||
    pathname === "/reports" ||
    pathname.startsWith("/reports/");

  if (role === "SM" && isGmPage) {
    const url = req.nextUrl.clone();
    url.pathname = "/sm";
    url.searchParams.set("e", "no_gm_access");
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
