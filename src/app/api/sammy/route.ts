import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  lifehubEvents,
  lifehubNotes,
  lifehubShopping,
  lifehubTasks,
} from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { getConnection } from "@/lib/connections";
import { upsertGoogleEvent, type GoogleTokenPayload } from "@/lib/providers/google";
import { upsertMicrosoftEvent, type MicrosoftTokenPayload } from "@/lib/providers/microsoft";
import { upsertAppleEvent, type AppleConnectionPayload } from "@/lib/providers/apple";

function todayYmd(shiftDays = 0): string {
  const d = new Date(Date.now() + shiftDays * 86400_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function parseTime(s: string): string {
  const m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\b/i);
  if (!m) return "";
  let h = parseInt(m[1], 10);
  const min = m[2] || "00";
  const ap = (m[3] || "").toLowerCase();
  if (ap.startsWith("p") && h < 12) h += 12;
  if (ap.startsWith("a") && h === 12) h = 0;
  if (!ap && h <= 7) h += 12;
  return `${String(h).padStart(2, "0")}:${min}`;
}

function parseDate(s: string): string {
  const lower = s.toLowerCase();
  if (/\btomorrow\b/.test(lower)) return todayYmd(1);
  if (/\btoday\b/.test(lower)) return todayYmd(0);
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const nowDay = new Date().getDay();
  for (let i = 0; i < days.length; i++) {
    if (lower.includes(days[i])) {
      let diff = (i - nowDay + 7) % 7;
      if (diff === 0) diff = 7;
      return todayYmd(diff);
    }
  }
  return todayYmd(0);
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const raw = String(body.text || "").trim();
  if (!raw) return NextResponse.json({ error: "Say or type something first." }, { status: 400 });

  const s = raw.toLowerCase();
  const db = getDb();
  const now = Date.now();

  if (/\b(what('s| is)|show|list|read).*(shop|buy|grocery)/.test(s)) {
    const rows = await db.select().from(lifehubShopping).where(eq(lifehubShopping.userId, user.id));
    const open = rows.filter((r) => !r.bought).map((r) => r.item);
    return NextResponse.json({
      reply: open.length ? `Shopping list: ${open.join(", ")}.` : "Your shopping list is empty.",
      changed: false,
    });
  }

  if (/\b(what('s| is)|show|list).*(to-?do|task)/.test(s)) {
    const rows = await db.select().from(lifehubTasks).where(eq(lifehubTasks.userId, user.id));
    const open = rows.filter((r) => !r.done).map((r) => r.title);
    return NextResponse.json({
      reply: open.length ? `Open to-dos: ${open.join(", ")}.` : "No open to-dos.",
      changed: false,
    });
  }

  if (/\b(what('s| is)|show|list).*(today|appointment|calendar|schedule)\b|\bwhat do i have\b/.test(s)) {
    const today = todayYmd(0);
    const rows = await db.select().from(lifehubEvents).where(eq(lifehubEvents.userId, user.id));
    const todayEvents = rows.filter((r) => r.date === today);
    return NextResponse.json({
      reply: todayEvents.length
        ? `Today: ${todayEvents.map((e) => `${e.time ? `${e.time} ` : ""}${e.title}`).join(", ")}.`
        : "No LifeHub events scheduled for today.",
      changed: false,
    });
  }

  if (/\b(buy|shopping|grocery|pick up)\b/.test(s)) {
    const item = raw
      .replace(/^(please|sammy|hey sammy|add|put|buy|get|pick up|i need|need)\b[\s,]*/gi, "")
      .replace(/\b(to |on )?(my |the )?(shopping list|grocery list|list)\b/gi, "")
      .trim();
    if (item) {
      await db.insert(lifehubShopping).values({
        id: randomUUID(),
        userId: user.id,
        item,
        price: "",
        notes: "",
        bought: false,
        createdAt: now,
      });
      return NextResponse.json({ reply: `Added ${item} to your shopping list.`, changed: true });
    }
  }

  if (
    /\b(appointment|meet|meeting|schedule|calendar|at \d)\b/.test(s) ||
    (/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(s) &&
      /\b(at|@|:)\b/.test(s))
  ) {
    const title =
      raw
        .replace(/^(please|sammy|hey sammy|can you|add|schedule|set|book|make)\b[\s,]*/gi, "")
        .replace(/\b(an |a )?(appointment|meeting)\b/gi, "")
        .replace(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, "")
        .replace(/\b(for|at|@)\s*\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)?/gi, "")
        .replace(/\b(for|on|to|at)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim() || "Appointment";
    const date = parseDate(s);
    const time = parseTime(s);
    const id = randomUUID();

    const [googleConn, msConn, appleConn] = await Promise.all([
      getConnection<GoogleTokenPayload>(user.id, "google"),
      getConnection<MicrosoftTokenPayload>(user.id, "microsoft"),
      getConnection<AppleConnectionPayload>(user.id, "apple"),
    ]);

    let googleEventId = "";
    let outlookEventId = "";
    let appleSynced = false;

    await Promise.allSettled([
      (async () => {
        if (googleConn) {
          googleEventId = await upsertGoogleEvent(googleConn.payload.refreshToken, {
            title,
            date,
            time,
          });
        }
      })(),
      (async () => {
        if (msConn) {
          outlookEventId = await upsertMicrosoftEvent(msConn.payload.refreshToken, {
            title,
            date,
            time,
          });
        }
      })(),
      (async () => {
        if (appleConn) {
          await upsertAppleEvent(appleConn.payload, { id, title, date, time });
          appleSynced = true;
        }
      })(),
    ]);

    await db.insert(lifehubEvents).values({
      id,
      userId: user.id,
      title,
      date,
      time,
      endTime: "",
      notes: "Added via Sammy",
      googleEventId,
      outlookEventId,
      appleSynced,
      createdAt: now,
    });

    return NextResponse.json({
      reply: `Scheduled ${title}${time ? ` at ${time}` : ""} on ${date} and synced to your connected calendars.`,
      changed: true,
    });
  }

  if (/\b(note|remember|write down)\b/.test(s)) {
    const clean = raw.replace(/^(please|sammy|note|remember|write down)\b[\s,]*/gi, "").trim();
    await db.insert(lifehubNotes).values({
      id: randomUUID(),
      userId: user.id,
      title: clean.slice(0, 48) || "Quick Note",
      text: clean,
      createdAt: now,
    });
    return NextResponse.json({ reply: "Saved a note to your account.", changed: true });
  }

  const todoTitle = raw
    .replace(/^(please|sammy|add|put|remind me to|don't forget to|create|make)\b[\s,]*/gi, "")
    .replace(/\b(to my )?(to-?do|task) (list)?\b/gi, "")
    .trim();
  await db.insert(lifehubTasks).values({
    id: randomUUID(),
    userId: user.id,
    title: todoTitle || raw,
    due: parseDate(s),
    notes: "",
    done: false,
    createdAt: now,
  });

  return NextResponse.json({ reply: `Added to-do: ${todoTitle || raw}.`, changed: true });
}
