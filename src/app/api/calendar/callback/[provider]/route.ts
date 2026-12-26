import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureLifehubSchema } from "@/db/bootstrap";
import { lifehubOauthStates } from "@/db/schema";
import { getBaseUrl, getConnection, saveConnection } from "@/lib/connections";
import { exchangeGoogleCode, type GoogleTokenPayload } from "@/lib/providers/google";
import { exchangeMicrosoftCode, type MicrosoftTokenPayload } from "@/lib/providers/microsoft";

export async function GET(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const baseUrl = getBaseUrl(req);
  const { provider } = await context.params;

  try {
    if (provider !== "google" && provider !== "microsoft") {
      throw new Error("Unsupported OAuth callback provider.");
    }
    const url = new URL(req.url);
    const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (oauthError) {
      throw new Error(`Authorization was declined: ${oauthError}`);
    }
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    if (!code || !state) {
      throw new Error("Missing authorization code or state.");
    }

    await ensureLifehubSchema();
    const db = getDb();
    const rows = await db
      .select()
      .from(lifehubOauthStates)
      .where(eq(lifehubOauthStates.state, state));
    const savedState = rows[0];
    if (
      !savedState ||
      savedState.provider !== provider ||
      savedState.expiresAt < Date.now()
    ) {
      throw new Error("Authorization session expired. Please try connecting again.");
    }

    await db.delete(lifehubOauthStates).where(eq(lifehubOauthStates.state, state));

    if (provider === "google") {
      const prev = await getConnection<GoogleTokenPayload>(savedState.userId, "google");
      const exchanged = await exchangeGoogleCode(baseUrl, code);
      const refreshToken = exchanged.refreshToken || prev?.payload.refreshToken || "";
      if (!refreshToken) {
        throw new Error(
          "Google did not return a refresh token. Revoke LifeHub access in your Google Account and reconnect."
        );
      }
      const email = exchanged.email || prev?.accountEmail || "";
      await saveConnection(
        savedState.userId,
        "google",
        email,
        { refreshToken, email, scopes: exchanged.scopes },
        { scopes: exchanged.scopes }
      );
    } else {
      const prev = await getConnection<MicrosoftTokenPayload>(savedState.userId, "microsoft");
      const exchanged = await exchangeMicrosoftCode(baseUrl, code);
      const refreshToken = exchanged.refreshToken || prev?.payload.refreshToken || "";
      if (!refreshToken) {
        throw new Error("Microsoft did not return a refresh token. Please try connecting again.");
      }
      const email = exchanged.email || prev?.accountEmail || "";
      await saveConnection(savedState.userId, "microsoft", email, {
        refreshToken,
        email,
      });
    }

    return NextResponse.redirect(
      new URL(`/hub?tab=calendar&connected=${provider}`, baseUrl)
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Connection failed.";
    return NextResponse.redirect(
      new URL(`/hub?tab=calendar&calError=${encodeURIComponent(msg)}`, baseUrl)
    );
  }
}
