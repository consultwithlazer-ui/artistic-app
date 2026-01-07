"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [tokenPreview, setTokenPreview] = useState<string>("");

  useEffect(() => {
    const t = localStorage.getItem("auth_token") || "";
    setTokenPreview(t ? `${t.slice(0, 18)}...` : "(none)");
  }, []);

  async function onLogout() {
    setMsg("");

    try {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    } finally {
      localStorage.removeItem("auth_token");
      router.push("/login");
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: 16 }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>Home</h1>

      <p style={{ marginBottom: 12 }}>
        You are on <code>/home</code>. This page is here so we can later redirect
        after login and then lock it down.
      </p>

      <div style={{ padding: 12, border: "1px solid #ccc", marginBottom: 12 }}>
        <div style={{ marginBottom: 6 }}>
          <strong>Token (preview):</strong> <code>{tokenPreview}</code>
        </div>
        <div style={{ fontSize: 12, opacity: 0.8 }}>
          (We’ll switch to httpOnly cookies later if you choose.)
        </div>
      </div>

      <button onClick={onLogout} style={{ padding: 12, cursor: "pointer" }}>
        Logout
      </button>

      {msg ? (
        <div style={{ marginTop: 14, padding: 10, border: "1px solid #ccc" }}>
          {msg}
        </div>
      ) : null}
    </div>
  );
}
