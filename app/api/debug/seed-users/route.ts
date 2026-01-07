import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { sql } from "@vercel/postgres";

export async function POST() {
  const smEmail = "sm@test.local";
  const smPassword = "TestSM123!";

  const gmEmail = "gm@test.local";
  const gmPassword = "TestGM123!";

  const smHash = await bcrypt.hash(smPassword, 10);
  const gmHash = await bcrypt.hash(gmPassword, 10);

  await sql`
    insert into users (email, password_hash, role)
    values (${smEmail}, ${smHash}, 'SM')
    on conflict (email) do nothing
  `;

  await sql`
    insert into users (email, password_hash, role)
    values (${gmEmail}, ${gmHash}, 'GM')
    on conflict (email) do nothing
  `;

  return NextResponse.json({
    ok: true,
    users: [
      { role: "SM", email: smEmail, password: smPassword },
      { role: "GM", email: gmEmail, password: gmPassword }
    ],
  });
}
