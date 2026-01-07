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

  const [loggingOut, setLoggingOut] = useState(false);
  const [deletingId, setDeletingId] = useState<string>("");

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
    } catch {
      // ignore
    } finally {
      setLoggingOut(false);
      router.replace("/login");
    }
  }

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

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.ok) {
        setReportsStatus("error");
        setErr(data?.error ? String(data.error) : `/api/reports failed (HTTP ${res.status})`);
        return;
      }

      const list: ReportRow[] = Array.isArray(data?.reports) ? data.reports : [];
      setReports(list);
      setReportsStatus("ok");
    } catch (e: any) {
      setReportsStatus("error");
      setErr(e?.message ? String(e.message) : "Unknown error");
    }
  }

  async function deleteReport(id: string) {
    const ok = confirm(
      "Delete this report?\n\nThis will permanently remove it from the system."
    );
    if (!ok) return;

    setDeletingId(id);
    setErr("");

    try {
      // ✅ CORRECT ENDPOINT: /api/reports?id=<uuid>
      const res = await fetch(`/api/reports?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
        headers: { Accept: "application/json" },
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.ok) {
        const msg = data?.error ? String(data.error) : `Delete failed (HTTP ${res.status})`;
        setErr(msg);
        setDeletingId("");
        return;
      }

      // Remove row immediately (fast UX) + keep it consistent
      setReports((prev) => prev.filter((r) => r.id !== id));
      setDeletingId("");
    } catch (e: any) {
      setErr(e?.message ? String(e.message) : "Delete failed.");
      setDeletingId("");
    }
  }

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

  // 2) Load reports list
  useEffect(() => {
    if (meStatus !== "ok") return;
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meStatus]);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">SM Portal</h1>
          <p className="text-sm text-gray-600">
            Logged in as: <span className="font-mono">{meId || "—"}</span> ({meRole || "—"})
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href="/forms/daily-site-report"
            className="rounded-md bg-black px-3 py-2 text-sm text-white hover:opacity-90"
          >
            + New Report
          </Link>

          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-60"
          >
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </div>

      {err && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {err}
        </div>
      )}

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

      <div className="mt-8">
        <h2 className="text-lg font-semibold">My Submitted Reports</h2>
        <p className="mt-1 text-sm text-gray-600">
          This list comes from <span className="font-mono">GET /api/reports</span> (role-aware).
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
            No reports yet. Click <b>New Report</b>.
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
                  <th className="px-3 py-2">Report ID</th>
                  <th className="px-3 py-2">Delete</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2">{r.job_name || "—"}</td>
                    <td className="px-3 py-2">{fmtDate(r.report_date)}</td>
                    <td className="px-3 py-2">{r.status || "—"}</td>
                    <td className="px-3 py-2">{fmtDate(r.updated_at || r.created_at)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{r.id}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => deleteReport(r.id)}
                        disabled={deletingId === r.id}
                        className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        {deletingId === r.id ? "Deleting..." : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-xs text-yellow-900">
          Delete permanently removes a report. SM can delete only reports they submitted (enforced by the API).
        </div>
      </div>
    </div>
  );
}
