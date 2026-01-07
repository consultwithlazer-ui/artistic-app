"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type MeOk = { ok: true; user?: any };
type MeErr = { ok: false; error?: string };

type ResetOk = { ok: true; message?: string };
type ResetErr = { ok: false; error?: string; errorId?: string };

function safeJson(text: string) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export default function ResetPasswordPage() {
  const router = useRouter();

  const [meLoading, setMeLoading] = useState(true);
  const [meOk, setMeOk] = useState(false);
  const [meUser, setMeUser] = useState<any>(null);

  const [targetEmail, setTargetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/auth/me", { credentials: "include" });
        const d = (await r.json().catch(() => null)) as MeOk | MeErr | null;
        if (r.ok && d && (d as any).ok === true) {
          setMeOk(true);
          setMeUser((d as any).user || null);
        } else {
          setMeOk(false);
        }
      } catch {
        setMeOk(false);
      } finally {
        setMeLoading(false);
      }
    })();
  }, []);

  async function onReset(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);

    const email = targetEmail.trim().toLowerCase();

    if (!email) {
      setErr("Please enter the user's email.");
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErr("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setErr("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/reset-user-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, newPassword }),
      });

      const text = await res.text();
      const data = safeJson(text) as ResetOk | ResetErr | null;

      if (res.ok && data && (data as any).ok === true) {
        setMsg((data as any).message || "Password reset successfully.");
        setTargetEmail("");
        setNewPassword("");
        setConfirm("");
        return;
      }

      // Helpful message if backend route not created yet
      if (res.status === 404) {
        setErr(
          "Reset API route not found (404). The page is installed, but the backend reset endpoint is not added yet."
        );
        return;
      }

      setErr((data as any)?.error || `Reset failed (${res.status})`);
    } catch {
      setErr("Reset failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (meLoading) {
    return <div className="p-6">Checking access…</div>;
  }

  if (!meOk) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <h1 className="text-2xl font-semibold">Reset User Password</h1>
        <div className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          You are not logged in. Please login first.
        </div>
        <div className="mt-4">
          <button
            className="rounded-md border px-4 py-2"
            onClick={() => router.push("/login")}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Reset User Password</h1>
          <p className="mt-1 text-sm text-gray-600">
            GM/Admin tool — sets a new password for a user (cannot reveal the old password).
          </p>
        </div>

        <button
          className="rounded-md border px-3 py-2 text-sm"
          onClick={() => router.push("/gm")}
        >
          Back to GM
        </button>
      </div>

      <div className="mt-4 rounded-md border bg-gray-50 p-3 text-xs text-gray-700">
        Logged in as: <span className="font-mono">{meUser?.email || "unknown"}</span>
      </div>

      <form onSubmit={onReset} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium">User Email</label>
          <input
            className="mt-1 w-full rounded-md border p-2"
            value={targetEmail}
            onChange={(e) => setTargetEmail(e.target.value)}
            placeholder="user@example.com"
          />
        </div>

        <div>
          <label className="block text-sm font-medium">New Password</label>
          <input
            type="password"
            className="mt-1 w-full rounded-md border p-2"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
          />
        </div>

        <div>
          <label className="block text-sm font-medium">Confirm Password</label>
          <input
            type="password"
            className="mt-1 w-full rounded-md border p-2"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter new password"
          />
        </div>

        {msg ? (
          <div className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
            {msg}
          </div>
        ) : null}

        {err ? (
          <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {err}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-black py-2 text-white disabled:opacity-60"
        >
          {busy ? "Resetting…" : "Reset Password"}
        </button>

        <p className="text-xs text-gray-500">
          This page calls: <span className="font-mono">POST /api/admin/reset-user-password</span>
        </p>
      </form>
    </div>
  );
}
