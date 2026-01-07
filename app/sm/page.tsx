"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type MePayload = {
  ok?: boolean;
  user?: { id: string; role: string };
  id?: string;
  role?: string;
};

type ReportRow = {
  id: string;
  job_name: string | null;
  report_date: string | null;
  status: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function normalizeRole(v: any) {
  if (typeof v !== "string") return "";
  return v.trim().toLowerCase();
}

function fmtDate(v: any) {
  if (!v) return "—";
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
}

export default function SmPortalPage() {
  const router = useRouter();

  const [meStatus, setMeStatus] = useState<
    "loading" | "ok" | "unauthorized" | "forbidden" | "error"
  >("loading");
  const [meId, setMeId] = useState<string>("");
  const [meRole, setMeRole] = useState<string>("");

  const [reportsStatus, setReportsStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [err, setErr] = useState<string>("");

  // 1) Verify user is logged in and role is SM
  useEffect(() => {
    let cancelled = false;

    async function loadMe() {
      try {
        setMeStatus("loading");
        setErr("");

        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (cancelled) return;

        if (res.status === 401) {
          setMeStatus("unauthorized");
          router.replace("/login");
          return;
        }

        if (!res.ok) {
          setMeStatus("error");
          setErr(`/api/auth/me failed (HTTP ${res.status})`);
          return;
        }

        const data = (await res.json()) as MePayload;

        const id = data?.user?.id || data?.id || "";
        const roleRaw = data?.user?.role || data?.role || "";
        const role = normalizeRole(roleRaw);

        setMeId(id);
        setMeRole(role);

        if (role !== "sm") {
          setMeStatus("forbidden");
          // If GM accidentally lands here, send them to GM portal
          if (role === "gm") router.replace("/gm");
          return;
        }

        setMeStatus("ok");
      } catch (e: any) {
        if (cancelled) return;
        setMeStatus("error");
        setErr(e?.message ? String(e.message) : "Unknown error");
      }
    }

    loadMe();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 2) Load reports list (role-aware API already filters)
  useEffect(() => {
    if (meStatus !== "ok") return;

    let cancelled = false;

    async function loadReports() {
      try {
        setReportsStatus("loading");
        setErr("");

        const res = await fetch("/api/reports", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (cancelled) return;

        if (!res.ok) {
          setReportsStatus("error");
          setErr(`/api/reports failed (HTTP ${res.status})`);
          return;
        }

        const data = await res.json();

        // Accept shapes:
        // { ok: true, reports: [...] } OR { reports: [...] } OR [...]
        const list: ReportRow[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.reports)
          ? data.reports
          : [];

        setReports(list);
        setReportsStatus("ok");
      } catch (e: any) {
        if (cancelled) return;
        setReportsStatus("error");
        setErr(e?.message ? String(e.message) : "Unknown error");
      }
    }

    loadReports();
    return () => {
      cancelled = true;
    };
  }, [meStatus]);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">SM Portal</h1>
          <p className="text-sm text-gray-600">
            Logged in as: <span className="font-mono">{meId || "—"}</span> (
            {meRole || "—"})
          </p>
        </div>

        <div className="flex gap-2">
          {/* ✅ FIX: Create New Report must go to /reports/new */}
          <Link
            href="/reports/new"
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
          >
            Create New Report
          </Link>
          <Link
            href="/portal"
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
          >
            Role Router
          </Link>
        </div>
      </div>

      {meStatus === "loading" && (
        <div className="mt-6 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
          Checking session…
        </div>
      )}

      {meStatus === "error" && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="font-semibold">Error</div>
          <div className="mt-1">{err || "Unknown error"}</div>
        </div>
      )}

      {meStatus === "forbidden" && (
        <div className="mt-6 rounded-md border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
          You don’t have SM access for this page.
        </div>
      )}

      {/* Reports */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold">My Submitted Reports</h2>
        <p className="mt-1 text-sm text-gray-600">
          This list comes from <span className="font-mono">GET /api/reports</span>{" "}
          (role-aware).
        </p>

        {reportsStatus === "loading" && (
          <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
            Loading reports…
          </div>
        )}

        {reportsStatus === "error" && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <div className="font-semibold">Could not load reports</div>
            <div className="mt-1">{err || "Unknown error"}</div>
          </div>
        )}

        {reportsStatus === "ok" && reports.length === 0 && (
          <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
            No reports yet. Click <b>Create New Report</b>.
          </div>
        )}

        {reportsStatus === "ok" && reports.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-md border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="px-3 py-2">Job</th>
                  <th className="px-3 py-2">Report Date</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Updated</th>
                  <th className="px-3 py-2">Open</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2">{r.job_name || "—"}</td>
                    <td className="px-3 py-2">{fmtDate(r.report_date)}</td>
                    <td className="px-3 py-2">{r.status || "—"}</td>
                    <td className="px-3 py-2">{fmtDate(r.updated_at || r.created_at)}</td>
                    <td className="px-3 py-2">
                      <Link className="underline" href={`/forms/submitted/${r.id}`}>
                        View
                      </Link>
                      <span className="mx-2 text-gray-400">|</span>
                      <Link className="underline" href={`/reports/${r.id}`}>
                        GM View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
