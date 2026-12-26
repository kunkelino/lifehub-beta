"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { DEFAULT_VIDEO_SLOTS, toEmbedUrl } from "@/lib/youtube";
import CalendarTab from "./CalendarTab";
import InboxTab from "./InboxTab";
import VideoEditorModal from "./VideoEditorModal";
import type {
  CalendarEventItem,
  ConnectionInfo,
  NoteItem,
  ShoppingItem,
  TaskItem,
  VideoSlot,
  WidgetItem,
} from "./types";

type TabId = "home" | "calendar" | "inbox" | "todo" | "buy" | "notes";

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function HubInner({
  initialUser,
}: {
  initialUser: { id: string; name: string; email: string };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = (searchParams.get("tab") as TabId) || "home";
  const calConnected = searchParams.get("connected");
  const calError = searchParams.get("calError") || "";

  const [tab, setTab] = useState<TabId>(
    ["home", "calendar", "inbox", "todo", "buy", "notes"].includes(initialTab)
      ? initialTab
      : "home"
  );
  const [user, setUser] = useState(initialUser);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [shopping, setShopping] = useState<ShoppingItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [videoSlots, setVideoSlots] = useState<VideoSlot[]>(DEFAULT_VIDEO_SLOTS);
  const [widgets, setWidgets] = useState<WidgetItem[]>([]);
  const [connections, setConnections] = useState<
    Record<"google" | "microsoft" | "apple" | "imap", ConnectionInfo>
  >({
    google: { provider: "google", connected: false, accountEmail: "" },
    microsoft: { provider: "microsoft", connected: false, accountEmail: "" },
    apple: { provider: "apple", connected: false, accountEmail: "" },
    imap: { provider: "imap", connected: false, accountEmail: "" },
  });

  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [eventCounts, setEventCounts] = useState({ lifehub: 0, google: 0, microsoft: 0, apple: 0 });
  const [providerErrors, setProviderErrors] = useState<Record<string, string>>({});
  const [selectedCalDate, setSelectedCalDate] = useState(todayYmd());

  const [activeSlotIndex, setActiveSlotIndex] = useState(0);
  const [customStreamUrl, setCustomStreamUrl] = useState("");
  const [pipOpen, setPipOpen] = useState(false);
  const [editingVideos, setEditingVideos] = useState(false);
  const [clockText, setClockText] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState(todayYmd());
  const [taskNotes, setTaskNotes] = useState("");
  const [taskSearch, setTaskSearch] = useState("");

  const [buyItem, setBuyItem] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buySearch, setBuySearch] = useState("");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteText, setNoteText] = useState("");

  const [widgetModalOpen, setWidgetModalOpen] = useState(false);
  const [customWidgetUrl, setCustomWidgetUrl] = useState("");

  const [sammyOpen, setSammyOpen] = useState(false);
  const [sammyText, setSammyText] = useState("");
  const [sammyReply, setSammyReply] = useState("");
  const [sammyWorking, setSammyWorking] = useState(false);

  const [toastMsg, setToastMsg] = useState(
    calConnected ? `Connected ${calConnected} successfully.` : ""
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? "" : cur)), 3200);
  }, []);

  const loadHub = useCallback(async () => {
    const res = await fetch("/api/hub");
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    const data = await res.json();
    if (data.user) setUser(data.user);
    setTasks(data.tasks || []);
    setShopping(data.shopping || []);
    setNotes(data.notes || []);
    if (Array.isArray(data.videoSlots) && data.videoSlots.length) {
      setVideoSlots(data.videoSlots);
    }
    setWidgets(data.widgets || []);
    if (data.connections) setConnections(data.connections);
  }, [router]);

  const loadCalendarEvents = useCallback(async () => {
    const res = await fetch("/api/calendar/events");
    if (!res.ok) return;
    const data = await res.json();
    setEvents(data.events || []);
    if (data.counts) setEventCounts(data.counts);
    setProviderErrors(data.providerErrors || {});
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/hub").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/calendar/events").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([hubData, calData]) => {
        if (!active) return;
        if (hubData) {
          if (hubData.user) setUser(hubData.user);
          setTasks(hubData.tasks || []);
          setShopping(hubData.shopping || []);
          setNotes(hubData.notes || []);
          if (Array.isArray(hubData.videoSlots) && hubData.videoSlots.length) {
            setVideoSlots(hubData.videoSlots);
          }
          setWidgets(hubData.widgets || []);
          if (hubData.connections) setConnections(hubData.connections);
        }
        if (calData) {
          setEvents(calData.events || []);
          if (calData.counts) setEventCounts(calData.counts);
          setProviderErrors(calData.providerErrors || {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const updateClock = () =>
      setClockText(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeVideoUrl = useMemo(() => {
    if (customStreamUrl) return toEmbedUrl(customStreamUrl, true);
    const slot = videoSlots.find((s) => s.slotIndex === activeSlotIndex) || videoSlots[0];
    return toEmbedUrl(slot?.url || "", false);
  }, [customStreamUrl, videoSlots, activeSlotIndex]);

  const todayStr = todayYmd();
  const todayEvents = events.filter((e) => e.date === todayStr);
  const openTasks = tasks.filter((t) => !t.done);
  const selectedDayEvents = events.filter((e) => e.date === selectedCalDate);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "task", title: taskTitle, due: taskDue, notes: taskNotes }),
    });
    setTaskTitle("");
    setTaskNotes("");
    await loadHub();
    showToast("To-Do added.");
  }

  async function toggleTask(t: TaskItem) {
    await fetch("/api/hub", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "task", id: t.id, done: !t.done }),
    });
    await loadHub();
  }

  async function deleteTask(id: string) {
    await fetch("/api/hub", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "task", id }),
    });
    await loadHub();
  }

  async function addShopping(e: React.FormEvent) {
    e.preventDefault();
    if (!buyItem.trim()) return;
    await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "shopping", item: buyItem, price: buyPrice }),
    });
    setBuyItem("");
    setBuyPrice("");
    await loadHub();
    showToast("Shopping item added.");
  }

  async function toggleBuy(b: ShoppingItem) {
    await fetch("/api/hub", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "shopping", id: b.id, bought: !b.bought }),
    });
    await loadHub();
  }

  async function deleteBuy(id: string) {
    await fetch("/api/hub", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "shopping", id }),
    });
    await loadHub();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim() && !noteText.trim()) return;
    await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "note", title: noteTitle, text: noteText }),
    });
    setNoteTitle("");
    setNoteText("");
    await loadHub();
    showToast("Note saved.");
  }

  async function deleteNote(id: string) {
    await fetch("/api/hub", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "note", id }),
    });
    await loadHub();
  }

  async function saveVideoSlots(slots: VideoSlot[]) {
    const res = await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "videoSlots", slots }),
    });
    if (res.ok) {
      const data = await res.json();
      setVideoSlots(data.videoSlots || slots);
      setCustomStreamUrl("");
      showToast("Saved your 4 custom video categories.");
    }
  }

  async function addWidget(kind: string, title: string, url: string) {
    await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "widget", kind, title, url }),
    });
    setWidgetModalOpen(false);
    setCustomWidgetUrl("");
    await loadHub();
  }

  async function removeWidget(id: string) {
    await fetch("/api/hub", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "widget", id }),
    });
    await loadHub();
  }

  async function askSammy(input?: string) {
    const text = (input ?? sammyText).trim();
    if (!text) return;
    setSammyWorking(true);
    try {
      const res = await fetch("/api/sammy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      setSammyReply(data.reply || "Done.");
      if (data.changed) {
        await Promise.all([loadHub(), loadCalendarEvents()]);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window && data.reply) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(data.reply));
      }
    } finally {
      setSammyWorking(false);
    }
  }

  function startDictation() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      showToast("Voice dictation isn't supported in this browser—type below instead.");
      return;
    }
    const r = new Rec();
    r.lang = "en-US";
    r.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || "";
      setSammyText(transcript);
      askSammy(transcript);
    };
    r.start();
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  const miniCal = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = d.getMonth();
    const first = new Date(year, month, 1).getDay();
    const total = new Date(year, month + 1, 0).getDate();
    return {
      title: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      year,
      month,
      first,
      total,
    };
  }, []);

  const navItems: Array<{ id: TabId; label: string }> = [
    { id: "home", label: "🏠 Home" },
    { id: "calendar", label: "📅 Calendar" },
    { id: "inbox", label: "✉️ Inbox" },
    { id: "todo", label: "✅ To-Do" },
    { id: "buy", label: "🛒 Shopping" },
    { id: "notes", label: "📝 Notes" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-gradient-to-r from-[#312e81] to-[#4f46e5] text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl font-extrabold">🧠 LifeHub</span>
          <span className="hidden sm:inline text-xs text-indigo-200 bg-white/10 px-2.5 py-1 rounded-full">
            {user.email}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/onboarding"
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
          >
            ⚙️ Setup Wizard
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
          >
            Sign Out
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-[1420px] w-full mx-auto px-4 py-6 flex flex-col md:flex-row gap-5">
        <aside className="md:w-52 shrink-0">
          <nav className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm flex md:flex-col flex-wrap gap-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== "home" && activeVideoUrl) setPipOpen(true);
                  else setPipOpen(false);
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                  tab === item.id
                    ? "bg-indigo-600 text-white shadow"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 space-y-5">
          {tab === "home" && (
            <>
              <div className="grid lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-5 bg-gradient-to-br from-[#312e81] to-[#4f46e5] text-white rounded-3xl p-6 flex flex-col justify-between shadow-lg">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold">
                      Good morning, {user.name || "Friend"} 👋
                    </h1>
                    <p className="text-indigo-100 text-sm mt-1">Your private command center.</p>
                    <button
                      type="button"
                      onClick={() => setSammyOpen(true)}
                      className="mt-4 w-full py-3.5 rounded-2xl bg-white text-[#312e81] font-extrabold text-sm shadow hover:bg-indigo-50 transition"
                    >
                      🎤 Talk to Sammy
                    </button>
                  </div>
                  <div className="mt-5 bg-white/15 rounded-2xl p-4 text-sm space-y-1">
                    <div className="font-bold">Today&apos;s Summary</div>
                    {todayEvents.length ? (
                      todayEvents.slice(0, 3).map((ev) => (
                        <div key={`${ev.source}-${ev.id}`} className="text-xs text-indigo-100">
                          {ev.time ? `${ev.time} · ` : ""}
                          {ev.title}
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-indigo-100">No appointments today.</div>
                    )}
                    <div className="text-xs pt-1 font-semibold">
                      {openTasks.length} open to-do{openTasks.length === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col gap-3">
                  <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-900">
                    {activeVideoUrl ? (
                      <iframe
                        src={activeVideoUrl}
                        title="LifeHub Video Stream"
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        allowFullScreen
                      />
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                        Click &quot;Customize 4 Videos&quot; below to add a stream.
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {videoSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCustomStreamUrl("");
                          setActiveSlotIndex(idx);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          activeSlotIndex === idx && !customStreamUrl
                            ? "border-indigo-600 bg-indigo-50 text-indigo-900"
                            : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                        }`}
                      >
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                          {slot.category}
                        </div>
                        <div className="text-xs font-bold truncate mt-0.5">{slot.label}</div>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Each user has their own 4 customizable video categories.
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingVideos(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold"
                    >
                      ✏️ Customize 4 Videos
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col max-h-80">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-extrabold">✅ Today&apos;s To-Do</h3>
                    <button
                      type="button"
                      onClick={() => setTab("todo")}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100"
                    >
                      Open
                    </button>
                  </div>
                  <div className="overflow-y-auto space-y-2 text-sm">
                    {tasks.map((t) => (
                      <label key={t.id} className="flex items-center gap-2 py-1 border-b border-slate-100">
                        <input
                          type="checkbox"
                          checked={t.done}
                          onChange={() => toggleTask(t)}
                          className="w-4 h-4"
                        />
                        <span className={t.done ? "line-through text-slate-400" : ""}>{t.title}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col max-h-80">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-extrabold">🛒 Shopping</h3>
                    <button
                      type="button"
                      onClick={() => setTab("buy")}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100"
                    >
                      Open
                    </button>
                  </div>
                  <div className="overflow-y-auto space-y-2 text-sm">
                    {shopping.map((b) => (
                      <label key={b.id} className="flex items-center gap-2 py-1 border-b border-slate-100">
                        <input
                          type="checkbox"
                          checked={b.bought}
                          onChange={() => toggleBuy(b)}
                          className="w-4 h-4"
                        />
                        <span className={b.bought ? "line-through text-slate-400" : ""}>{b.item}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col max-h-80">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-extrabold">📅 {miniCal.title}</h3>
                    <button
                      type="button"
                      onClick={() => setTab("calendar")}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100"
                    >
                      Open
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
                    {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                      <div key={i}>{d}</div>
                    ))}
                    {Array.from({ length: miniCal.first }).map((_, i) => (
                      <div key={`e-${i}`} />
                    ))}
                    {Array.from({ length: miniCal.total }).map((_, idx) => {
                      const day = idx + 1;
                      const ymd = `${miniCal.year}-${String(miniCal.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      return (
                        <button
                          key={ymd}
                          type="button"
                          onClick={() => setSelectedCalDate(ymd)}
                          className={`py-1 rounded text-[11px] font-bold ${
                            selectedCalDate === ymd
                              ? "bg-indigo-600 text-white"
                              : ymd === todayStr
                                ? "bg-indigo-100 text-indigo-900"
                                : "bg-slate-50 hover:bg-slate-100"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600 overflow-y-auto">
                    {selectedDayEvents.length
                      ? selectedDayEvents.map((e) => `${e.time ? `${e.time} ` : ""}${e.title}`).join(" · ")
                      : `No events on ${selectedCalDate}.`}
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                  <h3 className="font-extrabold mb-3">🤖 Talk to AI</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: "ChatGPT", url: "https://chatgpt.com/" },
                      { label: "Gemini", url: "https://gemini.google.com/app" },
                      { label: "Claude", url: "https://claude.ai/new" },
                      { label: "Grok", url: "https://grok.com/" },
                    ].map((ai) => (
                      <a
                        key={ai.label}
                        href={ai.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-center font-bold text-sm"
                      >
                        {ai.label}
                      </a>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-extrabold">📝 Notes</h3>
                    <button
                      type="button"
                      onClick={() => setTab("notes")}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100"
                    >
                      Open
                    </button>
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {notes.slice(0, 5).map((n) => (
                      <div key={n.id} className="font-semibold truncate border-b border-slate-100 pb-1">
                        {n.title}
                      </div>
                    ))}
                    {notes.length === 0 && <div className="text-slate-400 text-xs">No saved notes yet.</div>}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                  <h3 className="font-extrabold mb-3">📌 Quick Space</h3>
                  <div className="space-y-2">
                    {widgets.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                      >
                        {w.kind === "clock" ? (
                          <span>🕒 {clockText || "..."}</span>
                        ) : (
                          <a href={w.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700">
                            {w.title}
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => removeWidget(w.id)}
                          className="text-rose-600 font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setWidgetModalOpen(true)}
                      className="w-full py-2.5 rounded-xl border-2 border-dashed border-slate-300 text-xs font-bold text-slate-500 hover:bg-slate-50"
                    >
                      + Add Widget
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "calendar" && (
            <CalendarTab
              events={events}
              connections={connections}
              counts={eventCounts}
              providerErrors={providerErrors}
              selectedDate={selectedCalDate}
              onSelectDate={setSelectedCalDate}
              onRefresh={loadCalendarEvents}
              onConnectionsUpdated={loadHub}
              onToast={showToast}
              initialShowSetup={Boolean(calConnected || calError)}
              calBannerError={calError}
            />
          )}

          {tab === "inbox" && (
            <InboxTab
              connections={connections}
              onOpenCalendarSetup={() => setTab("calendar")}
              onRefreshHub={async () => {
                await Promise.all([loadHub(), loadCalendarEvents()]);
              }}
              onToast={showToast}
            />
          )}

          {tab === "todo" && (
            <div className="space-y-4">
              <form onSubmit={addTask} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h2 className="text-xl font-extrabold">✅ Add To-Do</h2>
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="What needs to be done?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <textarea
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder="Notes"
                  rows={2}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Add To-Do
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <input
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search to-dos..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {tasks
                  .filter((t) => `${t.title} ${t.notes}`.toLowerCase().includes(taskSearch.toLowerCase()))
                  .map((t) => (
                    <div
                      key={t.id}
                      className="border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <label className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={t.done}
                          onChange={() => toggleTask(t)}
                          className="w-4 h-4 mt-1"
                        />
                        <div>
                          <div className={`font-bold text-sm ${t.done ? "line-through text-slate-400" : ""}`}>
                            {t.title}
                          </div>
                          {t.notes && <div className="text-xs text-slate-500 mt-0.5">{t.notes}</div>}
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteTask(t.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === "buy" && (
            <div className="space-y-4">
              <form onSubmit={addShopping} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h2 className="text-xl font-extrabold">🛒 Add Shopping Item</h2>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={buyItem}
                    onChange={(e) => setBuyItem(e.target.value)}
                    placeholder="What do you need?"
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    placeholder="Price (optional)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Add Item
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <input
                  value={buySearch}
                  onChange={(e) => setBuySearch(e.target.value)}
                  placeholder="Search shopping list..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {shopping
                  .filter((b) => `${b.item} ${b.price}`.toLowerCase().includes(buySearch.toLowerCase()))
                  .map((b) => (
                    <div
                      key={b.id}
                      className="border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={b.bought}
                          onChange={() => toggleBuy(b)}
                          className="w-4 h-4"
                        />
                        <span className={`font-bold text-sm ${b.bought ? "line-through text-slate-400" : ""}`}>
                          {b.item} {b.price ? `(${b.price})` : ""}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteBuy(b.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <form onSubmit={addNote} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h2 className="text-xl font-extrabold">📝 New Note</h2>
                <input
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <textarea
                  required
                  rows={4}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write your note..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Save Note
                </button>
              </form>

              <div className="space-y-3">
                {notes.map((n) => (
                  <div key={n.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-extrabold">{n.title}</h3>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap mt-1">{n.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteNote(n.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {pipOpen && tab !== "home" && activeVideoUrl && (
        <div className="fixed bottom-4 right-4 z-40 w-80 aspect-video rounded-2xl overflow-hidden shadow-2xl bg-black border border-slate-700">
          <button
            type="button"
            onClick={() => setPipOpen(false)}
            className="absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-lg bg-black/70 text-white font-bold text-sm"
          >
            ×
          </button>
          <iframe src={activeVideoUrl} title="Mini player" className="w-full h-full border-0" />
        </div>
      )}

      {editingVideos && (
        <VideoEditorModal
          slots={videoSlots}
          onClose={() => setEditingVideos(false)}
          onSave={saveVideoSlots}
        />
      )}

      {widgetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setWidgetModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-extrabold">📌 Add Widget</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => addWidget("clock", "Clock", "")}
                className="py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
              >
                Clock
              </button>
              <button
                type="button"
                onClick={() => addWidget("weather", "Weather", "https://weather.com")}
                className="py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
              >
                Weather
              </button>
              <button
                type="button"
                onClick={() => addWidget("news", "News", "https://news.google.com")}
                className="py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
              >
                News
              </button>
              <button
                type="button"
                onClick={() => addWidget("youtube", "YouTube", "https://youtube.com")}
                className="py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
              >
                YouTube
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={customWidgetUrl}
                onChange={(e) => setCustomWidgetUrl(e.target.value)}
                placeholder="https://any-website.com"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (!customWidgetUrl.trim()) return;
                  const url = /^https?:\/\//i.test(customWidgetUrl)
                    ? customWidgetUrl.trim()
                    : `https://${customWidgetUrl.trim()}`;
                  addWidget("link", url.replace(/^https?:\/\//, "").split("/")[0], url);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {sammyOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSammyOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-extrabold">🎤 Talk to Sammy</h3>
            <button
              type="button"
              onClick={startDictation}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm"
            >
              🎤 Speak Now
            </button>
            <textarea
              rows={3}
              value={sammyText}
              onChange={(e) => setSammyText(e.target.value)}
              placeholder='Try: "Schedule dentist tomorrow at 2pm" or "Add milk to shopping list"'
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            {sammyReply && (
              <div className="p-3.5 rounded-2xl bg-indigo-50 text-indigo-950 text-sm font-semibold">
                {sammyReply}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSammyOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => askSammy()}
                disabled={sammyWorking}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold"
              >
                {sammyWorking ? "Working..." : "Ask Sammy"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl text-sm font-semibold shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function LifeHubClient({
  initialUser,
}: {
  initialUser: { id: string; name: string; email: string };
}) {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading LifeHub...</div>}>
      <HubInner initialUser={initialUser} />
    </Suspense>
  );
}
