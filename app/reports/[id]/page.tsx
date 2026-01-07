"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type AnyObj = Record<string, any>;

function isObject(v: any): v is AnyObj {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function formatDateMaybe(v: any): string {
  if (!v) return "—";
  return String(v);
}

function renderJson(v: any) {
  return (
    <pre className="whitespace-pre-wrap break-words rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-800 print:hidden">
      {JSON.stringify(v, null, 2)}
    </pre>
  );
}

type PhotoLike = {
  url: string;
  name?: string;
  sizeBytes?: number;
  capturedAtIso?: string;
};

function normalizeItemPhotos(raw: any): PhotoLike[] {
  if (!raw) return [];

  // New form stores: [{ id, name, type, size, dataUrl, capturedAtIso }]
  if (Array.isArray(raw)) {
    return raw
      .filter((x) => x != null)
      .map((x) => {
        if (typeof x === "string") return { url: x };
        if (isObject(x)) {
          const url =
            typeof (x as any).dataUrl === "string"
              ? String((x as any).dataUrl)
              : typeof (x as any).url === "string"
                ? String((x as any).url)
                : typeof (x as any).src === "string"
                  ? String((x as any).src)
                  : "";

          const name =
            typeof (x as any).name === "string"
              ? String((x as any).name)
              : typeof (x as any).filename === "string"
                ? String((x as any).filename)
                : undefined;

          const sizeBytes =
            typeof (x as any).size === "number"
              ? Number((x as any).size)
              : typeof (x as any).sizeBytes === "number"
                ? Number((x as any).sizeBytes)
                : undefined;

          const capturedAtIso =
            typeof (x as any).capturedAtIso === "string" ? String((x as any).capturedAtIso) : undefined;

          return { url, name, sizeBytes, capturedAtIso };
        }
        return { url: String(x) };
      })
      .filter((p) => !!p.url);
  }

  // Allow object map forms
  if (isObject(raw)) {
    const out: PhotoLike[] = [];
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") out.push({ url: v, name: k });
      else if (isObject(v)) {
        const url =
          typeof (v as any).dataUrl === "string"
            ? String((v as any).dataUrl)
            : typeof (v as any).url === "string"
              ? String((v as any).url)
              : "";
        const name = typeof (v as any).name === "string" ? String((v as any).name) : k;
        const sizeBytes = typeof (v as any).size === "number" ? Number((v as any).size) : undefined;
        const capturedAtIso = typeof (v as any).capturedAtIso === "string" ? String((v as any).capturedAtIso) : undefined;
        if (url) out.push({ url, name, sizeBytes, capturedAtIso });
      }
    }
    return out;
  }

  if (typeof raw === "string") return [{ url: raw }];

  return [];
}

function normalizeChecklist(raw: any): Array<{
  label: string;
  answer: string;
  comment?: string;
  issueDetail?: string;
  photos?: PhotoLike[];
}> {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .filter((x) => x != null)
      .map((x) => {
        if (typeof x === "string") return { label: x, answer: "", photos: [] };
        if (isObject(x)) {
          return {
            label: String((x as any).label ?? (x as any).name ?? (x as any).id ?? "Checklist Item"),
            answer: String((x as any).answer ?? (x as any).value ?? ""),
            comment: (x as any).comment ? String((x as any).comment) : undefined,
            issueDetail: (x as any).issueDetail ? String((x as any).issueDetail) : undefined,
            photos: normalizeItemPhotos((x as any).photos),
          };
        }
        return { label: String(x), answer: "", photos: [] };
      });
  }

  if (isObject(raw)) {
    const out: any[] = [];
    for (const [k, v] of Object.entries(raw)) {
      if (isObject(v)) {
        out.push({
          label: String((v as any).label ?? k),
          answer: String((v as any).answer ?? (v as any).value ?? ""),
          comment: (v as any).comment ? String((v as any).comment) : undefined,
          issueDetail: (v as any).issueDetail ? String((v as any).issueDetail) : undefined,
          photos: normalizeItemPhotos((v as any).photos),
        });
      } else {
        out.push({ label: String(k), answer: String(v), photos: [] });
      }
    }
    return out;
  }

  return [{ label: "Checklist", answer: String(raw), photos: [] }];
}

function normalizeConcerns(raw: any): Array<{
  title: string;
  severity?: string;
  detail?: string;
  notes?: string;
  answer?: string;
  photos?: PhotoLike[];
}> {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .filter((x) => x != null)
      .map((x) => {
        if (typeof x === "string") return { title: x, photos: [] };
        if (isObject(x)) {
          return {
            title: String((x as any).title ?? (x as any).problem ?? (x as any).concern ?? (x as any).label ?? "Concern"),
            severity: (x as any).severity ? String((x as any).severity) : undefined,
            detail: (x as any).detail ? String((x as any).detail) : (x as any).issue ? String((x as any).issue) : undefined,
            notes: (x as any).notes ? String((x as any).notes) : undefined,
            answer: (x as any).answer ? String((x as any).answer) : (x as any).value ? String((x as any).value) : undefined,
            photos: normalizeItemPhotos((x as any).photos),
          };
        }
        return { title: String(x), photos: [] };
      });
  }

  if (isObject(raw)) {
    const out: any[] = [];
    for (const [k, v] of Object.entries(raw)) {
      if (isObject(v)) {
        out.push({
          title: String((v as any).title ?? k),
          severity: (v as any).severity ? String((v as any).severity) : undefined,
          detail: (v as any).detail ? String((v as any).detail) : undefined,
          notes: (v as any).notes ? String((v as any).notes) : undefined,
          answer: (v as any).answer ? String((v as any).answer) : undefined,
          photos: normalizeItemPhotos((v as any).photos),
        });
      } else {
        out.push({ title: String(k), detail: String(v), photos: [] });
      }
    }
    return out;
  }

  return [{ title: "Concerns", detail: String(raw), photos: [] }];
}

function normalizePhotos(raw: any): Array<{ url: string; name?: string }> {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .filter((x) => x != null)
      .map((x) => {
        if (typeof x === "string") return { url: x };
        if (isObject(x)) {
          const url =
            typeof (x as any).url === "string"
              ? String((x as any).url)
              : typeof (x as any).src === "string"
                ? String((x as any).src)
                : typeof (x as any).dataUrl === "string"
                  ? String((x as any).dataUrl)
                  : "";
          const name =
            typeof (x as any).name === "string"
              ? String((x as any).name)
              : typeof (x as any).filename === "string"
                ? String((x as any).filename)
                : undefined;
          return { url, name };
        }
        return { url: String(x) };
      })
      .filter((p) => !!p.url);
  }

  if (isObject(raw)) {
    const out: any[] = [];
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") out.push({ url: v, name: k });
      else if (isObject(v)) {
        const url =
          typeof (v as any).url === "string"
            ? String((v as any).url)
            : typeof (v as any).dataUrl === "string"
              ? String((v as any).dataUrl)
              : "";
        const name = typeof (v as any).name === "string" ? String((v as any).name) : k;
        if (url) out.push({ url, name });
      }
    }
    return out;
  }

  if (typeof raw === "string") return [{ url: raw }];

  return [];
}

function isRejectedByNotes(notes: any) {
  const n = String(notes ?? "").trim().toUpperCase();
  return n.startsWith("REJECTED:");
}

function deriveDecision(status: any, gmNotes: any) {
  const s = String(status ?? "").toLowerCase();
  const rejected = isRejectedByNotes(gmNotes);

  if (s === "gm_reviewed") {
    return {
      decided: true,
      decision: "approved" as const,
      text: "Approved ✅",
      cls: "border-green-200 bg-green-50 text-green-800",
    };
  }

  if (rejected) {
    return {
      decided: true,
      decision: "rejected" as const,
      text: "Rejected ❌",
      cls: "border-red-200 bg-red-50 text-red-800",
    };
  }

  if (s) {
    return {
      decided: false,
      decision: "unknown" as const,
      text: status,
      cls: "border-gray-200 bg-gray-50 text-gray-800",
    };
  }

  return {
    decided: false,
    decision: "unknown" as const,
    text: "Not Reviewed",
    cls: "border-gray-200 bg-gray-50 text-gray-800",
  };
}

function prettyAnswer(a: any) {
  const s = String(a ?? "").trim();
  if (!s) return "—";
  const u = s.toUpperCase();
  if (u === "YES") return "Yes";
  if (u === "NO") return "No";
  if (u === "N/A" || u === "NA") return "N/A";
  return s;
}

function formatBytes(n?: number) {
  if (!n || !Number.isFinite(n) || n <= 0) return "";
  const units = ["B", "KB", "MB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const id = useMemo(() => String(params?.id ?? ""), [params]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [report, setReport] = useState<AnyObj | null>(null);

  const [gmNotes, setGmNotes] = useState("");
  const [showRaw, setShowRaw] = useState(false);

  const [editingUnlocked, setEditingUnlocked] = useState(false);

  // ✅ Image viewer modal (works for data URLs too)
  const [viewer, setViewer] = useState<{ open: boolean; url: string; title: string }>(() => ({
    open: false,
    url: "",
    title: "",
  }));

  async function load() {
    if (!id) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setReport(null);
        setError(data?.error ? String(data.error) : `Failed to load report (${res.status}).`);
        setLoading(false);
        return;
      }

      const r = data?.report ?? data;
      setReport(r ?? null);
      setGmNotes(String(r?.gm_review?.notes ?? ""));
      setEditingUnlocked(false);
    } catch (e: any) {
      setReport(null);
      setError(e?.message ? String(e.message) : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const checklist = useMemo(() => normalizeChecklist(report?.checklist), [report]);
  const concerns = useMemo(() => normalizeConcerns(report?.concerns), [report]);
  const photos = useMemo(() => normalizePhotos((report as any)?.photos), [report]);

  const jobName = report?.job_name ?? "";
  const reportDate = report?.report_date ?? "";
  const notes = report?.notes ?? "";

  const submittedBy = report?.submitted_by ?? "";
  const submittedByRole = report?.submitted_by_role ?? "";

  const status = report?.status ?? null;
  const reviewedAt = report?.gm_review?.reviewed_at ?? null;
  const reviewedBy = report?.gm_review?.reviewed_by ?? null;

  const gps = report?.gps ?? null;
  const gpsAddress = gps && typeof gps.address === "string" ? gps.address : "";
  const gpsLat = gps && typeof gps.lat === "number" ? gps.lat : null;
  const gpsLng = gps && typeof gps.lng === "number" ? gps.lng : null;
  const gpsAccuracy = gps && typeof gps.accuracyMeters === "number" ? gps.accuracyMeters : null;
  const gpsCapturedAt =
    gps && typeof gps.capturedAtIso === "string" && gps.capturedAtIso.trim() ? gps.capturedAtIso : "";
  const gpsMapsUrl =
    gps && typeof gps.mapsUrl === "string" && gps.mapsUrl.trim()
      ? gps.mapsUrl.trim()
      : gpsLat != null && gpsLng != null
        ? `https://maps.google.com/?q=${gpsLat},${gpsLng}`
        : "";

  const decision = deriveDecision(status, report?.gm_review?.notes);
  const isLockedByDecision = decision.decided && !editingUnlocked;

  function buildRejectNotes(current: string) {
    const trimmed = (current ?? "").trim();
    if (!trimmed) return "REJECTED: (no notes provided)";
    const upper = trimmed.toUpperCase();
    if (upper.startsWith("REJECTED:")) return trimmed;
    return `REJECTED: ${trimmed}`;
  }

  async function patchApprove() {
    if (!id) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          status: "gm_reviewed",
          gm_review: {
            notes: gmNotes,
            reviewed_by: "GM",
          },
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error ? String(data.error) : `Failed to update (${res.status}).`);
        setSaving(false);
        return;
      }

      await load();
    } catch (e: any) {
      setError(e?.message ? String(e.message) : "Failed to update.");
    } finally {
      setSaving(false);
    }
  }

  async function patchReject() {
    if (!id) return;
    setSaving(true);
    setError(null);

    const rejectNotes = buildRejectNotes(gmNotes);

    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          status: "submitted",
          gm_review: {
            notes: rejectNotes,
            reviewed_by: "GM",
          },
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error ? String(data.error) : `Failed to update (${res.status}).`);
        setSaving(false);
        return;
      }

      await load();
    } catch (e: any) {
      setError(e?.message ? String(e.message) : "Failed to update.");
    } finally {
      setSaving(false);
    }
  }

  const checklistYes = useMemo(
    () => checklist.filter((x) => String(x.answer ?? "").trim().toLowerCase() === "yes"),
    [checklist]
  );
  const checklistNo = useMemo(
    () => checklist.filter((x) => String(x.answer ?? "").trim().toLowerCase() === "no"),
    [checklist]
  );
  const checklistNA = useMemo(() => {
    return checklist.filter((x) => {
      const a = String(x.answer ?? "").trim().toLowerCase();
      return a === "n/a" || a === "na";
    });
  }, [checklist]);
  const checklistBlank = useMemo(
    () => checklist.filter((x) => !String(x.answer ?? "").trim()),
    [checklist]
  );

  const concernsNo = useMemo(() => {
    return concerns.filter((c) => String(c.answer ?? "").trim().toLowerCase() === "no");
  }, [concerns]);
  const concernsYes = useMemo(() => {
    return concerns.filter((c) => String(c.answer ?? "").trim().toLowerCase() === "yes");
  }, [concerns]);
  const concernsNA = useMemo(() => {
    return concerns.filter((c) => {
      const a = String(c.answer ?? "").trim().toLowerCase();
      return a === "n/a" || a === "na";
    });
  }, [concerns]);

  function doPrint() {
    try {
      window.print();
    } catch {
      // ignore
    }
  }

  function openViewer(url: string, title: string) {
    setViewer({ open: true, url, title });
  }

  function closeViewer() {
    setViewer({ open: false, url: "", title: "" });
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      {/* Print CSS */}
      <style>{`
        @media print {
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          a[href]:after { content: "" !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* Image viewer modal (hidden on print) */}
      {viewer.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 print:hidden" onClick={closeViewer}>
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-md bg-white shadow"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-2">
              <div className="text-sm font-medium text-gray-900 truncate">{viewer.title}</div>
              <button className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50" onClick={closeViewer}>
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewer.url} alt={viewer.title} className="max-h-[82vh] w-full object-contain bg-black" />
          </div>
        </div>
      )}

      {/* Top bar (hidden on print) */}
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold">Daily Site Report</h1>
          <p className="text-sm text-gray-600">
            Report ID: <span className="font-mono">{id || "(missing id)"}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/reports"
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
          >
            ← Back to Reports
          </Link>
          <button
            onClick={() => load()}
            disabled={loading || saving}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Refresh
          </button>
          <button
            onClick={doPrint}
            className="rounded-md bg-black px-3 py-2 text-sm font-medium text-white"
            title="Print this report"
          >
            Print
          </button>
        </div>
      </div>

      {/* Status + GM actions (hidden on print) */}
      <div className="mb-4 rounded-md border border-gray-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="text-sm">
            <div className="font-medium">GM Decision</div>
            <div className="mt-1">
              <span className={`inline-flex rounded-full border px-2 py-1 text-xs ${decision.cls}`}>
                {decision.text}
              </span>
            </div>

            {(reviewedAt || reviewedBy) && (
              <div className="mt-2 text-xs text-gray-500">
                {reviewedAt ? `Reviewed at: ${formatDateMaybe(reviewedAt)}` : ""}
                {reviewedAt && reviewedBy ? " • " : ""}
                {reviewedBy ? `By: ${String(reviewedBy)}` : ""}
              </div>
            )}

            {decision.decided && (
              <div className="mt-2 text-xs text-gray-600">This report is locked after GM decision.</div>
            )}
          </div>

          <div className="w-full md:w-auto md:min-w-[420px] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-medium">GM Notes</div>

              {decision.decided && (
                <button
                  onClick={() => setEditingUnlocked((v) => !v)}
                  className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50"
                  title="Unlock to allow editing buttons again"
                >
                  {editingUnlocked ? "Lock Editing" : "Unlock Editing"}
                </button>
              )}
            </div>

            <textarea
              value={gmNotes}
              onChange={(e) => setGmNotes(e.target.value)}
              placeholder="Enter GM review notes..."
              className="w-full min-h-[90px] rounded-md border border-gray-300 bg-white p-2 text-sm disabled:opacity-60"
              disabled={saving || loading || isLockedByDecision}
            />

            <div className="flex flex-wrap gap-2">
              <button
                onClick={patchApprove}
                disabled={saving || loading || isLockedByDecision}
                className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                title='Sets status="gm_reviewed"'
              >
                {saving ? "Saving..." : "Approve"}
              </button>

              <button
                onClick={patchReject}
                disabled={saving || loading || isLockedByDecision}
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                title='Sets status="submitted" and prefixes notes with "REJECTED:"'
              >
                {saving ? "Saving..." : "Reject"}
              </button>

              <button
                onClick={() => setShowRaw((v) => !v)}
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50"
              >
                {showRaw ? "Hide Debug" : "Show Debug"}
              </button>
            </div>

            {isLockedByDecision && (
              <div className="text-xs text-gray-500">
                Editing is locked. Click <span className="font-medium">Unlock Editing</span> if you need to override.
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>
        )}
      </div>

      {/* Report-style body (this prints) */}
      <div className="rounded-md border border-gray-200 bg-white p-5">
        {/* Header */}
        <div className="border-b border-gray-100 pb-4">
          <div className="text-xs uppercase tracking-wide text-gray-500">Report</div>
          <div className="mt-1 text-2xl font-semibold text-gray-900">{jobName ? String(jobName) : "—"}</div>

          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="text-sm">
              <div className="text-xs text-gray-500">Report Date</div>
              <div className="font-medium">{formatDateMaybe(reportDate)}</div>
            </div>
            <div className="text-sm">
              <div className="text-xs text-gray-500">Submitted By</div>
              <div className="font-medium">{submittedBy ? String(submittedBy) : "—"}</div>
            </div>
            <div className="text-sm">
              <div className="text-xs text-gray-500">Role</div>
              <div className="font-medium">{submittedByRole ? String(submittedByRole) : "—"}</div>
            </div>
          </div>
        </div>

        {/* Location */}
        <div className="mt-4">
          <h2 className="text-base font-semibold text-gray-900">Location</h2>
          <div className="mt-2 rounded-md border border-gray-100 bg-gray-50 p-3 text-sm text-gray-900 space-y-1">
            <div className="whitespace-pre-wrap">
              <span className="font-medium">Address:</span> {gpsAddress ? gpsAddress : "—"}
            </div>

            <div className="text-xs text-gray-700">
              <span className="font-medium">Captured at:</span>{" "}
              {gpsCapturedAt ? <span className="font-mono">{formatDateMaybe(gpsCapturedAt)}</span> : "—"}
            </div>

            {(gpsLat != null && gpsLng != null) && (
              <div className="text-xs text-gray-700">
                <span className="font-medium">GPS:</span>{" "}
                <span className="font-mono">
                  {gpsLat.toFixed(6)}, {gpsLng.toFixed(6)}
                </span>
                {gpsAccuracy != null ? ` (±${Math.round(gpsAccuracy)}m)` : ""}
              </div>
            )}

            {gpsMapsUrl ? (
              <div className="text-xs">
                <a className="underline" href={gpsMapsUrl} target="_blank" rel="noreferrer">
                  Open in Google Maps
                </a>
              </div>
            ) : null}
          </div>
        </div>

        {/* Summary */}
        <div className="mt-4">
          <h2 className="text-base font-semibold text-gray-900">Site Summary</h2>
          <div className="mt-2 rounded-md border border-gray-100 bg-gray-50 p-3 text-sm text-gray-900 whitespace-pre-wrap">
            {notes ? String(notes) : "—"}
          </div>
        </div>

        {/* Checklist */}
        <div className="mt-5">
          <h2 className="text-base font-semibold text-gray-900">Checklist Results</h2>

          <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
              <div className="text-xs text-gray-600">Passed (Yes)</div>
              <div className="text-2xl font-semibold">{checklistYes.length}</div>
            </div>
            <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
              <div className="text-xs text-gray-600">Failed (No)</div>
              <div className="text-2xl font-semibold">{checklistNo.length}</div>
            </div>
            <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
              <div className="text-xs text-gray-600">N/A</div>
              <div className="text-2xl font-semibold">{checklistNA.length}</div>
            </div>
          </div>

          {/* ✅ NEW: Photos attached to checklist answers */}
          <div className="mt-4">
            <div className="text-sm font-medium text-gray-900">Checklist photos</div>
            <div className="mt-2 space-y-3">
              {checklist
                .filter((it) => (it.photos || []).length > 0)
                .map((it, idx) => (
                  <div key={`${it.label}-${idx}`} className="rounded-md border border-gray-100 bg-gray-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-medium text-gray-900">{it.label}</div>
                      <div className="text-xs text-gray-700">{prettyAnswer(it.answer)}</div>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {(it.photos || []).map((p, pidx) => (
                        <button
                          key={`${p.url}-${pidx}`}
                          type="button"
                          className="rounded-md border border-gray-200 bg-white p-2 text-left hover:bg-gray-50"
                          onClick={() => openViewer(p.url, `${it.label} — Photo ${pidx + 1}`)}
                        >
                          <div className="mb-1 text-[11px] text-gray-600 line-clamp-2">
                            {p.name ? String(p.name) : `Photo ${pidx + 1}`}
                            {typeof p.sizeBytes === "number" ? ` • ${formatBytes(p.sizeBytes)}` : ""}
                          </div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={p.name ? String(p.name) : `Photo ${pidx + 1}`} className="h-28 w-full rounded-md object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

              {checklist.every((it) => (it.photos || []).length === 0) && (
                <div className="text-sm text-gray-600">No checklist photos attached.</div>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-3">
            {checklistNo.length > 0 ? (
              <div>
                <div className="text-sm font-medium text-gray-900">Items that need attention</div>
                <div className="mt-2 space-y-2">
                  {checklistNo.map((it, idx) => (
                    <div key={idx} className="rounded-md border border-red-200 bg-red-50 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-medium text-red-900">{it.label}</div>
                        <div className="text-xs font-medium text-red-900">No</div>
                      </div>

                      {it.issueDetail ? (
                        <div className="mt-2 text-sm text-red-900 whitespace-pre-wrap">
                          <span className="font-medium">Issue:</span> {it.issueDetail}
                        </div>
                      ) : null}

                      {it.comment ? (
                        <div className="mt-2 text-sm text-red-900 whitespace-pre-wrap">
                          <span className="font-medium">Comment:</span> {it.comment}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                No checklist failures reported.
              </div>
            )}

            <div>
              <div className="text-sm font-medium text-gray-900">Passed items</div>
              {checklistYes.length ? (
                <ul className="mt-2 list-disc pl-5 text-sm text-gray-900">
                  {checklistYes.map((it, idx) => (
                    <li key={idx}>{it.label}</li>
                  ))}
                </ul>
              ) : (
                <div className="mt-2 text-sm text-gray-600">—</div>
              )}
            </div>

            <div>
              <div className="text-sm font-medium text-gray-900">N/A items</div>
              {checklistNA.length ? (
                <ul className="mt-2 list-disc pl-5 text-sm text-gray-900">
                  {checklistNA.map((it, idx) => (
                    <li key={idx}>{it.label}</li>
                  ))}
                </ul>
              ) : (
                <div className="mt-2 text-sm text-gray-600">—</div>
              )}
            </div>

            {checklistBlank.length ? (
              <div className="rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-900">
                Some checklist answers are missing ({checklistBlank.length}). This should not happen if SM validation is on.
              </div>
            ) : null}
          </div>
        </div>

        {/* Concerns */}
        <div className="mt-6">
          <h2 className="text-base font-semibold text-gray-900">Concerns / Incidents</h2>

          {concerns.length === 0 ? (
            <div className="mt-2 text-sm text-gray-600">—</div>
          ) : concernsNo.length === 0 ? (
            <div className="mt-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
              No concerns reported.
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {concernsNo.map((c, idx) => (
                <div key={idx} className="rounded-md border border-red-200 bg-red-50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-red-900">{c.title}</div>
                    <div className="text-xs font-medium text-red-900">{prettyAnswer(c.answer ?? "No")}</div>
                  </div>

                  {c.detail ? (
                    <div className="mt-2 text-sm text-red-900 whitespace-pre-wrap">
                      <span className="font-medium">Detail:</span> {c.detail}
                    </div>
                  ) : null}

                  {c.notes ? (
                    <div className="mt-2 text-sm text-red-900 whitespace-pre-wrap">
                      <span className="font-medium">Notes:</span> {c.notes}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          {(concernsYes.length || concernsNA.length) ? (
            <div className="mt-4 text-xs text-gray-500">
              {concernsYes.length ? `Answered Yes: ${concernsYes.length}` : ""}
              {concernsYes.length && concernsNA.length ? " • " : ""}
              {concernsNA.length ? `N/A: ${concernsNA.length}` : ""}
            </div>
          ) : null}

          {/* ✅ NEW: Photos attached to concerns */}
          <div className="mt-4">
            <div className="text-sm font-medium text-gray-900">Concern photos</div>
            <div className="mt-2 space-y-3">
              {concerns
                .filter((c) => (c.photos || []).length > 0)
                .map((c, idx) => (
                  <div key={`${c.title}-${idx}`} className="rounded-md border border-gray-100 bg-gray-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-medium text-gray-900">{c.title}</div>
                      <div className="text-xs text-gray-700">{prettyAnswer(c.answer)}</div>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {(c.photos || []).map((p, pidx) => (
                        <button
                          key={`${p.url}-${pidx}`}
                          type="button"
                          className="rounded-md border border-gray-200 bg-white p-2 text-left hover:bg-gray-50"
                          onClick={() => openViewer(p.url, `${c.title} — Photo ${pidx + 1}`)}
                        >
                          <div className="mb-1 text-[11px] text-gray-600 line-clamp-2">
                            {p.name ? String(p.name) : `Photo ${pidx + 1}`}
                            {typeof p.sizeBytes === "number" ? ` • ${formatBytes(p.sizeBytes)}` : ""}
                          </div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={p.name ? String(p.name) : `Photo ${pidx + 1}`} className="h-28 w-full rounded-md object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

              {concerns.every((c) => (c.photos || []).length === 0) && (
                <div className="text-sm text-gray-600">No concern photos attached.</div>
              )}
            </div>
          </div>
        </div>

        {/* Photos (legacy / general) */}
        <div className="mt-6">
          <h2 className="text-base font-semibold text-gray-900">Photos</h2>

          {!photos.length ? (
            <div className="mt-2 text-sm text-gray-600">No photos attached.</div>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => openViewer(p.url, p.name ? String(p.name) : `Photo ${idx + 1}`)}
                  className="rounded-md border border-gray-200 bg-white p-2 hover:bg-gray-50 text-left"
                >
                  <div className="mb-2 text-xs text-gray-600 line-clamp-2">
                    {p.name ? String(p.name) : `Photo ${idx + 1}`}
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt={p.name ? String(p.name) : `Photo ${idx + 1}`}
                    className="h-32 w-full rounded-md object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Debug (hidden on print) */}
      {showRaw && (
        <div className="mt-4 rounded-md border border-gray-200 bg-white p-4 print:hidden">
          <h2 className="mb-2 text-base font-semibold">Debug: Raw Report JSON</h2>
          {!report ? <div className="text-sm text-gray-600">{loading ? "Loading..." : "—"}</div> : renderJson(report)}
        </div>
      )}

      <div className="mt-6 text-xs text-gray-500 print:hidden">
        Test link (local): <span className="font-mono">http://localhost:3000/reports/&lt;id&gt;</span>
      </div>
    </div>
  );
}
