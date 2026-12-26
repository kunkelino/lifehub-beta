import { NextResponse } from "next/server";
import { getSql } from "@/db";

export async function GET() {
  const configured = {
    database: Boolean(process.env.DATABASE_URL),
    authSecret: Boolean(process.env.BETTER_AUTH_SECRET),
    googleOAuth: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    microsoftOAuth: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
    gmailScopeEnabled: process.env.GOOGLE_INCLUDE_GMAIL === "true",
  };
  try {
    if (configured.database) {
      const sql = getSql();
      await sql`SELECT 1`;
    }
    return NextResponse.json({ ok: true, configured });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        configured,
        error: error instanceof Error ? error.message : "Database check failed",
      },
      { status: 500 }
    );
  }
}
