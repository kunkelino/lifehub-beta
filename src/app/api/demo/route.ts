import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { ensureAuthMigrated, getAuth } from "@/lib/auth";
import { ensureUserDefaults } from "@/lib/seed";

/**
 * Creates a fresh isolated investor/client demo account with its own Postgres rows
 * and signs the visitor in immediately so they can test LifeHub privately.
 */
export async function POST(req: Request) {
  try {
    await ensureAuthMigrated();
    const suffix = randomBytes(4).toString("hex");
    const email = `demo-${suffix}@demo.lifehub.local`;
    const password = randomBytes(12).toString("base64url");
    const name = `Guest ${suffix.toUpperCase()}`;

    const res = await getAuth().api.signUpEmail({
      body: { email, password, name },
      headers: req.headers,
      asResponse: true,
    });

    if (!res.ok) {
      const errBody = await res.text();
      return NextResponse.json(
        { error: errBody || "Could not create demo account." },
        { status: 500 }
      );
    }

    const data = await res.json();
    if (data?.user?.id) {
      await ensureUserDefaults(data.user.id, { seedSampleWorkspace: true });
    }

    const out = NextResponse.json({ ok: true, user: data?.user || null });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      out.headers.set("set-cookie", setCookie);
    }
    return out;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Demo setup failed." },
      { status: 500 }
    );
  }
}
