import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const runtime = "nodejs"; // IMPORTANT: ensures crypto works

const COOKIE_NAME = "artistic_session";

const USERNAME = process.env.ARTISTIC_ADMIN_USER || "admin";
const PASSWORD = process.env.ARTISTIC_ADMIN_PASS || "admin123";
const SECRET = process.env.ARTISTIC_AUTH_SECRET || "dev-secret-change-me";

function base64url(input: Buffer | string) {
  const b = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return b
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function sign(data: string) {
  return base64url(crypto.createHmac("sha256", SECRET).update(data).digest());
}

function makeToken(username: string, role: "GM" | "SM") {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payloadObj = { u: username, r: role, exp };
  const payload = base64url(JSON.stringify(payloadObj));
  const sig = sign(payload);
  return `${payload}.${sig}`;
}

// So visiting in browser works (GET)
export async function GET() {
  return NextResponse.json({
    ok: true,
    message:
      "Login endpoint is alive. Use POST with JSON { username, password } to login.",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "").trim();
    const password = String(body?.password || "").trim();

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: "Missing username or password." },
        { status: 400 }
      );
    }

    if (username !== USERNAME || password !== PASSWORD) {
      return NextResponse.json(
        { ok: false, error: "Invalid username or password." },
        { status: 401 }
      );
    }

    const token = makeToken(username, "GM");

    const res = NextResponse.json({ ok: true });

    res.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: false, // local dev (Vercel prod we'll switch to true)
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Login failed" },
      { status: 500 }
    );
  }
}
