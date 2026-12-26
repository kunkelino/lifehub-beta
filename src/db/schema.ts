import {
  pgTable,
  text,
  boolean,
  integer,
  bigint,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

// --- Better Auth core tables ---
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
});

// --- LifeHub per-user tables ---
export const lifehubTasks = pgTable(
  "lifehub_tasks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    due: text("due").notNull().default(""),
    notes: text("notes").notNull().default(""),
    done: boolean("done").notNull().default(false),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("tasks_user_idx").on(t.userId)]
);

export const lifehubShopping = pgTable(
  "lifehub_shopping",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    item: text("item").notNull(),
    price: text("price").notNull().default(""),
    notes: text("notes").notNull().default(""),
    bought: boolean("bought").notNull().default(false),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("shopping_user_idx").on(t.userId)]
);

export const lifehubEvents = pgTable(
  "lifehub_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    date: text("date").notNull(),
    time: text("time").notNull().default(""),
    endTime: text("end_time").notNull().default(""),
    notes: text("notes").notNull().default(""),
    googleEventId: text("google_event_id").notNull().default(""),
    outlookEventId: text("outlook_event_id").notNull().default(""),
    appleSynced: boolean("apple_synced").notNull().default(false),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("events_user_idx").on(t.userId)]
);

export const lifehubNotes = pgTable(
  "lifehub_notes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("notes_user_idx").on(t.userId)]
);

export const lifehubVideoSlots = pgTable(
  "lifehub_video_slots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    slotIndex: integer("slot_index").notNull(),
    category: text("category").notNull(),
    label: text("label").notNull(),
    url: text("url").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("video_user_slot_idx").on(t.userId, t.slotIndex)]
);

export const lifehubWidgets = pgTable(
  "lifehub_widgets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull().default(""),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("widgets_user_idx").on(t.userId)]
);

export const lifehubConnections = pgTable(
  "lifehub_connections",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    provider: text("provider").notNull(), // 'google' | 'microsoft' | 'apple'
    accountEmail: text("account_email").notNull().default(""),
    encryptedPayload: text("encrypted_payload").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("conn_user_provider_idx").on(t.userId, t.provider)]
);

export const lifehubOauthStates = pgTable("lifehub_oauth_states", {
  state: text("state").primaryKey(),
  userId: text("user_id").notNull(),
  provider: text("provider").notNull(),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
});
