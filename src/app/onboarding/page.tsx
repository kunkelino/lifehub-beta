"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_VIDEO_SLOTS, VIDEO_CATEGORY_PRESETS, type VideoSlotInput } from "@/lib/youtube";

export default function OnboardingPage() {
  const router = useRouter();
  const [slots, setSlots] = useState<VideoSlotInput[]>(DEFAULT_VIDEO_SLOTS);
  const [appleId, setAppleId] = useState("");
  const [applePw, setApplePw] = useState("");
  const [appleMsg, setAppleMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [connections, setConnections] = useState<Record<string, { connected: boolean; accountEmail: string }>>({});

  useEffect(() => {
    fetch("/api/hub?seed=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.videoSlots) && data.videoSlots.length) {
          setSlots(data.videoSlots);
        }
        if (data.connections) setConnections(data.connections);
      })
      .catch(() => {});
  }, []);

  function updateSlot(index: number, patch: Partial<VideoSlotInput>) {
    setSlots((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch, slotIndex: index } : s))
    );
  }

  async function saveVideosAndContinue() {
    setSaving(true);
    try {
      await fetch("/api/hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "videoSlots", slots }),
      });
      router.push("/hub");
    } finally {
      setSaving(false);
    }
  }

  async function connectApple(e: React.FormEvent) {
    e.preventDefault();
    setAppleMsg("Connecting to Apple iCloud...");
    const res = await fetch("/api/calendar/connect/apple", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appleId, appPassword: applePw }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppleMsg(data.error || "Apple connection failed.");
      return;
    }
    setApplePw("");
    setAppleMsg(`Connected as ${data.accountEmail}`);
    setConnections((c) => ({
      ...c,
      apple: { connected: true, accountEmail: data.accountEmail },
    }));
  }

  return (
    <div className="min-h-screen bg-[#f4f7fb] py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-gradient-to-r from-[#312e81] to-[#4f46e5] text-white rounded-3xl p-8 shadow-lg">
          <h1 className="text-3xl font-extrabold">Welcome to your private LifeHub</h1>
          <p className="text-indigo-100 mt-2">
            Step 1: Customize your 4 Home video categories. Step 2: Connect whichever calendars
            and email accounts you want (you can always change these later).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-xl font-bold">1. Pick Your 4 Video Categories</h2>
            <p className="text-sm text-slate-500 mt-1">
              Choose a category &amp; label for each of your 4 Home tiles, or click a quick preset.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {VIDEO_CATEGORY_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    const target = slots.findIndex((s) => !s.url) !== -1 ? slots.findIndex((s) => !s.url) : 0;
                    updateSlot(target, p);
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                >
                  + {p.category}: {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {slots.map((slot, idx) => (
              <div key={idx} className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                  Video Slot {idx + 1}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={slot.category}
                    onChange={(e) => updateSlot(idx, { category: e.target.value })}
                    placeholder="Category (e.g. News)"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  />
                  <input
                    value={slot.label}
                    onChange={(e) => updateSlot(idx, { label: e.target.value })}
                    placeholder="Tile label (e.g. FOX)"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  />
                </div>
                <input
                  value={slot.url}
                  onChange={(e) => updateSlot(idx, { url: e.target.value })}
                  placeholder="https://youtube.com/watch?v=... or @channel"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <h2 className="text-xl font-bold">2. Connect Calendars &amp; Email (Optional)</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="font-bold">Google (Calendar &amp; Gmail)</div>
              <p className="text-xs text-slate-500">
                1-click sign-in via Google.
              </p>
              {connections.google?.connected ? (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
                  Connected as {connections.google.accountEmail}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/api/calendar/connect/google";
                  }}
                  className="inline-block px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800"
                >
                  Connect Google
                </button>
              )}
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="font-bold">Microsoft Outlook (Mail + Calendar)</div>
              <p className="text-xs text-slate-500">
                1-click sign-in covers both Outlook Mail &amp; Calendar.
              </p>
              {connections.microsoft?.connected ? (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
                  Connected as {connections.microsoft.accountEmail}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/api/calendar/connect/microsoft";
                  }}
                  className="inline-block px-4 py-2 rounded-xl bg-sky-700 text-white text-sm font-bold hover:bg-sky-800"
                >
                  Connect Outlook
                </button>
              )}
            </div>
          </div>

          <form onSubmit={connectApple} className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
            <div className="font-bold">Apple iCloud (Calendar + iCloud Mail)</div>
            <p className="text-xs text-slate-500">
              Generate a 16-letter app-specific password at{" "}
              <a
                href="https://account.apple.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 underline"
              >
                account.apple.com
              </a>{" "}
              under Sign-In and Security → App-Specific Passwords.
            </p>
            <div className="grid md:grid-cols-2 gap-3">
              <input
                type="text"
                inputMode="email"
                autoComplete="off"
                value={appleId}
                onChange={(e) => setAppleId(e.target.value)}
                placeholder="Apple ID email (name@icloud.com)"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
              <input
                type="text"
                autoComplete="off"
                value={applePw}
                onChange={(e) => setApplePw(e.target.value)}
                placeholder="App-specific password (xxxx-xxxx-xxxx-xxxx)"
                className="masked-secret px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
              >
                Connect Apple iCloud
              </button>
              {appleMsg && <span className="text-xs font-semibold text-slate-700">{appleMsg}</span>}
            </div>
          </form>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={saveVideosAndContinue}
            disabled={saving}
            className="px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold shadow-lg transition disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save & Open My LifeHub →"}
          </button>
        </div>
      </div>
    </div>
  );
}
