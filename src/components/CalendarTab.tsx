"use client";

import { useState } from "react";
import type { CalendarEventItem, ConnectionInfo } from "./types";

interface Props {
  events: CalendarEventItem[];
  connections: Record<"google" | "microsoft" | "apple", ConnectionInfo>;
  counts: { lifehub: number; google: number; microsoft: number; apple: number };
  providerErrors: Record<string, string>;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onRefresh: () => Promise<void>;
  onConnectionsUpdated: () => Promise<void>;
  onToast: (msg: string) => void;
  initialShowSetup?: boolean;
  calBannerError?: string;
}

function getTodayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CalendarTab({
  events,
  connections,
  counts,
  providerErrors,
  selectedDate,
  onSelectDate,
  onRefresh,
  onConnectionsUpdated,
  onToast,
  initialShowSetup = false,
  calBannerError = "",
}: Props) {
  const [showSetup, setShowSetup] = useState(initialShowSetup || Boolean(calBannerError));
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(selectedDate || getTodayYmd());
  const [time, setTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);

  const [appleId, setAppleId] = useState("");
  const [applePw, setApplePw] = useState("");
  const [appleStatus, setAppleStatus] = useState("");
  const [connectingApple, setConnectingApple] = useState(false);

  const todayStr = getTodayYmd();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthTitle = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const filteredUpcoming = events.filter(
    (e) =>
      e.date >= todayStr &&
      `${e.title} ${e.notes} ${e.date} ${e.source}`.toLowerCase().includes(search.toLowerCase())
  );
  const selectedDayEvents = events.filter((e) => e.date === (selectedDate || todayStr));

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    setSavingEvent(true);
    try {
      const res = await fetch("/api/calendar/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingId || undefined, title, date, time, endTime, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save event.");
      setEditingId("");
      setTitle("");
      setNotes("");
      await onRefresh();
      if (data.syncWarnings?.length) {
        onToast(`Saved with warning: ${data.syncWarnings.join(" | ")}`);
      } else {
        onToast(editingId ? "Event updated & synced." : "Event added & synced.");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSavingEvent(false);
    }
  }

  async function deleteEvent(ev: CalendarEventItem) {
    if (ev.source !== "lifehub") {
      onToast(`Manage ${ev.source} events directly in ${ev.source}, or create events in LifeHub for two-way sync.`);
      return;
    }
    const res = await fetch("/api/calendar/events", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ev.id }),
    });
    if (res.ok) {
      await onRefresh();
      onToast("Event deleted across connected calendars.");
    }
  }

  async function connectApple(e: React.FormEvent) {
    e.preventDefault();
    setConnectingApple(true);
    setAppleStatus("Connecting to Apple iCloud...");
    try {
      const res = await fetch("/api/calendar/connect/apple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appleId, appPassword: applePw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Apple connection failed.");
      setApplePw("");
      setAppleStatus(`Connected as ${data.accountEmail}`);
      await onConnectionsUpdated();
      await onRefresh();
      onToast("Apple Calendar & Mail connected.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Apple connection failed.";
      setAppleStatus(msg);
      onToast(msg);
    } finally {
      setConnectingApple(false);
    }
  }

  async function disconnect(provider: "google" | "microsoft" | "apple") {
    await fetch(`/api/calendar/connect/${provider}`, { method: "DELETE" });
    await onConnectionsUpdated();
    await onRefresh();
    onToast(`Disconnected ${provider}.`);
  }

  const badgeColors: Record<string, string> = {
    lifehub: "bg-indigo-100 text-indigo-800",
    google: "bg-emerald-100 text-emerald-800",
    outlook: "bg-sky-100 text-sky-800",
    apple: "bg-slate-200 text-slate-900",
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">📅 Calendar &amp; Two-Way Sync</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRefresh().then(() => onToast("All calendars synced."))}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
            >
              🔄 Sync All
            </button>
            <button
              type="button"
              onClick={() => setShowSetup((v) => !v)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold"
            >
              {showSetup ? "✕ Hide Setup" : "⚙️ Calendar Setup"}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 font-semibold">
            LifeHub: {counts.lifehub}
          </span>
          <span
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              connections.google?.connected
                ? "bg-emerald-50 text-emerald-800"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            Google: {connections.google?.connected ? `${counts.google} (${connections.google.accountEmail})` : "Not connected"}
          </span>
          <span
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              connections.microsoft?.connected
                ? "bg-sky-50 text-sky-800"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            Outlook: {connections.microsoft?.connected ? `${counts.microsoft} (${connections.microsoft.accountEmail})` : "Not connected"}
          </span>
          <span
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              connections.apple?.connected
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            Apple: {connections.apple?.connected ? `${counts.apple} (${connections.apple.accountEmail})` : "Not connected"}
          </span>
        </div>

        {calBannerError && (
          <div className="mt-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
            {calBannerError}
          </div>
        )}
        {Object.entries(providerErrors).map(([prov, err]) => (
          <div
            key={prov}
            className="mt-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
          >
            {prov}: {err}
          </div>
        ))}

        {showSetup && (
          <div className="mt-5 pt-5 border-t border-slate-200 grid lg:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
              <div className="font-bold text-sm">Google Calendar (+ Gmail)</div>
              <p className="text-xs text-slate-500">
                Sign in with your own Google account to read &amp; write events.
              </p>
              {connections.google?.connected ? (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    Connected: {connections.google.accountEmail}
                  </div>
                  <button
                    type="button"
                    onClick={() => disconnect("google")}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Disconnect Google
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/api/calendar/connect/google";
                  }}
                  className="inline-block px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  🔐 Connect Google
                </button>
              )}
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
              <div className="font-bold text-sm">Microsoft Outlook (Calendar + Mail)</div>
              <p className="text-xs text-slate-500">
                One sign-in connects both Outlook Calendar and Outlook Email.
              </p>
              {connections.microsoft?.connected ? (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
                    Connected: {connections.microsoft.accountEmail}
                  </div>
                  <button
                    type="button"
                    onClick={() => disconnect("microsoft")}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Disconnect Outlook
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/api/calendar/connect/microsoft";
                  }}
                  className="inline-block px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold"
                >
                  🔐 Connect Outlook
                </button>
              )}
            </div>

            <form
              onSubmit={connectApple}
              className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-2.5"
            >
              <div className="font-bold text-sm">Apple iCloud (Calendar + Mail)</div>
              <input
                type="text"
                inputMode="email"
                autoComplete="off"
                value={appleId}
                onChange={(e) => setAppleId(e.target.value)}
                placeholder="Apple ID email (name@icloud.com)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
              />
              <input
                type="text"
                autoComplete="off"
                value={applePw}
                onChange={(e) => setApplePw(e.target.value)}
                placeholder="App-specific password (account.apple.com)"
                className="masked-secret w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={connectingApple}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-60"
                >
                  {connectingApple ? "Connecting..." : "🔐 Connect Apple"}
                </button>
                {connections.apple?.connected && (
                  <button
                    type="button"
                    onClick={() => disconnect("apple")}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Disconnect
                  </button>
                )}
              </div>
              {appleStatus && <p className="text-xs text-slate-600">{appleStatus}</p>}
            </form>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h3 className="font-extrabold text-lg mb-3">
            {editingId ? "✏️ Edit LifeHub Event" : "➕ Add Event (Auto-Syncs to Connected Calendars)"}
          </h3>
          <form onSubmit={saveEvent} className="space-y-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes"
              rows={2}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingEvent}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-60"
              >
                {savingEvent ? "Syncing..." : editingId ? "Update Event" : "Add & Sync Event"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId("");
                    setTitle("");
                    setNotes("");
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-sm font-semibold"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-extrabold text-lg">📆 {monthTitle}</h3>
            <span className="text-xs text-slate-500">Selected: {selectedDate || todayStr}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500 mb-1.5">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const ymd = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const isToday = ymd === todayStr;
              const isSel = ymd === (selectedDate || todayStr);
              const hasEvents = events.some((e) => e.date === ymd);
              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => {
                    onSelectDate(ymd);
                    setDate(ymd);
                  }}
                  className={`py-2 rounded-xl text-sm font-bold transition relative ${
                    isSel
                      ? "bg-indigo-600 text-white"
                      : isToday
                        ? "bg-indigo-100 text-indigo-900"
                        : "bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  {day}
                  {hasEvents && (
                    <span
                      className={`block w-1.5 h-1.5 rounded-full mx-auto mt-0.5 ${
                        isSel ? "bg-white" : "bg-indigo-600"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-4 text-xs text-slate-600 border-t border-slate-100 pt-3">
            {selectedDayEvents.length
              ? selectedDayEvents.map((e) => `${e.time ? `${e.time} ` : ""}${e.title}`).join(" · ")
              : `No events on ${selectedDate || todayStr}.`}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-extrabold text-lg">Upcoming Events</h3>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm w-full sm:w-64"
          />
        </div>
        {filteredUpcoming.length === 0 ? (
          <div className="text-sm text-slate-500">No upcoming events found.</div>
        ) : (
          <div className="space-y-2.5">
            {filteredUpcoming.map((ev) => (
              <div
                key={`${ev.source}-${ev.id}`}
                className="border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{ev.title}</span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        badgeColors[ev.source] || "bg-slate-100"
                      }`}
                    >
                      {ev.source}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {ev.date} {ev.time ? `· ${ev.time}` : "(All day)"}
                    {ev.notes ? ` — ${ev.notes.slice(0, 90)}` : ""}
                  </div>
                </div>
                {ev.source === "lifehub" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ev.id);
                        setTitle(ev.title);
                        setDate(ev.date);
                        setTime(ev.time);
                        setEndTime(ev.endTime);
                        setNotes(ev.notes);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEvent(ev)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
