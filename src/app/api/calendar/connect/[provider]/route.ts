import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getDb } from "@/db";
import { ensureLifehubSchema } from "@/db/bootstrap";
import { lifehubOauthStates } from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { deleteConnection, getBaseUrl, saveConnection, type ProviderName } from "@/lib/connections";
import { buildGoogleAuthUrl } from "@/lib/providers/google";
import { buildMicrosoftAuthUrl } from "@/lib/providers/microsoft";
import { discoverAppleCalendars } from "@/lib/providers/apple";
import { verifyImapCredentials, type ImapSmtpConfig } from "@/lib/providers/imap-shared";

export async function GET(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", getBaseUrl(req)));
  }
  const { provider } = await context.params;
  if (provider !== "google" && provider !== "microsoft") {
    return NextResponse.json({ error: "Unsupported OAuth provider" }, { status: 400 });
  }

  try {
    await ensureLifehubSchema();
    const state = randomBytes(32).toString("base64url");
    const db = getDb();
    await db.insert(lifehubOauthStates).values({
      state,
      userId: user.id,
      provider,
      expiresAt: Date.now() + 10 * 60_000,
    });

    const baseUrl = getBaseUrl(req);
    const authUrl =
      provider === "google"
        ? buildGoogleAuthUrl(baseUrl, state)
        : buildMicrosoftAuthUrl(baseUrl, state);

    return NextResponse.redirect(authUrl);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Could not start sign-in";
    return NextResponse.redirect(
      new URL(`/hub?tab=calendar&calError=${encodeURIComponent(msg)}`, getBaseUrl(req))
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { provider } = await context.params;
  if (provider !== "apple" && provider !== "imap") {
    return NextResponse.json({ error: "Use GET for OAuth providers" }, { status: 400 });
  }

  try {
    const body = await req.json();
    if (provider === "imap") {
      const email = String(body.email || "").trim();
      const password = String(body.password || "").trim();
      const imapHost = String(body.imapHost || "").trim();
      const imapPort = Number(body.imapPort || 993);
      const smtpHost = String(body.smtpHost || "").trim();
      const smtpPort = Number(body.smtpPort || 465);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || !imapHost || !smtpHost) {
        return NextResponse.json(
          { error: "Email, password/app password, IMAP host, and SMTP host are required." },
          { status: 400 }
        );
      }
      const cfg: ImapSmtpConfig = {
        provider: "imap",
        email,
        password,
        imapHost,
        imapPort,
        smtpHost,
        smtpPort,
      };
      await verifyImapCredentials(cfg);
      await saveConnection(user.id, "imap", email, cfg, { imapHost, smtpHost });
      return NextResponse.json({ ok: true, connected: true, accountEmail: email });
    }

    const appleId = String(body.appleId || "").trim();
    const appPassword = String(body.appPassword || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId)) {
      return NextResponse.json(
        { error: "Enter your full Apple ID email address (e.g. name@icloud.com)." },
        { status: 400 }
      );
    }
    if (!appPassword) {
      return NextResponse.json(
        { error: "Enter an app-specific password generated at account.apple.com." },
        { status: 400 }
      );
    }

    const discovered = await discoverAppleCalendars(appleId, appPassword);
    await saveConnection(user.id, "apple", appleId, discovered, {
      calendarsFound: discovered.calendarUrls.length,
    });
    return NextResponse.json({ ok: true, connected: true, accountEmail: appleId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Apple connection failed." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { provider } = await context.params;
  if (provider !== "google" && provider !== "microsoft" && provider !== "apple" && provider !== "imap") {
    return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
  }
  await deleteConnection(user.id, provider as ProviderName);
  return NextResponse.json({ ok: true });
}
