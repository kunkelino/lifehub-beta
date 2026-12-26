import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { ensureLifehubSchema } from "@/db/bootstrap";
import {
  lifehubEvents,
  lifehubNotes,
  lifehubShopping,
  lifehubTasks,
  lifehubVideoSlots,
  lifehubWidgets,
} from "@/db/schema";
import { DEFAULT_VIDEO_SLOTS } from "./youtube";

function todayYmd(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function ensureUserDefaults(
  userId: string,
  options?: { seedSampleWorkspace?: boolean }
) {
  await ensureLifehubSchema();
  const db = getDb();
  const now = Date.now();

  const existingSlots = await db
    .select()
    .from(lifehubVideoSlots)
    .where(eq(lifehubVideoSlots.userId, userId));

  if (existingSlots.length === 0) {
    await db.insert(lifehubVideoSlots).values(
      DEFAULT_VIDEO_SLOTS.map((slot) => ({
        id: randomUUID(),
        userId,
        slotIndex: slot.slotIndex,
        category: slot.category,
        label: slot.label,
        url: slot.url,
        updatedAt: now,
      }))
    );
  }

  const existingWidgets = await db
    .select()
    .from(lifehubWidgets)
    .where(eq(lifehubWidgets.userId, userId));

  if (existingWidgets.length === 0) {
    await db.insert(lifehubWidgets).values([
      {
        id: randomUUID(),
        userId,
        kind: "clock",
        title: "Clock",
        url: "",
        createdAt: now,
      },
      {
        id: randomUUID(),
        userId,
        kind: "weather",
        title: "Weather",
        url: "https://weather.com",
        createdAt: now + 1,
      },
    ]);
  }

  if (options?.seedSampleWorkspace) {
    const existingTasks = await db
      .select()
      .from(lifehubTasks)
      .where(eq(lifehubTasks.userId, userId));

    if (existingTasks.length === 0) {
      await db.insert(lifehubTasks).values([
        {
          id: randomUUID(),
          userId,
          title: "Customize your 4 Home video categories",
          due: todayYmd(0),
          notes: "Click Edit 4 Videos on the Home tab to add your favorite YouTube channels or news streams.",
          done: false,
          createdAt: now,
        },
        {
          id: randomUUID(),
          userId,
          title: "Connect Google, Outlook, or Apple Calendar",
          due: todayYmd(0),
          notes: "Open Calendar → Calendar Setup to link your accounts for two-way sync.",
          done: false,
          createdAt: now + 1,
        },
        {
          id: randomUUID(),
          userId,
          title: "Try Talk to Sammy AI assistant",
          due: todayYmd(1),
          notes: "Say or type: 'Schedule coffee with Alex tomorrow at 10am'",
          done: false,
          createdAt: now + 2,
        },
      ]);

      await db.insert(lifehubShopping).values([
        {
          id: randomUUID(),
          userId,
          item: "Coffee beans",
          price: "$14.00",
          notes: "Medium roast",
          bought: false,
          createdAt: now,
        },
        {
          id: randomUUID(),
          userId,
          item: "Sparkling water",
          price: "$6.50",
          notes: "",
          bought: false,
          createdAt: now + 1,
        },
      ]);

      await db.insert(lifehubEvents).values([
        {
          id: randomUUID(),
          userId,
          title: "LifeHub Product Walkthrough",
          date: todayYmd(0),
          time: "14:00",
          endTime: "14:30",
          notes: "Sample LifeHub event — editing or deleting this syncs across connected calendars.",
          googleEventId: "",
          outlookEventId: "",
          appleSynced: false,
          createdAt: now,
        },
        {
          id: randomUUID(),
          userId,
          title: "Weekly Planning Check-In",
          date: todayYmd(2),
          time: "09:30",
          endTime: "10:00",
          notes: "",
          googleEventId: "",
          outlookEventId: "",
          appleSynced: false,
          createdAt: now + 1,
        },
      ]);

      await db.insert(lifehubNotes).values([
        {
          id: randomUUID(),
          userId,
          title: "Welcome to your private LifeHub",
          text: "Everything in this workspace belongs only to your account. Customize your 4 video tiles, connect your calendars and inbox, or ask Sammy to organize your day.",
          createdAt: now,
        },
      ]);
    }
  }
}
