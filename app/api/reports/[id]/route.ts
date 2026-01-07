import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";

export const runtime = "nodejs";

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL env var in .env.local");
  return neon(url);
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

type PatchBody = {
  status?: "submitted" | "gm_reviewed" | "approved" | "rejected";
  gm_review?: {
    reviewed_by?: string;
    reviewed_at?: string; // ISO string
    notes?: string;
    rejection_reason?: string;
  };
};

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;

    if (!id || !isUuid(id)) {
      return NextResponse.json(
        { ok: false, error: "Invalid id" },
        { status: 400 }
      );
    }

    const sql = getSql();

    const rows = await sql`
      SELECT
        id,
        created_at,
        updated_at,
        job_name,
        report_date,
        submitted_by,
        submitted_by_role,
        notes,
        gps,
        photos,
        checklist,
        concerns,
        status,
        gm_review
      FROM reports
      WHERE id = ${id}
      LIMIT 1
    `;

    const report = rows?.[0] ?? null;

    if (!report) {
      return NextResponse.json(
        { ok: false, error: "Not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, report }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;

    if (!id || !isUuid(id)) {
      return NextResponse.json(
        { ok: false, error: "Invalid id" },
        { status: 400 }
      );
    }

    const body = (await req.json()) as Partial<PatchBody>;

    const nextStatus = body?.status;
    const allowed = ["submitted", "gm_reviewed", "approved", "rejected"] as const;

    if (nextStatus && !allowed.includes(nextStatus)) {
      return NextResponse.json(
        { ok: false, error: "Invalid status" },
        { status: 400 }
      );
    }

    // If rejecting, require a rejection reason (simple enforcement)
    const rejectionReason =
      body?.gm_review?.rejection_reason?.toString().trim() ?? "";

    if (nextStatus === "rejected" && !rejectionReason) {
      return NextResponse.json(
        { ok: false, error: "rejection_reason is required when status=rejected" },
        { status: 400 }
      );
    }

    const gmReviewObj = body?.gm_review ?? {};

    // We store gm_review as JSONB. Merge server-side:
    // new_gm_review = old_gm_review || provided_gm_review
    const gmReviewJson = JSON.stringify(gmReviewObj);

    const sql = getSql();

    const rows = await sql`
      UPDATE reports
      SET
        status = COALESCE(${nextStatus}, status),
        gm_review = COALESCE(gm_review, '{}'::jsonb) || ${gmReviewJson}::jsonb,
        updated_at = now()
      WHERE id = ${id}
      RETURNING
        id,
        created_at,
        updated_at,
        job_name,
        report_date,
        submitted_by,
        submitted_by_role,
        notes,
        gps,
        photos,
        checklist,
        concerns,
        status,
        gm_review
    `;

    const updated = rows?.[0] ?? null;

    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, report: updated }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
