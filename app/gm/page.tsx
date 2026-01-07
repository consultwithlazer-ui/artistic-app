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
  submitted_by: string | null;
  updated_at?: string | null;
  created_at?: string | null;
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

export default function GmPortalPage() {
  const router = useRouter();

  const [meStatus, setMeStatus] = useState<"loading" | "ok" | "unauthorized" | "forbidden" | "error">(
    "loading"
  );
  const [meId, setMeId] = useState("");
  const [meRole, setMeRole] = useState("");

  const [reportsStatus, setReportsStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [err, setErr] = useState("");

  // 1) Auth + role check
  useEffect(() => {
    let cancelled = false;

    async function loadMe() {
      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (cancelled) return;

        if (res.status === 401) {
          router.replace("/login");
          return;
        }

        const data = (await res.json()) as MePayload;

        const id = data?.user?.id || data?.id || "";
        const role = normalizeRole(data?.user?.role || data?.role || "");

        setMeId(id);
        setMeRole(role);

        if (role !== "gm") {
          setMeStatus("forbidden");
          if (role === "sm") router.replace("/sm");
          return;
        }

        setMeStatus("ok");
      } catch (e: any) {
        if (cancelled) return;
        setMeStatus("error");
        setErr(e?.message || "Unknown error");
      }
    }

    loadMe();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 2) Load reports
  useEffect(() => {
    if (meStatus !== "ok") return;

    let cancelled = false;

    async function loadReports() {
      try {
        setReportsStatus("loading");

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
        const list: ReportRow[] = Array.isArray(data?.reports) ? data.reports : [];

        setReports(list);
        setReportsStatus("ok");
      } catch (e: any) {
        if (cancelled) return;
        setReportsStatus("error");
        setErr(e?.message || "Unknown error");
      }
    }

    loadReports();
    return () => {
      cancelled = true;
    };
  }, [meStatus]);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">GM Portal</h1>
          <p className="text-sm text-gray-600">
            Logged in as: <span className="font-mono">{meId || "—"}</span> ({meRole || "—"})
          </p>
        </div>

        <Link
          href="/portal"
          className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
        >
          Role Router
        </Link>
      </div>

      {meStatus === "forbidden" && (
        <div className="mt-6 rounded-md border border-yellow-200 bg-yellow-50 p-4 text-sm">
          You do not have GM access.
        </div>
      )}

      {reportsStatus === "loading" && (
        <div className="mt-6 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
          Loading reports…
        </div>
      )}

      {reportsStatus === "error" && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="font-semibold">Could not load reports</div>
          <div className="mt-1">{err}</div>
        </div>
      )}

      {reportsStatus === "ok" && reports.length === 0 && (
        <div className="mt-6 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
          No reports from assigned Site Managers yet.
        </div>
      )}

      {reportsStatus === "ok" && reports.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Submitted By</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Open</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2">{r.job_name || "—"}</td>
                  <td className="px-3 py-2">{fmtDate(r.report_date)}</td>
                  <td className="px-3 py-2">{r.submitted_by || "—"}</td>
                  <td className="px-3 py-2">{r.status || "—"}</td>
                  <td className="px-3 py-2">
                    <Link className="underline" href={`/reports/${r.id}`}>
                      View Report
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
