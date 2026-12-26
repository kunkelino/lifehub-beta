import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { ensureLifehubSchema } from "@/db/bootstrap";
import { lifehubConnections } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import type { GoogleTokenPayload } from "./providers/google";
import type { MicrosoftTokenPayload } from "./providers/microsoft";
import type { AppleConnectionPayload } from "./providers/apple";
import type { ImapSmtpConfig } from "./providers/imap-shared";

export type ProviderName = "google" | "microsoft" | "apple" | "imap";

export interface ConnectionSummary {
  provider: ProviderName;
  connected: boolean;
  accountEmail: string;
  metadata: Record<string, unknown>;
}

export async function getConnection<T>(
  userId: string,
  provider: ProviderName
): Promise<{ accountEmail: string; payload: T; metadata: Record<string, unknown> } | null> {
  await ensureLifehubSchema();
  const db = getDb();
  const rows = await db
    .select()
    .from(lifehubConnections)
    .where(
      and(
        eq(lifehubConnections.userId, userId),
        eq(lifehubConnections.provider, provider)
      )
    );
  const row = rows[0];
  if (!row) return null;
  return {
    accountEmail: row.accountEmail,
    payload: decryptSecret<T>(row.encryptedPayload),
    metadata: JSON.parse(row.metadataJson || "{}") as Record<string, unknown>,
  };
}

export async function saveConnection(
  userId: string,
  provider: ProviderName,
  accountEmail: string,
  payload: GoogleTokenPayload | MicrosoftTokenPayload | AppleConnectionPayload | ImapSmtpConfig,
  metadata: Record<string, unknown> = {}
) {
  await ensureLifehubSchema();
  const db = getDb();
  const now = Date.now();
  const encrypted = encryptSecret(payload);
  const existing = await db
    .select()
    .from(lifehubConnections)
    .where(
      and(
        eq(lifehubConnections.userId, userId),
        eq(lifehubConnections.provider, provider)
      )
    );
  if (existing[0]) {
    await db
      .update(lifehubConnections)
      .set({
        accountEmail,
        encryptedPayload: encrypted,
        metadataJson: JSON.stringify(metadata),
        updatedAt: now,
      })
      .where(eq(lifehubConnections.id, existing[0].id));
  } else {
    await db.insert(lifehubConnections).values({
      id: randomUUID(),
      userId,
      provider,
      accountEmail,
      encryptedPayload: encrypted,
      metadataJson: JSON.stringify(metadata),
      updatedAt: now,
    });
  }
}

export async function deleteConnection(userId: string, provider: ProviderName) {
  await ensureLifehubSchema();
  const db = getDb();
  await db
    .delete(lifehubConnections)
    .where(
      and(
        eq(lifehubConnections.userId, userId),
        eq(lifehubConnections.provider, provider)
      )
    );
}

export async function listConnectionSummaries(
  userId: string
): Promise<Record<ProviderName, ConnectionSummary>> {
  await ensureLifehubSchema();
  const db = getDb();
  const rows = await db
    .select()
    .from(lifehubConnections)
    .where(eq(lifehubConnections.userId, userId));

  const map: Record<ProviderName, ConnectionSummary> = {
    google: { provider: "google", connected: false, accountEmail: "", metadata: {} },
    microsoft: { provider: "microsoft", connected: false, accountEmail: "", metadata: {} },
    apple: { provider: "apple", connected: false, accountEmail: "", metadata: {} },
    imap: { provider: "imap", connected: false, accountEmail: "", metadata: {} },
  };
  for (const r of rows) {
    const p = r.provider as ProviderName;
    if (p in map) {
      map[p] = {
        provider: p,
        connected: true,
        accountEmail: r.accountEmail,
        metadata: JSON.parse(r.metadataJson || "{}") as Record<string, unknown>,
      };
    }
  }
  return map;
}

export function getBaseUrl(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || url.host;
  return `${proto}://${host}`;
}
