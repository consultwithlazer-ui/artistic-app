import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

export const runtime = "nodejs";
neonConfig.webSocketConstructor = ws as any;

type LoginBody = {
  email?: string;
  password?: string;
};

function errorId() {
  return Math.random().toString(16).slice(2, 10);
}

let pool: Pool | null = null;

function getPool() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return { error: "DATABASE_URL missing" };

  const url = raw.trim();

  if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) {
    return { error: "DATABASE_URL must start with postgres:// or postgresql://" };
  }

  if (!pool) {
    pool = new Pool({ connectionString: url });
  }

  return { pool };
}

export async function POST(req: NextRequest) {
  const eid = errorId();

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error(`[LOGIN ${eid}] JWT_SECRET missing`);
      return NextResponse.json(
        { ok: false, error: "Server misconfigured", errorId: eid },
        { status: 500 }
      );
    }

    const poolResult = getPool();
    if ("error" in poolResult) {
      console.error(`[LOGIN ${eid}] ${poolResult.error}`);
      return NextResponse.json(
        { ok: false, error: "Database misconfigured", errorId: eid },
        { status: 500 }
      );
    }

    const bodyText = await req.text();
    if (!bodyText || bodyText.trim() === "") {
      return NextResponse.json({ ok: false, error: "Empty request body" }, { status: 400 });
    }

    let body: LoginBody;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
    }

    const email = body.email?.trim().toLowerCase();
    const password = body.password;

    if (!email || !password) {
      return NextResponse.json({ ok: false, error: "Email and password required" }, { status: 400 });
    }

    const client = await poolResult.pool.connect();
    try {
      // Expecting: users.password_hash (bcrypt)
      const result = await client.query(
        `SELECT id, email, role, password_hash
         FROM users
         WHERE lower(email) = $1
         LIMIT 1`,
        [email]
      );

      if (result.rowCount === 0) {
        return NextResponse.json({ ok: false, error: "Invalid credentials" }, { status: 401 });
      }

      const user = result.rows[0] as {
        id: string;
        email: string;
        role: string;
        password_hash?: string | null;
      };

      if (!user.password_hash) {
        console.error(`[LOGIN ${eid}] users.password_hash missing/null for ${email}`);
        return NextResponse.json(
          {
            ok: false,
            error: "User has no password set",
            errorId: eid,
          },
          { status: 500 }
        );
      }

      const ok = await bcrypt.compare(password, user.password_hash);
      if (!ok) {
        return NextResponse.json({ ok: false, error: "Invalid credentials" }, { status: 401 });
      }

      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        secret,
        { expiresIn: "7d" }
      );

      const res = NextResponse.json({
        ok: true,
        user: { id: user.id, email: user.email, role: user.role },
      });

      res.cookies.set("auth_token", token, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
      });

      return res;
    } catch (err: any) {
      // If password_hash column doesn't exist yet, Neon will throw a Postgres error.
      console.error(`[LOGIN ${eid}] LOGIN_QUERY_ERROR`, err);
      return NextResponse.json(
        { ok: false, error: "Server error", errorId: eid },
        { status: 500 }
      );
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error(`[LOGIN ${eid}] LOGIN_FATAL`, err);
    return NextResponse.json({ ok: false, error: "Server error", errorId: eid }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
}
