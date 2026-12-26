import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import {
  lifehubEvents,
  lifehubNotes,
  lifehubShopping,
  lifehubTasks,
  lifehubVideoSlots,
  lifehubWidgets,
} from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { ensureUserDefaults } from "@/lib/seed";
import { listConnectionSummaries } from "@/lib/connections";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const seed = url.searchParams.get("seed") === "1";
  await ensureUserDefaults(user.id, { seedSampleWorkspace: seed });

  const db = getDb();
  const [tasks, shopping, events, notes, videoSlots, widgets, connections] = await Promise.all([
    db.select().from(lifehubTasks).where(eq(lifehubTasks.userId, user.id)).orderBy(asc(lifehubTasks.createdAt)),
    db.select().from(lifehubShopping).where(eq(lifehubShopping.userId, user.id)).orderBy(asc(lifehubShopping.createdAt)),
    db.select().from(lifehubEvents).where(eq(lifehubEvents.userId, user.id)).orderBy(asc(lifehubEvents.date), asc(lifehubEvents.time)),
    db.select().from(lifehubNotes).where(eq(lifehubNotes.userId, user.id)).orderBy(desc(lifehubNotes.createdAt)),
    db.select().from(lifehubVideoSlots).where(eq(lifehubVideoSlots.userId, user.id)).orderBy(asc(lifehubVideoSlots.slotIndex)),
    db.select().from(lifehubWidgets).where(eq(lifehubWidgets.userId, user.id)).orderBy(asc(lifehubWidgets.createdAt)),
    listConnectionSummaries(user.id),
  ]);

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email },
    tasks,
    shopping,
    events,
    notes,
    videoSlots,
    widgets,
    connections,
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const db = getDb();
  const now = Date.now();
  const id = randomUUID();

  switch (body.entity) {
    case "task": {
      const row = {
        id,
        userId: user.id,
        title: String(body.title || "").trim(),
        due: String(body.due || ""),
        notes: String(body.notes || ""),
        done: false,
        createdAt: now,
      };
      if (!row.title) return NextResponse.json({ error: "Title required" }, { status: 400 });
      await db.insert(lifehubTasks).values(row);
      return NextResponse.json({ item: row });
    }
    case "shopping": {
      const row = {
        id,
        userId: user.id,
        item: String(body.item || "").trim(),
        price: String(body.price || "").trim(),
        notes: String(body.notes || "").trim(),
        bought: false,
        createdAt: now,
      };
      if (!row.item) return NextResponse.json({ error: "Item required" }, { status: 400 });
      await db.insert(lifehubShopping).values(row);
      return NextResponse.json({ item: row });
    }
    case "note": {
      const row = {
        id,
        userId: user.id,
        title: String(body.title || "").trim(),
        text: String(body.text || "").trim(),
        createdAt: now,
      };
      if (!row.title && !row.text) return NextResponse.json({ error: "Note content required" }, { status: 400 });
      await db.insert(lifehubNotes).values(row);
      return NextResponse.json({ item: row });
    }
    case "widget": {
      const row = {
        id,
        userId: user.id,
        kind: String(body.kind || "link"),
        title: String(body.title || "Link").trim(),
        url: String(body.url || "").trim(),
        createdAt: now,
      };
      await db.insert(lifehubWidgets).values(row);
      return NextResponse.json({ item: row });
    }
    case "videoSlots": {
      const slots = Array.isArray(body.slots) ? body.slots.slice(0, 4) : [];
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i] || {};
        const category = String(s.category || `Category ${i + 1}`).trim();
        const label = String(s.label || category).trim();
        const url = String(s.url || "").trim();
        const existing = await db
          .select()
          .from(lifehubVideoSlots)
          .where(and(eq(lifehubVideoSlots.userId, user.id), eq(lifehubVideoSlots.slotIndex, i)));
        if (existing[0]) {
          await db
            .update(lifehubVideoSlots)
            .set({ category, label, url, updatedAt: now })
            .where(eq(lifehubVideoSlots.id, existing[0].id));
        } else {
          await db.insert(lifehubVideoSlots).values({
            id: randomUUID(),
            userId: user.id,
            slotIndex: i,
            category,
            label,
            url,
            updatedAt: now,
          });
        }
      }
      const updated = await db
        .select()
        .from(lifehubVideoSlots)
        .where(eq(lifehubVideoSlots.userId, user.id))
        .orderBy(asc(lifehubVideoSlots.slotIndex));
      return NextResponse.json({ videoSlots: updated });
    }
    default:
      return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const db = getDb();
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (body.entity === "task") {
    const patch: Record<string, unknown> = {};
    if (typeof body.done === "boolean") patch.done = body.done;
    if (typeof body.notes === "string") patch.notes = body.notes;
    if (typeof body.title === "string") patch.title = body.title;
    await db.update(lifehubTasks).set(patch).where(and(eq(lifehubTasks.id, id), eq(lifehubTasks.userId, user.id)));
    return NextResponse.json({ ok: true });
  }
  if (body.entity === "shopping") {
    const patch: Record<string, unknown> = {};
    if (typeof body.bought === "boolean") patch.bought = body.bought;
    if (typeof body.notes === "string") patch.notes = body.notes;
    await db.update(lifehubShopping).set(patch).where(and(eq(lifehubShopping.id, id), eq(lifehubShopping.userId, user.id)));
    return NextResponse.json({ ok: true });
  }
  if (body.entity === "eventNotes") {
    await db
      .update(lifehubEvents)
      .set({ notes: String(body.notes || "") })
      .where(and(eq(lifehubEvents.id, id), eq(lifehubEvents.userId, user.id)));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const db = getDb();
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (body.entity === "task") {
    await db.delete(lifehubTasks).where(and(eq(lifehubTasks.id, id), eq(lifehubTasks.userId, user.id)));
  } else if (body.entity === "shopping") {
    await db.delete(lifehubShopping).where(and(eq(lifehubShopping.id, id), eq(lifehubShopping.userId, user.id)));
  } else if (body.entity === "note") {
    await db.delete(lifehubNotes).where(and(eq(lifehubNotes.id, id), eq(lifehubNotes.userId, user.id)));
  } else if (body.entity === "widget") {
    await db.delete(lifehubWidgets).where(and(eq(lifehubWidgets.id, id), eq(lifehubWidgets.userId, user.id)));
  } else {
    return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
