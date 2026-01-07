"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ApiOk = { ok: true; message?: string };
type ApiErr = { ok: false; error?: string; errorId?: string };

function safeJsonParse(text: string) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export default function LoginPage() {
  const router = useRouter();

  // Login form
  const [email, setEmail] = useState("sm@test.local");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auth state
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  // Forgot / reset UI
  const [showHelp, setShowHelp] = useState(false);
  const [helpEmail, setHelpEmail] = useState("");
  const [helpBusy, setHelpBusy] = useState(false);
  const [helpMsg, setHelpMsg] = useState<string | null>(null);

  const normalizedHelpEmail = useMemo(() => helpEmail.trim(), [helpEmail]);

  // Check if already logged in
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setLoggedIn(d?.ok === true))
      .catch(() => setLoggedIn(false));
  }, []);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const text = await res.text();
      const data = safeJsonParse(text) as ApiOk | ApiErr | null;

      if (!res.ok || (data && (data as any).ok === false)) {
        throw new Error((data as any)?.error || `Login failed (${res.status})`);
      }

      router.push("/reports");
    } catch (err: any) {
      setError(err?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function onLogout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    router.refresh();
  }

  async function requestPasswordReset() {
    setHelpMsg(null);
    if (!normalizedHelpEmail) {
      setHelpMsg("Please enter your email first.");
      return;
    }

    setHelpBusy(true);
    try {
      // If you later implement this endpoint, the UI will just start working.
      const res = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: normalizedHelpEmail }),
      });

      const text = await res.text();
      const data = safeJsonParse(text) as ApiOk | ApiErr | null;

      if (res.ok && data?.ok === true) {
        setHelpMsg(
          data?.message ||
            "If that email exists, a password reset link has been sent."
        );
        return;
      }

      // If endpoint doesn't exist yet, show a clear instruction.
      if (res.status === 404 || res.status === 405) {
        setHelpMsg(
          "Password reset service is not set up yet in this app. Please contact the GM/Admin to reset your password."
        );
        return;
      }

      setHelpMsg((data as any)?.error || `Reset request failed (${res.status})`);
    } catch {
      setHelpMsg("Reset request failed. Please contact the GM/Admin.");
    } finally {
      setHelpBusy(false);
    }
  }

  async function requestUsernameReminder() {
    setHelpMsg(null);
    if (!normalizedHelpEmail) {
      setHelpMsg("Please enter your email first.");
      return;
    }

    setHelpBusy(true);
    try {
      // If you later implement this endpoint, the UI will just start working.
      const res = await fetch("/api/auth/request-username-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: normalizedHelpEmail }),
      });

      const text = await res.text();
      const data = safeJsonParse(text) as ApiOk | ApiErr | null;

      if (res.ok && data?.ok === true) {
        setHelpMsg(
          data?.message ||
            "If that email exists, a username reminder has been sent."
        );
        return;
      }

      // If endpoint doesn't exist yet, show a clear instruction.
      if (res.status === 404 || res.status === 405) {
        setHelpMsg(
          "Username reminder service is not set up yet in this app. Please contact the GM/Admin for your username."
        );
        return;
      }

      setHelpMsg(
        (data as any)?.error || `Username request failed (${res.status})`
      );
    } catch {
      setHelpMsg("Username request failed. Please contact the GM/Admin.");
    } finally {
      setHelpBusy(false);
    }
  }

  // Still checking auth
  if (loggedIn === null) {
    return <div className="p-6">Checking login…</div>;
  }

  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-3xl font-extrabold text-center">ARTISTIC</h1>
      <p className="mb-6 text-center text-gray-600">Daily Site Reports</p>

      {loggedIn ? (
        <div className="space-y-4 text-center">
          <div className="flex justify-center gap-3">
            <button
              onClick={() => router.push("/sm")}
              className="rounded-md border px-4 py-2 font-semibold"
            >
              SM PORTAL
            </button>
            <button
              onClick={() => router.push("/gm")}
              className="rounded-md border px-4 py-2 font-semibold"
            >
              GM PORTAL
            </button>
            <button
              onClick={onLogout}
              className="rounded-md border border-red-500 px-4 py-2 font-semibold text-red-600"
            >
              LOG OUT
            </button>
          </div>

          <div className="text-sm text-gray-600">
            You are logged in.
            <div className="mt-2">
              <button
                onClick={() => router.push("/reports")}
                className="underline"
              >
                Go to Reports
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <h2 className="mb-4 text-xl font-semibold text-center">Login</h2>

          <form onSubmit={onLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium">Email</label>
              <input
                type="email"
                required
                className="mt-1 w-full rounded-md border p-2"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Password</label>
              <input
                type="password"
                required
                className="mt-1 w-full rounded-md border p-2"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-black py-2 text-white disabled:opacity-60"
            >
              {loading ? "Logging in…" : "Login"}
            </button>

            {/* Forgot links */}
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setShowHelp((v) => !v);
                  setHelpMsg(null);
                  setHelpEmail(email || "");
                }}
              >
                Forgot username / password?
              </button>

              <button
                type="button"
                className="underline"
                onClick={() => {
                  setEmail("sm@test.local");
                  setPassword("");
                }}
              >
                Clear
              </button>
            </div>
          </form>

          {/* Help panel */}
          {showHelp && (
            <div className="mt-6 rounded-md border p-4">
              <h3 className="text-base font-semibold">
                Forgot Username / Reset Password
              </h3>
              <p className="mt-1 text-sm text-gray-600">
                Enter your email. If the reset services are enabled on the
                server, you’ll receive an email. If not, the message will tell
                you to contact the GM/Admin.
              </p>

              <div className="mt-3">
                <label className="block text-sm font-medium">Email</label>
                <input
                  type="email"
                  className="mt-1 w-full rounded-md border p-2"
                  value={helpEmail}
                  onChange={(e) => setHelpEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={helpBusy}
                  onClick={requestUsernameReminder}
                  className="flex-1 rounded-md border px-3 py-2 text-sm font-semibold disabled:opacity-60"
                >
                  {helpBusy ? "Working…" : "Email me my username"}
                </button>

                <button
                  type="button"
                  disabled={helpBusy}
                  onClick={requestPasswordReset}
                  className="flex-1 rounded-md border px-3 py-2 text-sm font-semibold disabled:opacity-60"
                >
                  {helpBusy ? "Working…" : "Send password reset link"}
                </button>
              </div>

              {helpMsg && (
                <div className="mt-3 rounded-md border bg-gray-50 p-3 text-sm text-gray-800">
                  {helpMsg}
                </div>
              )}
            </div>
          )}

          <div className="mt-6 text-center text-xs text-gray-500">
            After login redirects to: <span className="font-mono">/reports</span>
          </div>
        </>
      )}
    </div>
  );
}
