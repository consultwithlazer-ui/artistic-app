import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

function clearAuthCookie(res: NextResponse) {
  // Primary auth cookie
  res.cookies.set("auth_token", "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  // Legacy/extra names (harmless if not present)
  res.cookies.set("token", "", { path: "/", maxAge: 0 });
  res.cookies.set("authToken", "", { path: "/", maxAge: 0 });

  return res;
}

function redirectToLogin(req: NextRequest) {
  // Absolute URL required for redirect()
  const url = new URL("/login", req.url);
  const res = NextResponse.redirect(url, { status: 303 });
  return clearAuthCookie(res);
}

// Manual logout uses POST (your <form method="POST">)
export async function POST(req: NextRequest) {
  return redirectToLogin(req);
}

// Some clients hit GET; keep supported, also redirect
export async function GET(req: NextRequest) {
  return redirectToLogin(req);
}
