"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NewReportPage() {
  const router = useRouter();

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
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    setSubmitting(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          job_name: jobName.trim() || "Untitled Job",
          report_date: reportDate,
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `Create failed (${res.status})`);
      }

      const newId = data?.report?.id || data?.id;
      if (newId) router.push(`/reports/${newId}`);
      else router.push("/reports");
    } catch (e: any) {
      setErr(e?.message || "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">Create New Report</h1>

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
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional..."
          />
        </div>

        {err ? (
          <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {err}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-black px-4 py-2 text-white disabled:opacity-60"
        >
          {submitting ? "Creating..." : "Create Report"}
        </button>
      </form>
    </div>
  );
}
