"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Calendar, Mail, Tv, CheckSquare, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";

export default function LandingPage() {
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");

  async function launchDemo() {
    setDemoLoading(true);
    setError("");
    try {
      const res = await fetch("/api/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start demo.");
      router.push("/hub");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Demo is unavailable until DATABASE_URL is configured.");
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-gradient-to-br from-[#1e1b4b] via-[#312e81] to-[#4f46e5] text-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-white/15 grid place-items-center">🧠</span>
            LifeHub
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/20 transition"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 rounded-xl text-sm font-bold bg-white text-[#312e81] hover:bg-indigo-50 transition"
            >
              Create Account
            </Link>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-5">
              <Sparkles className="w-3.5 h-3.5" /> Private Multi-User Workspace
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold leading-tight tracking-tight">
              Your life, calendars, inbox, and live feeds. One private hub.
            </h1>
            <p className="mt-5 text-indigo-100 text-lg leading-relaxed">
              Create your own account, customize your 4 Home video categories, and connect Google,
              Microsoft Outlook, and Apple iCloud for real two-way calendar sync and unified email.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-[#312e81] font-extrabold shadow-lg hover:bg-indigo-50 transition"
              >
                Get Started Free <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={launchDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold shadow-lg transition disabled:opacity-60"
              >
                {demoLoading ? "Preparing Sandbox..." : "Try Instant Investor Demo"}
              </button>
            </div>
            {error && (
              <p className="mt-4 text-sm text-rose-200 bg-rose-950/50 border border-rose-400/30 rounded-xl px-4 py-2.5">
                {error}
              </p>
            )}
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between text-sm font-semibold text-indigo-100">
              <span>Live Workspace Preview</span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-xs">
                Isolated Per User
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/10 rounded-2xl p-4">
                <Calendar className="w-5 h-5 text-indigo-200 mb-2" />
                <div className="font-bold text-sm">2-Way Calendar</div>
                <div className="text-xs text-indigo-200 mt-1">Google + Outlook + Apple</div>
              </div>
              <div className="bg-white/10 rounded-2xl p-4">
                <Mail className="w-5 h-5 text-emerald-300 mb-2" />
                <div className="font-bold text-sm">Unified Inbox</div>
                <div className="text-xs text-indigo-200 mt-1">Email → Event in 1 click</div>
              </div>
              <div className="bg-white/10 rounded-2xl p-4">
                <Tv className="w-5 h-5 text-amber-300 mb-2" />
                <div className="font-bold text-sm">4 Custom Streams</div>
                <div className="text-xs text-indigo-200 mt-1">Pick any 4 categories &amp; URLs</div>
              </div>
              <div className="bg-white/10 rounded-2xl p-4">
                <CheckSquare className="w-5 h-5 text-sky-300 mb-2" />
                <div className="font-bold text-sm">Sammy Voice AI</div>
                <div className="text-xs text-indigo-200 mt-1">Tasks, shopping &amp; notes</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 grid md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <ShieldCheck className="w-7 h-7 text-indigo-600 mb-3" />
          <h2 className="font-bold text-lg">100% Private Per Account</h2>
          <p className="text-slate-600 text-sm mt-2 leading-relaxed">
            Every user creates their own login. Tasks, shopping lists, notes, video feeds, and
            encrypted OAuth/CalDAV credentials are strictly isolated per account.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <Tv className="w-7 h-7 text-indigo-600 mb-3" />
          <h2 className="font-bold text-lg">Your Own 4 Video Categories</h2>
          <p className="text-slate-600 text-sm mt-2 leading-relaxed">
            Choose News, Finance, Sports, Music, Weather, or paste any YouTube channel/video link
            into your 4 quick-switch tiles with automatic corner mini-player PiP.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <Mail className="w-7 h-7 text-indigo-600 mb-3" />
          <h2 className="font-bold text-lg">Better Than Outlook</h2>
          <p className="text-slate-600 text-sm mt-2 leading-relaxed">
            Read and reply to Outlook, iCloud Mail, and Gmail alongside your calendars, to-dos,
            and Sammy AI—turn any email into an appointment or task in one click.
          </p>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 px-6 text-sm text-slate-500 flex flex-wrap items-center justify-between gap-4 max-w-6xl mx-auto w-full">
        <span>© 2026 LifeHub — Your life. One place.</span>
        <div className="flex gap-5">
          <Link href="/privacy" className="hover:text-slate-900">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-slate-900">
            Terms of Service
          </Link>
        </div>
      </footer>
    </div>
  );
}
