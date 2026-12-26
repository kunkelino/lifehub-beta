export interface TaskItem {
  id: string;
  title: string;
  due: string;
  notes: string;
  done: boolean;
}

export interface ShoppingItem {
  id: string;
  item: string;
  price: string;
  notes: string;
  bought: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  text: string;
}

export interface VideoSlot {
  id?: string;
  slotIndex: number;
  category: string;
  label: string;
  url: string;
}

export interface WidgetItem {
  id: string;
  kind: string;
  title: string;
  url: string;
}

export interface CalendarEventItem {
  id: string;
  source: "lifehub" | "google" | "outlook" | "apple";
  externalId?: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  notes: string;
}

export interface EmailMessageItem {
  id: string;
  provider: "google" | "outlook" | "apple" | "imap";
  threadId?: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface ConnectionInfo {
  provider: "google" | "microsoft" | "apple" | "imap";
  connected: boolean;
  accountEmail: string;
}
