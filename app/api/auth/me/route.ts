import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";

export const runtime = "nodejs";

function errorId() {
  return Math.random().toString(16).slice(2, 10);
}

export async function GET(req: NextRequest) {
  const eid = errorId();

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error(`[ME ${eid}] JWT_SECRET missing`);
      return NextResponse.json(
        { ok: false, error: "Server misconfigured", errorId: eid },
        { status: 500 }
      );
    }

    const token = req.cookies.get("auth_token")?.value;
    if (!token) {
      return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    }

    let payload: any;
    try {
      payload = jwt.verify(token, secret);
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid or expired token" }, { status: 401 });
    }

    const user = {
      id: payload?.id,
      email: payload?.email,
      role: payload?.role,
    };

    if (!user.id || !user.email || !user.role) {
      return NextResponse.json({ ok: false, error: "Invalid token payload" }, { status: 401 });
    }

    return NextResponse.json({ ok: true, user });
  } catch (err: any) {
    console.error(`[ME ${eid}] ME_FATAL`, err);
    return NextResponse.json({ ok: false, error: "Server error", errorId: eid }, { status: 500 });
  }
}

export async function POST() {
  return NextResponse.json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
}
