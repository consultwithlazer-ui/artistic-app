import { NextRequest, NextResponse } from "next/server";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import jwt from "jsonwebtoken";

export const runtime = "nodejs";
neonConfig.webSocketConstructor = ws as any;

type JwtPayload = {
  id?: string;
  email?: string;
  role?: string;
  iat?: number;
  exp?: number;
};

type GpsPayload = {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  capturedAtIso: string;
  address?: string;
  mapsUrl?: string;
};

function isValidIsoDateString(v: unknown) {
  return typeof v === "string" && !Number.isNaN(Date.parse(v));
}

function isUuid(v: unknown) {
  if (typeof v !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

function normalizeGps(input: any): GpsPayload | null {
  if (!input || typeof input !== "object") return null;
  const { lat, lng, accuracyMeters, capturedAtIso, address, mapsUrl } = input;

  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!isValidIsoDateString(capturedAtIso)) return null;

  const out: GpsPayload = { lat, lng, capturedAtIso };
  if (typeof accuracyMeters === "number") out.accuracyMeters = accuracyMeters;
  if (typeof address === "string" && address.trim()) out.address = address.trim();
  if (typeof mapsUrl === "string" && mapsUrl.trim()) out.mapsUrl = mapsUrl.trim();
  return out;
}

function rowToApi(row: any) {
  return {
    id: row.id,
    created_at: row.created_at,
    updated_at: row.updated_at,

    job_name: row.job_name,
    report_date: row.report_date,
    submitted_by: row.submitted_by,
    submitted_by_role: row.submitted_by_role,
    submitted_by_user_id: row.submitted_by_user_id ?? null,
    notes: row.notes,

    gps: row.gps ?? null,
    photos: row.photos ?? null,
    checklist: row.checklist ?? [],
    concerns: row.concerns ?? [],

    status: row.status,
    gm_review: row.gm_review ?? {},
  };
}

function errorDetails(err: any) {
  const message =
    (typeof err?.message === "string" && err.message) ||
    (typeof err?.toString === "function" ? err.toString() : "") ||
    "Unknown error";

  const details: any = {
    message,
    name: err?.name,
    code: err?.code,
    detail: err?.detail,
    hint: err?.hint,
    where: err?.where,
  };

  if (process.env.NODE_ENV !== "production") details.stack = err?.stack;
  return details;
}

// --- Reverse geocode (server-side) ---
async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?` +
      `format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "artistic-app/1.0 (reports reverse geocode)",
      },
      signal: controller.signal,
    });

    if (!res.ok) return null;

    const data = (await res.json().catch(() => null)) as any;
    const displayName = data?.display_name ? String(data.display_name) : null;
    return displayName && displayName.trim() ? displayName.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeRoleToLower(role: string) {
  const r = role.trim().toLowerCase();
  if (r === "sm") return "sm";
  if (r === "gm") return "gm";
  return r;
}

function readSessionFromRequest(req: NextRequest): { userId: string; role: string } | null {
  // Match login + /me: cookie name auth_token, secret JWT_SECRET, payload { id, role }
  const token = req.cookies.get("auth_token")?.value;
  if (!token) return null;

  const secret = process.env.JWT_SECRET;
  if (!secret) return null;

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    const userId = typeof decoded?.id === "string" ? decoded.id : "";
    const roleRaw = typeof decoded?.role === "string" ? decoded.role : "";
    const role = roleRaw ? normalizeRoleToLower(roleRaw) : "";
    if (!userId || !role) return null;
    return { userId, role };
  } catch {
    return null;
  }
}

/**
 * DB Pool
 */
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

/**
 * GET /api/reports
 * role-based filtering
 * - SM sees only their own reports
 * - GM sees only reports from SMs assigned to him (gm_sm_assignments)
 */
export async function GET(req: NextRequest) {
  try {
    const session = readSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Not logged in" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);

    const status = searchParams.get("status");
    const submittedByRole = searchParams.get("submitted_by_role");
    const jobName = searchParams.get("job_name");

    const where: string[] = [];
    const values: any[] = [];
    let i = 1;

    // ✅ Access control FIRST (role normalized)
    if (session.role === "sm") {
      where.push(`submitted_by_user_id = $${i++}`);
      values.push(session.userId);
    } else if (session.role === "gm") {
      where.push(
        `submitted_by_user_id in (select sm_id from gm_sm_assignments where gm_id = $${i++})`
      );
      values.push(session.userId);
    } else {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    // Optional filters
    if (status) {
      where.push(`status = $${i++}`);
      values.push(status);
    }
    if (submittedByRole) {
      where.push(`submitted_by_role = $${i++}`);
      values.push(submittedByRole);
    }
    if (jobName) {
      where.push(`job_name ILIKE $${i++}`);
      values.push(`%${jobName}%`);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const sqlText = `
      SELECT *
      FROM reports
      ${whereSql}
      ORDER BY report_date DESC, created_at DESC
      LIMIT 500
    `;

    const { rows } = await pool.query(sqlText, values);
    return NextResponse.json({ ok: true, reports: rows.map(rowToApi) });
  } catch (err: any) {
    const details = errorDetails(err);
    console.error("[GET /api/reports] ERROR:", details);
    return NextResponse.json({ ok: false, error: details.message, details }, { status: 500 });
  }
}

/**
 * POST /api/reports
 * Requires SM login and stores submitted_by_user_id from JWT
 */
export async function POST(req: NextRequest) {
  try {
    const session = readSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Not logged in" }, { status: 401 });
    }
    if (session.role !== "sm") {
      return NextResponse.json(
        { ok: false, error: "Only Site Managers can submit reports" },
        { status: 403 }
      );
    }

    const body = await req.json();

    const jobNameRaw =
      typeof body.jobName === "string"
        ? body.jobName
        : typeof body.job_name === "string"
          ? body.job_name
          : "";
    const jobName = jobNameRaw.trim();

    const notes = typeof body.notes === "string" ? body.notes : "";

    const reportDate = body.reportDate ?? body.report_date;

    const submittedByRaw =
      typeof body.submittedBy === "string"
        ? body.submittedBy
        : typeof body.submitted_by === "string"
          ? body.submitted_by
          : "";
    let submittedBy =
      typeof submittedByRaw === "string" && submittedByRaw.trim() ? submittedByRaw.trim() : null;

    const submittedByRole = "sm";

    if (!jobName) {
      return NextResponse.json({ ok: false, error: "jobName is required" }, { status: 400 });
    }

    if (!isValidIsoDateString(reportDate)) {
      return NextResponse.json(
        { ok: false, error: "reportDate must be a valid ISO date string" },
        { status: 400 }
      );
    }

    let gps = normalizeGps(body.gps);
    if (body.gps != null && gps == null) {
      return NextResponse.json(
        { ok: false, error: "gps is invalid. Expected {lat,lng,capturedAtIso,...}" },
        { status: 400 }
      );
    }

    if (gps && (!gps.address || !gps.address.trim())) {
      const addr = await reverseGeocodeNominatim(gps.lat, gps.lng);
      if (addr) {
        gps = { ...gps, address: addr };
      }
    }

    const photos = body.photos ?? null;
    const checklist = Array.isArray(body.checklist) ? body.checklist : [];
    const concerns = Array.isArray(body.concerns) ? body.concerns : [];

    const status =
      typeof body.status === "string" && body.status.trim() ? body.status.trim() : "submitted";

    const gmReviewFromClient = body.gmReview ?? body.gm_review ?? null;
    const gmReviewToStore =
      gmReviewFromClient && typeof gmReviewFromClient === "object" ? gmReviewFromClient : {};

    // If submittedBy is still null, look up email from users table using session.userId
    if (!submittedBy) {
      try {
        const u = await pool.query(`select email from users where id = $1 limit 1`, [session.userId]);
        const email = u?.rows?.[0]?.email ? String(u.rows[0].email) : "";
        if (email.trim()) submittedBy = email.trim();
      } catch {
        // ignore
      }
    }

    const insertSql = `
      INSERT INTO reports (
        job_name,
        report_date,
        submitted_by,
        submitted_by_role,
        submitted_by_user_id,
        notes,
        gps,
        photos,
        checklist,
        concerns,
        status,
        gm_review
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6,
        $7::jsonb,
        $8::jsonb,
        $9::jsonb,
        $10::jsonb,
        $11,
        $12::jsonb
      )
      RETURNING *
    `;

    const values = [
      jobName,
      new Date(reportDate).toISOString(),
      submittedBy,
      submittedByRole,
      session.userId,
      notes,
      gps ? JSON.stringify(gps) : null,
      photos ? JSON.stringify(photos) : JSON.stringify(null),
      JSON.stringify(checklist),
      JSON.stringify(concerns),
      status,
      JSON.stringify(gmReviewToStore),
    ];

    const { rows } = await pool.query(insertSql, values);

    return NextResponse.json({
      ok: true,
      report: rowToApi(rows[0]),
    });
  } catch (err: any) {
    const details = errorDetails(err);
    console.error("[POST /api/reports] ERROR:", details);
    return NextResponse.json({ ok: false, error: details.message, details }, { status: 500 });
  }
}

/**
 * DELETE /api/reports?id=<uuid>
 * - Only SM can delete
 * - SM can delete ONLY their own reports (submitted_by_user_id must match JWT userId)
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = readSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Not logged in" }, { status: 401 });
    }
    if (session.role !== "sm") {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
    }
    if (!isUuid(id)) {
      return NextResponse.json({ ok: false, error: "Invalid report id" }, { status: 400 });
    }

    // Ownership check + delete in one statement
    const del = await pool.query(
      `DELETE FROM reports
       WHERE id = $1 AND submitted_by_user_id = $2
       RETURNING id`,
      [id, session.userId]
    );

    if (del.rowCount === 0) {
      // Could be: not found OR not owned by this SM
      // We keep message clear but safe.
      return NextResponse.json(
        { ok: false, error: "Not found or not allowed" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, deletedId: del.rows[0].id });
  } catch (err: any) {
    const details = errorDetails(err);
    console.error("[DELETE /api/reports] ERROR:", details);
    return NextResponse.json({ ok: false, error: details.message, details }, { status: 500 });
  }
}
