"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Role = "sm" | "gm";

function normalizeRole(v: any): Role | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  if (s === "sm") return "sm";
  if (s === "gm") return "gm";
  return null;
}

function extractRoleAndId(data: any): { id: string; role: Role } | null {
  if (!data || typeof data !== "object") return null;

  // Shape A: { id, role }
  {
    const role = normalizeRole((data as any).role);
    if (typeof (data as any).id === "string" && role) {
      return { id: (data as any).id, role };
    }
  }

  // Shape B: { user: { id, role } }
  if ((data as any).user && typeof (data as any).user === "object") {
    const u = (data as any).user;
    const role = normalizeRole(u.role);
    if (typeof u.id === "string" && role) {
      return { id: u.id, role };
    }
  }

  // Shape C: { me: { id, role } }
  if ((data as any).me && typeof (data as any).me === "object") {
    const m = (data as any).me;
    const role = normalizeRole(m.role);
    if (typeof m.id === "string" && role) {
      return { id: m.id, role };
    }
  }

  // Shape D: { ok: true, id, role }
  if ((data as any).ok === true) {
    const role = normalizeRole((data as any).role);
    if (typeof (data as any).id === "string" && role) {
      return { id: (data as any).id, role };
    }
  }

  // Shape E: { ok: true, user: { id, role } }
  if ((data as any).ok === true && (data as any).user && typeof (data as any).user === "object") {
    const u = (data as any).user;
    const role = normalizeRole(u.role);
    if (typeof u.id === "string" && role) {
      return { id: u.id, role };
    }
  }

  return null;
}

export default function PortalRouterPage() {
  const router = useRouter();
  const [msg, setMsg] = useState("Checking your access...");
  const [debug, setDebug] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        setMsg("Checking your access...");

        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (cancelled) return;

        if (res.status === 401) {
          setMsg("Not logged in. Redirecting to login...");
          router.replace("/login");
          return;
        }

        const contentType = res.headers.get("content-type") || "";

        if (!contentType.toLowerCase().includes("application/json")) {
          const text = await res.text();
          if (cancelled) return;
          setMsg("Unexpected response from /api/auth/me (not JSON).");
          setDebug(text.slice(0, 2000));
          return;
        }

        const data = await res.json();
        if (cancelled) return;

        const extracted = extractRoleAndId(data);
        if (!extracted) {
          setMsg("Unexpected JSON shape from /api/auth/me.");
          setDebug(JSON.stringify(data, null, 2));
          return;
        }

        setMsg("Redirecting...");

        if (extracted.role === "gm") router.replace("/gm");
        else router.replace("/sm");
      } catch (e: any) {
        if (cancelled) return;
        setMsg("Error while checking session.");
        setDebug(e?.message ? String(e.message) : "Unknown error");
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-xl font-semibold">Loading portal…</h1>
      <p className="mt-2 text-sm text-gray-700">{msg}</p>

      {debug ? (
        <div className="mt-4">
          <div className="text-sm font-semibold text-gray-900">Debug output</div>
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-800">
            {debug}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
