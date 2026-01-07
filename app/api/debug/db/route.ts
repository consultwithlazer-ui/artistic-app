import { NextResponse } from "next/server";
import { sql } from "@vercel/postgres";

export async function GET() {
  try {
    const now = await sql`select now() as now`;

    const tables = await sql`
      select
        to_regclass('public.users') as users_table,
        to_regclass('public.reports') as reports_table
    `;

    return NextResponse.json({
      ok: true,
      dbTime: now.rows[0]?.now ?? null,
      usersTable: tables.rows[0]?.users_table ?? null,
      reportsTable: tables.rows[0]?.reports_table ?? null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Database error" },
      { status: 500 }
    );
  }
}
