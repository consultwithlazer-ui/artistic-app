import { NextResponse } from "next/server";

function maskDbUrl(url: string) {
  try {
    const u = new URL(url);
    // mask user/pass
    if (u.username) u.username = "USER";
    if (u.password) u.password = "PASSWORD";
    return u.toString();
  } catch {
    // If it isn't a valid URL, just return first 40 chars
    return url.slice(0, 40) + (url.length > 40 ? "..." : "");
  }
}

export async function GET() {
  const raw = process.env.DATABASE_URL || "";
  const rawPg = process.env.POSTGRES_URL || "";
  const rawDb = process.env.DATABASE_URL || "";

  return NextResponse.json({
    ok: true,
    has_DATABASE_URL: Boolean(process.env.DATABASE_URL),
    has_POSTGRES_URL: Boolean(process.env.POSTGRES_URL),
    DATABASE_URL_masked: rawDb ? maskDbUrl(rawDb) : null,
    POSTGRES_URL_masked: rawPg ? maskDbUrl(rawPg) : null,
    // also show the hostname that Node will resolve
    database_host: (() => {
      try {
        return rawDb ? new URL(rawDb).hostname : null;
      } catch {
        return null;
      }
    })(),
  });
}
