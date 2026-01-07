import { NextResponse } from "next/server";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

export const runtime = "nodejs";
neonConfig.webSocketConstructor = ws as any;

function j(status: number, body: any) {
  return NextResponse.json(body, { status });
}

async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const expected = process.env.ADMIN_BOOTSTRAP_KEY || "";
  const got = req.headers.get("x-admin-bootstrap-key") || "";

  if (!expected) {
    return j(500, { ok: false, error: "ADMIN_BOOTSTRAP_KEY is not set" });
  }
  if (!got || got !== expected) {
    return j(401, {
      ok: false,
      error: "Unauthorized. Missing/invalid x-admin-bootstrap-key header.",
    });
  }

  const body = await readJson(req);
  const email = String(body?.email || "").trim().toLowerCase();
  const newPassword = String(body?.newPassword || "");

  if (!email) return j(400, { ok: false, error: "Missing email" });
  if (!newPassword || newPassword.length < 6) {
    return j(400, { ok: false, error: "newPassword must be at least 6 chars" });
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return j(500, { ok: false, error: "DATABASE_URL not set" });

  const bcrypt = await import("bcryptjs");
  const hash = await bcrypt.hash(newPassword, 10);

  const pool = new Pool({ connectionString: dbUrl });

  try {
    const attempts = [
      { table: "users", col: "password_hash" },
      { table: "users", col: "password" },
      { table: "app_users", col: "password_hash" },
      { table: "app_users", col: "password" },
    ];

    let updated = false;

    for (const a of attempts) {
      try {
        const r = await pool.query(
          `UPDATE ${a.table}
           SET ${a.col} = $1
           WHERE LOWER(email) = $2
           RETURNING email`,
          [hash, email]
        );
        if (r.rowCount > 0) {
          updated = true;
          break;
        }
      } catch {
        // ignore and try next
      }
    }

    if (!updated) {
      return j(404, {
        ok: false,
        error:
          "User not found or schema mismatch. If this happens, we will add a 'create user' admin endpoint next.",
      });
    }

    return j(200, { ok: true, message: `Password reset OK for ${email}` });
  } catch (e: any) {
    return j(500, { ok: false, error: e?.message || "Server error" });
  } finally {
    try {
      await pool.end();
    } catch {}
  }
}

export async function GET() {
  return j(405, { ok: false, error: "Method Not Allowed" });
}
