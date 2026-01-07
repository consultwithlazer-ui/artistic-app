"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type MePayload = {
  ok?: boolean;
  user?: { id: string; role: string };
  id?: string;
  role?: string;
};

function normalizeRole(v: any) {
  if (typeof v !== "string") return "";
  return v.trim().toLowerCase();
}

export default function SmNewReportPage() {
  const router = useRouter();

  const [meStatus, setMeStatus] = useState<
    "loading" | "ok" | "unauthorized" | "forbidden" | "error"
  >("loading");
  const [err, setErr] = useState<string>("");

  const [jobName, setJobName] = useState("");
  const [reportDate, setReportDate] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);

  // SM-only gate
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
        const roleRaw = data?.user?.role || data?.role || "";
        const role = normalizeRole(roleRaw);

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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (meStatus !== "ok") return;

    setSubmitting(true);
    setErr("");

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_name: jobName.trim() || "Untitled Job",
          report_date: reportDate,
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `Create failed (HTTP ${res.status})`);
      }

      // SM flow: go back to SM portal after successful submit
      router.push("/sm");
    } catch (e: any) {
      setErr(e?.message ? String(e.message) : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">SM — Create New Report</h1>
      <p className="mt-1 text-sm text-gray-600">
        This page is for SM only. It submits to <span className="font-mono">POST /api/reports</span>.
      </p>

      {meStatus === "loading" && (
        <div className="mt-6 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
          Checking session…
        </div>
      )}

      {meStatus === "forbidden" && (
        <div className="mt-6 rounded-md border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
          You don’t have SM access for this page.
        </div>
      )}

      {meStatus === "error" && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {err || "Unknown error"}
        </div>
      )}

      {meStatus === "ok" && (
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium">Job Name</label>
            <input
              className="mt-1 w-full rounded-md border border-gray-300 p-2"
              value={jobName}
              onChange={(e) => setJobName(e.target.value)}
              placeholder="Example: 206 Prospect"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">Report Date</label>
            <input
              type="date"
              className="mt-1 w-full rounded-md border border-gray-300 p-2"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-medium">Notes</label>
            <textarea
              className="mt-1 w-full rounded-md border border-gray-300 p-2"
              rows={6}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enter report notes…"
            />
          </div>

          {err ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {err}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-black px-4 py-2 text-white disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit Report"}
          </button>
        </form>
      )}
    </div>
  );
}
