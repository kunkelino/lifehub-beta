import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { ensureLifehubSchema } from "@/db/bootstrap";
import { lifehubEvents } from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { getConnection } from "@/lib/connections";
import {
  deleteGoogleEvent,
  listGoogleEvents,
  upsertGoogleEvent,
  type CalendarEventDTO,
  type GoogleTokenPayload,
} from "@/lib/providers/google";
import {
  deleteMicrosoftEvent,
  listMicrosoftEvents,
  upsertMicrosoftEvent,
  type MicrosoftTokenPayload,
} from "@/lib/providers/microsoft";
import {
  deleteAppleEvent,
  listAppleEvents,
  upsertAppleEvent,
  type AppleConnectionPayload,
} from "@/lib/providers/apple";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureLifehubSchema();
  const db = getDb();

  const [localRows, googleConn, msConn, appleConn] = await Promise.all([
    db
      .select()
      .from(lifehubEvents)
      .where(eq(lifehubEvents.userId, user.id))
      .orderBy(asc(lifehubEvents.date), asc(lifehubEvents.time)),
    getConnection<GoogleTokenPayload>(user.id, "google"),
    getConnection<MicrosoftTokenPayload>(user.id, "microsoft"),
    getConnection<AppleConnectionPayload>(user.id, "apple"),
  ]);

  const syncedGoogleIds = new Set(localRows.map((r) => r.googleEventId).filter(Boolean));
  const syncedOutlookIds = new Set(localRows.map((r) => r.outlookEventId).filter(Boolean));
  const syncedLocalIds = new Set(localRows.map((r) => r.id));

  const providerErrors: Record<string, string> = {};
  const [gRes, mRes, aRes] = await Promise.allSettled([
    googleConn ? listGoogleEvents(googleConn.payload.refreshToken) : Promise.resolve([]),
    msConn ? listMicrosoftEvents(msConn.payload.refreshToken) : Promise.resolve([]),
    appleConn ? listAppleEvents(appleConn.payload) : Promise.resolve([]),
  ]);

  const remoteEvents: CalendarEventDTO[] = [];
  if (gRes.status === "fulfilled") {
    remoteEvents.push(...gRes.value.filter((ev) => !syncedGoogleIds.has(ev.externalId || ev.id)));
  } else if (googleConn) {
    providerErrors.google = gRes.reason instanceof Error ? gRes.reason.message : "Google sync failed";
  }

  if (mRes.status === "fulfilled") {
    remoteEvents.push(...mRes.value.filter((ev) => !syncedOutlookIds.has(ev.externalId || ev.id)));
  } else if (msConn) {
    providerErrors.microsoft =
      mRes.reason instanceof Error ? mRes.reason.message : "Outlook sync failed";
  }

  if (aRes.status === "fulfilled") {
    remoteEvents.push(...aRes.value.filter((ev) => !syncedLocalIds.has(ev.id)));
  } else if (appleConn) {
    providerErrors.apple = aRes.reason instanceof Error ? aRes.reason.message : "Apple sync failed";
  }

  const localDtos: CalendarEventDTO[] = localRows.map((r) => ({
    id: r.id,
    source: "lifehub",
    title: r.title,
    date: r.date,
    time: r.time,
    endTime: r.endTime,
    notes: r.notes,
  }));

  const combined = [...localDtos, ...remoteEvents].sort((a, b) =>
    `${a.date} ${a.time || "99:99"}`.localeCompare(`${b.date} ${b.time || "99:99"}`)
  );

  return NextResponse.json({
    events: combined,
    providerErrors,
    counts: {
      lifehub: localDtos.length,
      google: gRes.status === "fulfilled" ? gRes.value.length : 0,
      microsoft: mRes.status === "fulfilled" ? mRes.value.length : 0,
      apple: aRes.status === "fulfilled" ? aRes.value.length : 0,
    },
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureLifehubSchema();
  const db = getDb();
  const body = await req.json();

  const title = String(body.title || "").trim();
  const date = String(body.date || "").trim();
  const time = String(body.time || "").trim();
  const endTime = String(body.endTime || "").trim();
  const notes = String(body.notes || "").trim();
  const existingId = String(body.id || "").trim();

  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Title and valid YYYY-MM-DD date are required." }, { status: 400 });
  }

  const [googleConn, msConn, appleConn] = await Promise.all([
    getConnection<GoogleTokenPayload>(user.id, "google"),
    getConnection<MicrosoftTokenPayload>(user.id, "microsoft"),
    getConnection<AppleConnectionPayload>(user.id, "apple"),
  ]);

  let row = existingId
    ? (
        await db
          .select()
          .from(lifehubEvents)
          .where(and(eq(lifehubEvents.id, existingId), eq(lifehubEvents.userId, user.id)))
      )[0]
    : undefined;

  const eventId = row?.id || randomUUID();
  let googleEventId = row?.googleEventId || "";
  let outlookEventId = row?.outlookEventId || "";
  let appleSynced = row?.appleSynced || false;
  const syncWarnings: string[] = [];

  await Promise.all([
    (async () => {
      if (!googleConn) return;
      try {
        googleEventId = await upsertGoogleEvent(googleConn.payload.refreshToken, {
          externalId: googleEventId || undefined,
          title,
          date,
          time,
          endTime,
          notes,
        });
      } catch (e) {
        syncWarnings.push(`Google: ${e instanceof Error ? e.message : "push failed"}`);
      }
    })(),
    (async () => {
      if (!msConn) return;
      try {
        outlookEventId = await upsertMicrosoftEvent(msConn.payload.refreshToken, {
          externalId: outlookEventId || undefined,
          title,
          date,
          time,
          endTime,
          notes,
        });
      } catch (e) {
        syncWarnings.push(`Outlook: ${e instanceof Error ? e.message : "push failed"}`);
      }
    })(),
    (async () => {
      if (!appleConn) return;
      try {
        await upsertAppleEvent(appleConn.payload, {
          id: eventId,
          title,
          date,
          time,
          endTime,
          notes,
        });
        appleSynced = true;
      } catch (e) {
        syncWarnings.push(`Apple: ${e instanceof Error ? e.message : "push failed"}`);
      }
    })(),
  ]);

  if (row) {
    await db
      .update(lifehubEvents)
      .set({ title, date, time, endTime, notes, googleEventId, outlookEventId, appleSynced })
      .where(and(eq(lifehubEvents.id, row.id), eq(lifehubEvents.userId, user.id)));
  } else {
    row = {
      id: eventId,
      userId: user.id,
      title,
      date,
      time,
      endTime,
      notes,
      googleEventId,
      outlookEventId,
      appleSynced,
      createdAt: Date.now(),
    };
    await db.insert(lifehubEvents).values(row);
  }

  return NextResponse.json({
    ok: true,
    event: { id: eventId, source: "lifehub", title, date, time, endTime, notes },
    syncWarnings,
  });
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureLifehubSchema();
  const db = getDb();
  const body = await req.json();
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Event ID required" }, { status: 400 });

  const existing = (
    await db
      .select()
      .from(lifehubEvents)
      .where(and(eq(lifehubEvents.id, id), eq(lifehubEvents.userId, user.id)))
  )[0];
  if (!existing) {
    return NextResponse.json({ ok: true });
  }

  const [googleConn, msConn, appleConn] = await Promise.all([
    getConnection<GoogleTokenPayload>(user.id, "google"),
    getConnection<MicrosoftTokenPayload>(user.id, "microsoft"),
    getConnection<AppleConnectionPayload>(user.id, "apple"),
  ]);

  await Promise.allSettled([
    googleConn && existing.googleEventId
      ? deleteGoogleEvent(googleConn.payload.refreshToken, existing.googleEventId)
      : Promise.resolve(),
    msConn && existing.outlookEventId
      ? deleteMicrosoftEvent(msConn.payload.refreshToken, existing.outlookEventId)
      : Promise.resolve(),
    appleConn ? deleteAppleEvent(appleConn.payload, existing.id) : Promise.resolve(),
  ]);

  await db
    .delete(lifehubEvents)
    .where(and(eq(lifehubEvents.id, id), eq(lifehubEvents.userId, user.id)));

  return NextResponse.json({ ok: true });
}
