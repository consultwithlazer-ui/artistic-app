"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type GpsData = {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  capturedAtIso: string;
  address?: string;
  mapsUrl?: string;
};

type PhotoBlob = {
  id: string;
  name: string;
  type: string; // image/jpeg
  size: number; // bytes
  dataUrl: string; // base64 data URL
  capturedAtIso: string;
};

type ChecklistItem = {
  id: string;
  label: string;
  answer: "Yes" | "No" | "N/A" | "";
  comment?: string;
  issueDetail?: string; // REQUIRED when answer === "No"
  photos?: PhotoBlob[]; // ✅ NEW
};

type ConcernItem = {
  id: string;
  title: string;
  answer: "Yes" | "No" | "N/A" | "";
  detail?: string; // REQUIRED when answer === "No"
  notes?: string; // optional extra
  photos?: PhotoBlob[]; // ✅ NEW
};

type DailySiteReportDraft = {
  jobName: string;
  reportDate: string; // yyyy-mm-dd
  notes: string;

  gps?: GpsData | null;

  checklist: ChecklistItem[];
  concerns: ConcernItem[];

  // keep for backwards compatibility with older saved drafts
  photos?: any;
};

const STORAGE_KEY = "artistic_forms:daily_site_report:draft_v1";

// IMPORTANT: stable defaults (NO Math.random / Date.now here) to avoid hydration mismatch
const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: "chk_1", label: "Safety hazards addressed", answer: "", photos: [] },
  { id: "chk_2", label: "Work area clean and organized", answer: "", photos: [] },
  { id: "chk_3", label: "Materials secured and stored properly", answer: "", photos: [] },
];

const DEFAULT_CONCERNS: ConcernItem[] = [
  { id: "con_1", title: "Any safety incident occurred today?", answer: "", photos: [] },
  { id: "con_2", title: "Any damage to property or materials?", answer: "", photos: [] },
  { id: "con_3", title: "Any access issue (locked areas / keys / entry)?", answer: "", photos: [] },
];

function nowIso() {
  return new Date().toISOString();
}

function buildMapsUrl(lat: number, lng: number) {
  return `https://maps.google.com/?q=${lat},${lng}`;
}

async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}`;

  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  const data = await res.json().catch(() => null);
  const display = data?.display_name;
  return typeof display === "string" ? display : "";
}

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

type ErrorMap = Record<string, string>;
type TouchedMap = Record<string, boolean>;

function scrollToField(fieldId: string) {
  try {
    const el = document.getElementById(fieldId);
    if (el) {
      history.replaceState(null, "", `#${fieldId}`);
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      if (typeof (el as any).focus === "function") (el as any).focus();
    }
  } catch {
    // ignore
  }
}

function safeId(prefix: string) {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

async function fileToCompressedDataUrl(file: File): Promise<{ dataUrl: string; type: string; size: number }> {
  // Load image
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => {
      URL.revokeObjectURL(url);
      resolve(i);
    };
    i.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Invalid image"));
    };
    i.src = url;
  });

  // Resize to max dimension (keeps upload small for Vercel)
  const MAX_W = 1280;
  const MAX_H = 1280;

  let { width, height } = img;
  const scale = Math.min(1, MAX_W / width, MAX_H / height);
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(img, 0, 0, width, height);

  // Compress as JPEG
  const QUALITY = 0.72;
  const dataUrl = canvas.toDataURL("image/jpeg", QUALITY);

  // Approx bytes from base64 string
  const base64 = dataUrl.split(",")[1] || "";
  const size = Math.floor((base64.length * 3) / 4);

  return { dataUrl, type: "image/jpeg", size };
}

function formatBytes(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function DailySiteReportPage() {
  const router = useRouter();

  const [draft, setDraft] = useState<DailySiteReportDraft>(() => ({
    jobName: "",
    reportDate: "",
    notes: "",
    gps: null,
    checklist: DEFAULT_CHECKLIST,
    concerns: DEFAULT_CONCERNS,
    photos: [],
  }));

  const [saving, setSaving] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // showErrors = global validation mode (after submit attempt)
  const [showErrors, setShowErrors] = useState(false);

  // touched = per-field "user interacted" so we can show red immediately for that field
  const [touched, setTouched] = useState<TouchedMap>({});

  const didAutoScrollRef = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;

      setDraft((prev) => ({
        ...prev,
        ...parsed,
        checklist: Array.isArray(parsed.checklist)
          ? parsed.checklist.map((it: any) => ({
              ...it,
              photos: Array.isArray(it?.photos) ? it.photos : [],
            }))
          : prev.checklist,
        concerns: Array.isArray(parsed.concerns)
          ? parsed.concerns.map((it: any) => ({
              ...it,
              photos: Array.isArray(it?.photos) ? it.photos : [],
            }))
          : prev.concerns,
      }));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft]);

  const gps = draft.gps ?? null;

  function validate(current: DailySiteReportDraft): { ok: boolean; errors: ErrorMap } {
    const next: ErrorMap = {};

    // GPS required
    if (!current.gps || typeof current.gps.lat !== "number" || typeof current.gps.lng !== "number") {
      next["gps-section"] = "GPS Location is required. Please capture GPS before submitting.";
    }

    // Required basics
    if (!current.jobName.trim()) next["jobName"] = "Job / Site is required.";
    if (!current.reportDate.trim()) next["reportDate"] = "Report Date is required.";

    // Checklist: every item must have answer. If No => issueDetail required.
    for (const it of current.checklist) {
      const ansKey = `checklist-answer-${it.id}`;
      const issueKey = `checklist-issue-${it.id}`;

      if (!it.answer) {
        next[ansKey] = `Checklist required: please answer "${it.label}" (Yes/No/N/A).`;
      }

      if (it.answer === "No") {
        const detail = (it.issueDetail ?? "").trim();
        if (!detail) {
          next[issueKey] = `Required: explain the issue for "${it.label}".`;
        }
      }
    }

    // Concerns: every item must have answer. If No => detail required.
    for (const c of current.concerns) {
      const ansKey = `concern-answer-${c.id}`;
      const detailKey = `concern-detail-${c.id}`;

      if (!c.answer) {
        next[ansKey] = `Concern required: please answer "${c.title}" (Yes/No/N/A).`;
      }

      if (c.answer === "No") {
        const detail = (c.detail ?? "").trim();
        if (!detail) {
          next[detailKey] = `Required: explain details for concern "${c.title}".`;
        }
      }
    }

    return { ok: Object.keys(next).length === 0, errors: next };
  }

  const derived = useMemo(() => validate(draft), [draft]);
  const errors = derived.errors;

  useEffect(() => {
    if (!showErrors) return;
    if (didAutoScrollRef.current) return;

    const keys = Object.keys(errors);
    if (keys.length === 0) return;

    didAutoScrollRef.current = true;
    scrollToField(keys[0]);
  }, [showErrors, errors]);

  function shouldShowFieldError(fieldId: string) {
    return !!errors[fieldId] && (showErrors || !!touched[fieldId]);
  }

  function markTouched(fieldId: string) {
    setTouched((t) => (t[fieldId] ? t : { ...t, [fieldId]: true }));
  }

  async function captureGps() {
    setGpsError(null);
    setCapturingGps(true);
    markTouched("gps-section");

    try {
      if (!navigator.geolocation) {
        setGpsError("Geolocation is not supported on this device/browser.");
        setCapturingGps(false);
        return;
      }

      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });

      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracyMeters = pos.coords.accuracy;

      const capturedAtIso = nowIso();
      const mapsUrl = buildMapsUrl(lat, lng);

      let address = "";
      try {
        address = await reverseGeocodeNominatim(lat, lng);
      } catch {
        address = "";
      }

      setDraft((d) => ({
        ...d,
        gps: {
          lat,
          lng,
          accuracyMeters,
          capturedAtIso,
          address: address || undefined,
          mapsUrl,
        },
      }));
    } catch (e: any) {
      const msg =
        e?.code === 1
          ? "Location permission denied. Please allow location access."
          : e?.code === 2
            ? "Location unavailable. Try again outside or with better signal."
            : e?.code === 3
              ? "Location request timed out. Try again."
              : "Failed to capture GPS. Try again.";
      setGpsError(msg);
    } finally {
      setCapturingGps(false);
    }
  }

  function setChecklistField(id: string, patch: Partial<ChecklistItem>) {
    setDraft((d) => ({
      ...d,
      checklist: d.checklist.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  }

  function setConcernField(id: string, patch: Partial<ConcernItem>) {
    setDraft((d) => ({
      ...d,
      concerns: d.concerns.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  }

  async function addChecklistPhoto(itemId: string, file: File) {
    const { dataUrl, type, size } = await fileToCompressedDataUrl(file);

    // Safety cap (per photo)
    const MAX_BYTES = 700 * 1024; // ~700KB
    if (size > MAX_BYTES) {
      alert(`Photo is too large even after compression (${formatBytes(size)}). Please take a closer photo and try again.`);
      return;
    }

    const photo: PhotoBlob = {
      id: safeId("ph"),
      name: file.name || "photo.jpg",
      type,
      size,
      dataUrl,
      capturedAtIso: nowIso(),
    };

    setDraft((d) => ({
      ...d,
      checklist: d.checklist.map((it) => {
        if (it.id !== itemId) return it;
        const prev = Array.isArray(it.photos) ? it.photos : [];
        // cap per question
        const next = [...prev, photo].slice(0, 2);
        return { ...it, photos: next };
      }),
    }));
  }

  async function addConcernPhoto(itemId: string, file: File) {
    const { dataUrl, type, size } = await fileToCompressedDataUrl(file);

    const MAX_BYTES = 700 * 1024;
    if (size > MAX_BYTES) {
      alert(`Photo is too large even after compression (${formatBytes(size)}). Please take a closer photo and try again.`);
      return;
    }

    const photo: PhotoBlob = {
      id: safeId("ph"),
      name: file.name || "photo.jpg",
      type,
      size,
      dataUrl,
      capturedAtIso: nowIso(),
    };

    setDraft((d) => ({
      ...d,
      concerns: d.concerns.map((it) => {
        if (it.id !== itemId) return it;
        const prev = Array.isArray(it.photos) ? it.photos : [];
        const next = [...prev, photo].slice(0, 2);
        return { ...it, photos: next };
      }),
    }));
  }

  function removeChecklistPhoto(itemId: string, photoId: string) {
    setDraft((d) => ({
      ...d,
      checklist: d.checklist.map((it) => {
        if (it.id !== itemId) return it;
        const prev = Array.isArray(it.photos) ? it.photos : [];
        return { ...it, photos: prev.filter((p) => p.id !== photoId) };
      }),
    }));
  }

  function removeConcernPhoto(itemId: string, photoId: string) {
    setDraft((d) => ({
      ...d,
      concerns: d.concerns.map((it) => {
        if (it.id !== itemId) return it;
        const prev = Array.isArray(it.photos) ? it.photos : [];
        return { ...it, photos: prev.filter((p) => p.id !== photoId) };
      }),
    }));
  }

  async function submit() {
    didAutoScrollRef.current = false;
    setShowErrors(true);

    const v = validate(draft);
    if (!v.ok) return;

    setSaving(true);

    try {
      const payload: any = {
        job_name: draft.jobName,
        report_date: draft.reportDate,
        notes: draft.notes,
        gps: draft.gps,
        checklist: draft.checklist,
        concerns: draft.concerns,
        photos: draft.photos ?? [],
        status: "submitted",
      };

      const res = await fetch("/api/reports", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        alert("Not logged in (session expired). Please log in again, then submit.");
        setSaving(false);
        return;
      }

      if (!res.ok || !data?.ok || !data?.report?.id) {
        const msg = data?.error ? String(data.error) : `Submit failed (${res.status}).`;
        alert(msg);
        setSaving(false);
        return;
      }

      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }

      router.push(`/reports/${data.report.id}`);
    } catch (e: any) {
      alert(e?.message ? String(e.message) : "Submit failed.");
    } finally {
      setSaving(false);
    }
  }

  const gpsHasError = shouldShowFieldError("gps-section");
  const remainingRequiredCount = Object.keys(errors).length;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">Daily Site Report (SM)</h1>
        <p className="text-sm text-gray-600">
          Live link: <span className="font-mono">/forms/daily-site-report</span>
        </p>
      </div>

      {(showErrors || Object.keys(touched).length > 0) && remainingRequiredCount > 0 && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <div className="font-medium">
            Remaining required items: <span className="font-mono">{remainingRequiredCount}</span>
          </div>
          <div className="mt-1 text-xs text-red-700">Red highlights show what must be completed.</div>
        </div>
      )}

      {showErrors && remainingRequiredCount > 0 && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <div className="font-medium">Please fix the highlighted required fields:</div>
          <ul className="mt-2 list-disc pl-5">
            {Object.entries(errors)
              .slice(0, 10)
              .map(([k, msg]) => (
                <li key={k}>
                  <button type="button" className="underline" onClick={() => scrollToField(k)}>
                    {msg}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* OVERVIEW */}
      <section className="rounded-md border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold">Overview</h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-gray-600">Job / Site (required)</label>
            <input
              id="jobName"
              className={cx(
                "w-full rounded-md border bg-white p-2 text-sm",
                shouldShowFieldError("jobName") ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
              )}
              value={draft.jobName}
              onBlur={() => markTouched("jobName")}
              onChange={(e) => setDraft((d) => ({ ...d, jobName: e.target.value }))}
              placeholder="Example: 206 Prospect"
            />
            {shouldShowFieldError("jobName") && <div className="mt-1 text-xs text-red-700">{errors["jobName"]}</div>}
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-600">Report Date (required)</label>
            <input
              id="reportDate"
              type="date"
              className={cx(
                "w-full rounded-md border bg-white p-2 text-sm",
                shouldShowFieldError("reportDate") ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
              )}
              value={draft.reportDate}
              onBlur={() => markTouched("reportDate")}
              onChange={(e) => setDraft((d) => ({ ...d, reportDate: e.target.value }))}
            />
            {shouldShowFieldError("reportDate") && (
              <div className="mt-1 text-xs text-red-700">{errors["reportDate"]}</div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-gray-600">Site Notes</label>
            <textarea
              className="w-full min-h-[90px] rounded-md border border-gray-300 bg-white p-2 text-sm"
              value={draft.notes}
              onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
              placeholder="Anything important from today…"
            />
          </div>
        </div>
      </section>

      {/* GPS (REQUIRED) */}
      <section
        className={cx(
          "mt-4 rounded-md border bg-white p-4",
          gpsHasError ? "border-red-300 ring-1 ring-red-200" : "border-gray-200"
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">GPS Location (required)</h2>
            <p className="text-xs text-gray-600">You must capture GPS before submitting.</p>
          </div>

          <button
            id="gps-section"
            type="button"
            onClick={captureGps}
            disabled={capturingGps}
            className={cx(
              "rounded-md px-3 py-2 text-sm font-medium",
              capturingGps ? "bg-gray-200 text-gray-700" : "bg-black text-white"
            )}
          >
            {capturingGps ? "Capturing..." : gps ? "Re-capture GPS" : "Capture GPS"}
          </button>
        </div>

        {gpsHasError && <div className="mt-2 text-sm text-red-700">{errors["gps-section"]}</div>}
        {gpsError && <div className="mt-2 text-sm text-red-700">{gpsError}</div>}

        <div className="mt-3 rounded-md border border-gray-100 bg-gray-50 p-3 text-sm text-gray-900 space-y-1">
          {!gps ? (
            <div>—</div>
          ) : (
            <>
              <div className="whitespace-pre-wrap">
                <span className="font-medium">Address:</span> {gps.address ? gps.address : "—"}
              </div>
              <div className="text-xs text-gray-700">
                <span className="font-medium">Captured at:</span>{" "}
                <span className="font-mono">{gps.capturedAtIso}</span>
              </div>
              <div className="text-xs text-gray-700">
                <span className="font-medium">GPS:</span>{" "}
                <span className="font-mono">
                  {gps.lat.toFixed(6)}, {gps.lng.toFixed(6)}
                </span>
                {typeof gps.accuracyMeters === "number" ? ` (±${Math.round(gps.accuracyMeters)}m)` : ""}
              </div>
              <div className="text-xs">
                <a
                  className="underline"
                  href={gps.mapsUrl || buildMapsUrl(gps.lat, gps.lng)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Google Maps
                </a>
              </div>
            </>
          )}
        </div>
      </section>

      {/* CHECKLIST */}
      <section className="mt-4 rounded-md border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold">Checklist (required answers)</h2>

        <div className="space-y-3">
          {draft.checklist.map((it, idx) => {
            const ansKey = `checklist-answer-${it.id}`;
            const issueKey = `checklist-issue-${it.id}`;

            const ansError = shouldShowFieldError(ansKey);
            const issueError = shouldShowFieldError(issueKey);
            const cardHasError = ansError || issueError;

            const photos = Array.isArray(it.photos) ? it.photos : [];

            return (
              <div
                key={it.id}
                className={cx(
                  "rounded-md border p-3",
                  cardHasError ? "border-red-300 ring-1 ring-red-200 bg-red-50/30" : "border-gray-200"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-sm font-medium text-gray-900">
                    {idx + 1}. {it.label}
                  </div>

                  <select
                    id={ansKey}
                    className={cx(
                      "rounded-md border bg-white p-2 text-sm",
                      ansError ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
                    )}
                    value={it.answer}
                    onBlur={() => markTouched(ansKey)}
                    onChange={(e) => {
                      const val = e.target.value as ChecklistItem["answer"];
                      markTouched(ansKey);
                      setChecklistField(it.id, { answer: val });
                    }}
                  >
                    <option value="">Select…</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>

                {ansError && <div className="mt-1 text-xs text-red-700">{errors[ansKey]}</div>}

                <div className="mt-2">
                  <label className="mb-1 block text-xs text-gray-600">Comment (optional)</label>
                  <textarea
                    className="w-full min-h-[54px] rounded-md border border-gray-300 bg-white p-2 text-sm"
                    value={it.comment ?? ""}
                    onChange={(e) => setChecklistField(it.id, { comment: e.target.value })}
                    placeholder="Optional comment…"
                  />
                </div>

                {/* ✅ Photos per checklist item */}
                <div className="mt-3 rounded-md border border-gray-200 bg-gray-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-gray-800">Photos for this item (optional)</div>
                    <div className="flex gap-2">
                      {/* Take Photo */}
                      <label className="cursor-pointer rounded-md bg-black px-3 py-1.5 text-xs text-white">
                        Take Photo
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = "";
                            if (!f) return;
                            try {
                              await addChecklistPhoto(it.id, f);
                            } catch (err: any) {
                              alert(err?.message ? String(err.message) : "Could not add photo.");
                            }
                          }}
                        />
                      </label>

                      {/* Upload Photo */}
                      <label className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 hover:bg-gray-100">
                        Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = "";
                            if (!f) return;
                            try {
                              await addChecklistPhoto(it.id, f);
                            } catch (err: any) {
                              alert(err?.message ? String(err.message) : "Could not add photo.");
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {photos.length === 0 ? (
                    <div className="mt-2 text-xs text-gray-600">No photos attached.</div>
                  ) : (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {photos.map((p) => (
                        <div key={p.id} className="rounded-md border border-gray-200 bg-white p-2">
                          <img
                            src={p.dataUrl}
                            alt={p.name}
                            className="h-40 w-full rounded object-cover"
                          />
                          <div className="mt-1 flex items-center justify-between text-[11px] text-gray-700">
                            <div className="truncate pr-2">{formatBytes(p.size)}</div>
                            <button
                              type="button"
                              className="text-red-700 underline"
                              onClick={() => removeChecklistPhoto(it.id, p.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-2 text-[11px] text-gray-600">
                    Tip: keep photos close-up. Max 2 photos per question.
                  </div>
                </div>

                {it.answer === "No" && (
                  <div className="mt-2">
                    <label className="mb-1 block text-xs text-gray-600">
                      Issue Detail (required when answer is No)
                    </label>
                    <textarea
                      id={issueKey}
                      className={cx(
                        "w-full min-h-[70px] rounded-md border bg-white p-2 text-sm",
                        issueError ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
                      )}
                      value={it.issueDetail ?? ""}
                      onBlur={() => markTouched(issueKey)}
                      onChange={(e) => {
                        markTouched(issueKey);
                        setChecklistField(it.id, { issueDetail: e.target.value });
                      }}
                      placeholder="Explain what is wrong, where it is, and what needs to be done…"
                    />
                    {issueError && <div className="mt-1 text-xs text-red-700">{errors[issueKey]}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* CONCERNS */}
      <section className="mt-4 rounded-md border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold">Concerns (required answers)</h2>

        <div className="space-y-3">
          {draft.concerns.map((c, idx) => {
            const ansKey = `concern-answer-${c.id}`;
            const detailKey = `concern-detail-${c.id}`;

            const ansError = shouldShowFieldError(ansKey);
            const detailError = shouldShowFieldError(detailKey);
            const cardHasError = ansError || detailError;

            const photos = Array.isArray(c.photos) ? c.photos : [];

            return (
              <div
                key={c.id}
                className={cx(
                  "rounded-md border p-3",
                  cardHasError ? "border-red-300 ring-1 ring-red-200 bg-red-50/30" : "border-gray-200"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-sm font-medium text-gray-900">
                    {idx + 1}. {c.title}
                  </div>

                  <select
                    id={ansKey}
                    className={cx(
                      "rounded-md border bg-white p-2 text-sm",
                      ansError ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
                    )}
                    value={c.answer}
                    onBlur={() => markTouched(ansKey)}
                    onChange={(e) => {
                      const val = e.target.value as ConcernItem["answer"];
                      markTouched(ansKey);
                      setConcernField(c.id, { answer: val });
                    }}
                  >
                    <option value="">Select…</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>

                {ansError && <div className="mt-1 text-xs text-red-700">{errors[ansKey]}</div>}

                {/* ✅ Photos per concern item */}
                <div className="mt-3 rounded-md border border-gray-200 bg-gray-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-gray-800">Photos for this item (optional)</div>
                    <div className="flex gap-2">
                      <label className="cursor-pointer rounded-md bg-black px-3 py-1.5 text-xs text-white">
                        Take Photo
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = "";
                            if (!f) return;
                            try {
                              await addConcernPhoto(c.id, f);
                            } catch (err: any) {
                              alert(err?.message ? String(err.message) : "Could not add photo.");
                            }
                          }}
                        />
                      </label>

                      <label className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 hover:bg-gray-100">
                        Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = "";
                            if (!f) return;
                            try {
                              await addConcernPhoto(c.id, f);
                            } catch (err: any) {
                              alert(err?.message ? String(err.message) : "Could not add photo.");
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {photos.length === 0 ? (
                    <div className="mt-2 text-xs text-gray-600">No photos attached.</div>
                  ) : (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {photos.map((p) => (
                        <div key={p.id} className="rounded-md border border-gray-200 bg-white p-2">
                          <img
                            src={p.dataUrl}
                            alt={p.name}
                            className="h-40 w-full rounded object-cover"
                          />
                          <div className="mt-1 flex items-center justify-between text-[11px] text-gray-700">
                            <div className="truncate pr-2">{formatBytes(p.size)}</div>
                            <button
                              type="button"
                              className="text-red-700 underline"
                              onClick={() => removeConcernPhoto(c.id, p.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-2 text-[11px] text-gray-600">
                    Tip: keep photos close-up. Max 2 photos per question.
                  </div>
                </div>

                {c.answer === "No" && (
                  <div className="mt-2">
                    <label className="mb-1 block text-xs text-gray-600">Detail (required when answer is No)</label>
                    <textarea
                      id={detailKey}
                      className={cx(
                        "w-full min-h-[70px] rounded-md border bg-white p-2 text-sm",
                        detailError ? "border-red-300 ring-1 ring-red-200" : "border-gray-300"
                      )}
                      value={c.detail ?? ""}
                      onBlur={() => markTouched(detailKey)}
                      onChange={(e) => {
                        markTouched(detailKey);
                        setConcernField(c.id, { detail: e.target.value });
                      }}
                      placeholder="Explain what happened and what needs to be done…"
                    />
                    {detailError && <div className="mt-1 text-xs text-red-700">{errors[detailKey]}</div>}
                  </div>
                )}

                <div className="mt-2">
                  <label className="mb-1 block text-xs text-gray-600">Notes (optional)</label>
                  <textarea
                    className="w-full min-h-[54px] rounded-md border border-gray-300 bg-white p-2 text-sm"
                    value={c.notes ?? ""}
                    onChange={(e) => setConcernField(c.id, { notes: e.target.value })}
                    placeholder="Optional notes…"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SUBMIT */}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className={cx(
            "rounded-md px-4 py-2 text-sm font-medium",
            saving ? "bg-gray-200 text-gray-700" : "bg-black text-white"
          )}
        >
          {saving ? "Submitting..." : "Submit Report"}
        </button>

        <button
          type="button"
          onClick={() => {
            setShowErrors(false);
            didAutoScrollRef.current = false;
            setTouched({});
          }}
          className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50"
        >
          Clear Validation Highlights
        </button>
      </div>
    </div>
  );
}
