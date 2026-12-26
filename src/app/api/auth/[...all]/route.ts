import { NextResponse } from "next/server";
import { ensureAuthMigrated, getAuth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export async function GET(req: Request) {
  try {
    await ensureAuthMigrated();
    return toNextJsHandler(getAuth()).GET(req);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Auth service unavailable." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureAuthMigrated();
    return toNextJsHandler(getAuth()).POST(req);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Auth service unavailable." },
      { status: 500 }
    );
  }
}
