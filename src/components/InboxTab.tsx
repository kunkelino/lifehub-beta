"use client";

import { useEffect, useState } from "react";
import type { ConnectionInfo, EmailMessageItem } from "./types";

interface Props {
  connections: Record<"google" | "microsoft" | "apple" | "imap", ConnectionInfo>;
  onOpenCalendarSetup: () => void;
  onRefreshHub: () => Promise<void>;
  onToast: (msg: string) => void;
}

export default function InboxTab({
  connections,
  onOpenCalendarSetup,
  onRefreshHub,
  onToast,
}: Props) {
  const [messages, setMessages] = useState<EmailMessageItem[]>([]);
  const [providerNotes, setProviderNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<EmailMessageItem | null>(null);
  const [selectedBody, setSelectedBody] = useState("");
  const [loadingBody, setLoadingBody] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeProvider, setComposeProvider] = useState<"outlook" | "apple" | "google" | "imap">(
    connections.microsoft?.connected
      ? "outlook"
      : connections.apple?.connected
        ? "apple"
        : connections.imap?.connected
          ? "imap"
          : "google"
  );
  const [imapModalOpen, setImapModalOpen] = useState(false);
  const [imapEmail, setImapEmail] = useState("");
  const [imapPassword, setImapPassword] = useState("");
  const [imapHost, setImapHost] = useState("imap.mail.yahoo.com");
  const [imapPort, setImapPort] = useState(993);
  const [smtpHost, setSmtpHost] = useState("smtp.mail.yahoo.com");
  const [smtpPort, setSmtpPort] = useState(465);
  const [imapConnecting, setImapConnecting] = useState(false);
  const [imapErr, setImapErr] = useState("");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  async function loadInbox() {
    setLoading(true);
    try {
      const res = await fetch("/api/mail");
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        setProviderNotes(data.providerNotes || {});
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/mail")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setMessages(data.messages || []);
        setProviderNotes(data.providerNotes || {});
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function openMessage(msg: EmailMessageItem) {
    setSelected(msg);
    setSelectedBody("");
    setLoadingBody(true);
    try {
      const res = await fetch(
        `/api/mail?provider=${encodeURIComponent(msg.provider)}&id=${encodeURIComponent(msg.id)}`
      );
      const data = await res.json();
      setSelectedBody(data.bodyText || msg.snippet);
    } catch {
      setSelectedBody(msg.snippet);
    } finally {
      setLoadingBody(false);
    }
  }

  async function sendEmail(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: composeProvider, to, subject, body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send.");
      setComposeOpen(false);
      setTo("");
      setSubject("");
      setBody("");
      onToast("Email sent.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setSending(false);
    }
  }

  async function turnIntoTask(msg: EmailMessageItem) {
    await fetch("/api/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "task",
        title: `Email: ${msg.subject}`,
        notes: `From ${msg.from}\n${selectedBody || msg.snippet}`,
      }),
    });
    await onRefreshHub();
    onToast("Added email to your To-Do list.");
  }

  async function turnIntoEvent(msg: EmailMessageItem) {
    const today = new Date().toISOString().slice(0, 10);
    await fetch("/api/calendar/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: msg.subject,
        date: today,
        time: "10:00",
        endTime: "10:30",
        notes: `From ${msg.from}\n${(selectedBody || msg.snippet).slice(0, 400)}`,
      }),
    });
    await onRefreshHub();
    onToast("Created calendar event & synced.");
  }

  async function connectCustomImap(e: React.FormEvent) {
    e.preventDefault();
    setImapConnecting(true);
    setImapErr("");
    try {
      const res = await fetch("/api/calendar/connect/imap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: imapEmail,
          password: imapPassword,
          imapHost,
          imapPort,
          smtpHost,
          smtpPort,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not connect mailbox.");
      setImapPassword("");
      setImapModalOpen(false);
      await onRefreshHub();
      await loadInbox();
      onToast(`Connected ${data.accountEmail}`);
    } catch (err) {
      setImapErr(err instanceof Error ? err.message : "IMAP connection failed.");
    } finally {
      setImapConnecting(false);
    }
  }

  const anyConnected =
    connections.microsoft?.connected ||
    connections.apple?.connected ||
    connections.google?.connected ||
    connections.imap?.connected;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">✉️ Unified Inbox</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Read Outlook, Apple iCloud Mail, Gmail, Yahoo, AOL, Zoho, or custom domain email—turn any email into an event or to-do.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setImapModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-bold"
          >
            + Add Yahoo / Custom Email
          </button>
          <button
            type="button"
            onClick={loadInbox}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-bold"
          >
            {loading ? "Refreshing..." : "🔄 Refresh"}
          </button>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
          >
            ✏️ Compose
          </button>
        </div>
      </div>

      {Object.entries(providerNotes).map(([prov, note]) => (
        <div
          key={prov}
          className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5"
        >
          <strong className="uppercase">{prov}:</strong> {note}
        </div>
      ))}

      {!anyConnected ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-slate-600 text-sm">
            Connect Outlook, Apple iCloud, or Google in Calendar Setup to view and send your emails here.
          </p>
          <button
            type="button"
            onClick={onOpenCalendarSetup}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
          >
            Connect Email &amp; Calendar
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-3 space-y-2 max-h-[600px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="p-4 text-sm text-slate-500">
                {loading ? "Loading inbox..." : "No messages found."}
              </div>
            ) : (
              messages.map((m) => (
                <button
                  key={`${m.provider}-${m.id}`}
                  type="button"
                  onClick={() => openMessage(m)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    selected?.id === m.id
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-100 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold truncate">{m.from || m.provider}</span>
                    <span className="uppercase px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold">
                      {m.provider}
                    </span>
                  </div>
                  <div className={`text-sm mt-1 truncate ${m.unread ? "font-extrabold" : "font-semibold"}`}>
                    {m.subject}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{m.snippet}</div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 min-h-[340px]">
            {!selected ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                Select an email on the left to read, reply, or turn it into an event.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-slate-200 pb-3">
                  <h3 className="text-lg font-extrabold">{selected.subject}</h3>
                  <div className="text-xs text-slate-500 mt-1">
                    From: {selected.from} · {selected.date ? new Date(selected.date).toLocaleString() : ""}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setComposeProvider(selected.provider);
                        const emailMatch = selected.from.match(/<([^>]+)>/);
                        setTo(emailMatch ? emailMatch[1] : selected.from);
                        setSubject(
                          selected.subject.startsWith("Re:")
                            ? selected.subject
                            : `Re: ${selected.subject}`
                        );
                        setComposeOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                    >
                      ↩️ Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => turnIntoEvent(selected)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold"
                    >
                      📅 Turn into Event
                    </button>
                    <button
                      type="button"
                      onClick={() => turnIntoTask(selected)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold"
                    >
                      ✅ Turn into To-Do
                    </button>
                  </div>
                </div>
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {loadingBody ? "Loading message body..." : selectedBody || selected.snippet}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setComposeOpen(false)}
        >
          <form
            onSubmit={sendEmail}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-3"
          >
            <h3 className="text-lg font-extrabold">Compose Email</h3>
            <select
              value={composeProvider}
              onChange={(e) =>
                setComposeProvider(e.target.value as "outlook" | "apple" | "google" | "imap")
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            >
              <option value="outlook">Send via Outlook</option>
              <option value="apple">Send via Apple iCloud</option>
              <option value="google">Send via Gmail</option>
              <option value="imap">Send via Custom IMAP/SMTP</option>
            </select>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="To (recipient@example.com)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-60"
              >
                {sending ? "Sending..." : "Send Email"}
              </button>
            </div>
          </form>
        </div>
      )}

      {imapModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setImapModalOpen(false)}
        >
          <form
            onSubmit={connectCustomImap}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-3"
          >
            <h3 className="text-lg font-extrabold">Connect Any Email (Yahoo / AOL / Zoho / Custom)</h3>
            <div className="flex flex-wrap gap-2">
              {[
                { name: "Yahoo", imap: "imap.mail.yahoo.com", smtp: "smtp.mail.yahoo.com", sPort: 465 },
                { name: "AOL", imap: "imap.aol.com", smtp: "smtp.aol.com", sPort: 465 },
                { name: "Zoho", imap: "imap.zoho.com", smtp: "smtp.zoho.com", sPort: 465 },
              ].map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setImapHost(p.imap);
                    setImapPort(993);
                    setSmtpHost(p.smtp);
                    setSmtpPort(p.sPort);
                  }}
                  className="text-xs font-bold px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                >
                  {p.name} Preset
                </button>
              ))}
            </div>
            <input
              type="email"
              required
              value={imapEmail}
              onChange={(e) => setImapEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <input
              type="text"
              required
              autoComplete="off"
              value={imapPassword}
              onChange={(e) => setImapPassword(e.target.value)}
              placeholder="App password or mailbox password"
              className="masked-secret w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={imapHost}
                onChange={(e) => setImapHost(e.target.value)}
                placeholder="IMAP host"
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="number"
                required
                value={imapPort}
                onChange={(e) => setImapPort(Number(e.target.value))}
                placeholder="993"
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="SMTP host"
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="number"
                required
                value={smtpPort}
                onChange={(e) => setSmtpPort(Number(e.target.value))}
                placeholder="465"
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            {imapErr && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {imapErr}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImapModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={imapConnecting}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-60"
              >
                {imapConnecting ? "Testing..." : "Connect Email"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
