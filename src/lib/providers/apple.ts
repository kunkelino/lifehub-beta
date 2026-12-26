import { randomBytes } from "node:crypto";
import type { CalendarEventDTO, EmailMessageDTO } from "./google";
import {
  getImapMessageBody,
  listImapMessages,
  sendSmtpMessage,
  type ImapSmtpConfig,
} from "./imap-shared";

export interface AppleConnectionPayload {
  appleId: string;
  appPassword: string;
  calendarUrl: string;
  calendarUrls: string[];
}

function appleBasicAuth(appleId: string, appPassword: string): string {
  const cleanId = String(appleId || "").trim();
  const cleanPw = String(appPassword || "")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, "");
  return "Basic " + Buffer.from(`${cleanId}:${cleanPw}`, "utf8").toString("base64");
}

function isAllowedAppleUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "icloud.com" ||
        parsed.hostname.endsWith(".icloud.com") ||
        parsed.hostname.endsWith(".apple.com"))
    );
  } catch {
    return false;
  }
}

async function appleCaldavFetch(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {}
) {
  let currentUrl = url;
  for (let hop = 0; hop < 5; hop++) {
    const headers: Record<string, string> = {
      "User-Agent": "LifeHubApp/1.0",
      ...(options.headers || {}),
    };
    const response = await fetch(currentUrl, {
      method: options.method || "GET",
      redirect: "manual",
      headers,
      body: options.body,
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { response, url: currentUrl };
      const nextUrl = new URL(location, currentUrl).toString();
      if (!isAllowedAppleUrl(nextUrl)) {
        throw new Error("Unexpected Apple CalDAV redirect host.");
      }
      currentUrl = nextUrl;
      continue;
    }
    return { response, url: currentUrl };
  }
  throw new Error("Too many redirects from Apple CalDAV.");
}

function hrefFromBlock(xml: string, tag: string): string {
  const pattern = `<(?:[A-Za-z0-9_-]+:)?${tag}[^>]*>[\\s\\S]*?<(?:[A-Za-z0-9_-]+:)?href[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?href>`;
  const match = String(xml || "").match(new RegExp(pattern, "i"));
  return match ? match[1].trim().replace(/&amp;/g, "&") : "";
}

async function applePropfind(url: string, auth: string, depth: number, body: string) {
  const { response, url: finalUrl } = await appleCaldavFetch(url, {
    method: "PROPFIND",
    headers: {
      Authorization: auth,
      Depth: String(depth),
      "Content-Type": "text/xml; charset=utf-8",
    },
    body,
  });
  const text = await response.text();
  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Apple CalDAV authorization failed (HTTP ${response.status}). Check your full Apple ID email and app-specific password from account.apple.com.`
    );
  }
  if (!response.ok && response.status !== 207) {
    throw new Error(`Apple CalDAV request failed (HTTP ${response.status}).`);
  }
  return { response, url: finalUrl, text };
}

export async function discoverAppleCalendars(
  appleId: string,
  appPassword: string
): Promise<AppleConnectionPayload> {
  const auth = appleBasicAuth(appleId, appPassword);
  const principalXml =
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>';
  const principal = await applePropfind("https://caldav.icloud.com/", auth, 0, principalXml);
  const principalHref = hrefFromBlock(principal.text, "current-user-principal");
  if (!principalHref) throw new Error("Apple did not return a CalDAV principal.");

  const principalUrl = new URL(
    principalHref,
    principal.url || "https://caldav.icloud.com/"
  ).toString();
  const homeXml =
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>';
  const home = await applePropfind(principalUrl, auth, 0, homeXml);
  const homeHref = hrefFromBlock(home.text, "calendar-home-set");
  if (!homeHref) throw new Error("Apple did not return a calendar home.");

  const homeUrl = new URL(homeHref, home.url || principalUrl).toString();
  const listXml =
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/><c:supported-calendar-component-set/></d:prop></d:propfind>';
  const listing = await applePropfind(homeUrl, auth, 1, listXml);

  const responses =
    listing.text.match(
      /<(?:(?:[A-Za-z0-9_-]+):)?response[\s\S]*?<\/(?:(?:[A-Za-z0-9_-]+):)?response>/gi
    ) || [];

  const candidates: Array<{ url: string; displayName: string; readOnly: boolean }> = [];
  for (const item of responses) {
    if (!/<(?:(?:[A-Za-z0-9_-]+):)?calendar(?:\s|\/|>)/i.test(item)) continue;
    if (
      /<(?:(?:[A-Za-z0-9_-]+):)?(?:schedule-inbox|schedule-outbox|subscribed|notification)(?:\s|\/|>)/i.test(
        item
      )
    ) {
      continue;
    }
    if (/supported-calendar-component-set/i.test(item) && !/name=["']VEVENT["']/i.test(item)) {
      continue;
    }
    const href = item.match(
      /<(?:[A-Za-z0-9_-]+:)?href[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?href>/i
    );
    if (!href) continue;
    const nameMatch = item.match(
      /<(?:[A-Za-z0-9_-]+:)?displayname[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?displayname>/i
    );
    const displayName = nameMatch ? nameMatch[1].trim() : "";
    const readOnly = /<(?:(?:[A-Za-z0-9_-]+):)?read-only(?:\s|\/|>)/i.test(item);
    const resolvedUrl = new URL(
      href[1].trim().replace(/&amp;/g, "&"),
      listing.url || homeUrl
    ).toString();
    candidates.push({ url: resolvedUrl, displayName, readOnly });
  }

  const writable = candidates.filter((c) => !c.readOnly);
  const preferred =
    writable.find((c) => /^home$/i.test(c.displayName)) ||
    writable.find((c) => /^calendar$/i.test(c.displayName)) ||
    writable[0];
  if (!preferred) {
    throw new Error("No writable Apple Calendar was found in this iCloud account.");
  }

  return {
    appleId: appleId.trim(),
    appPassword,
    calendarUrl: preferred.url,
    calendarUrls: candidates.map((c) => c.url),
  };
}

function decodeXml(value: string): string {
  return String(value || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function unescapeIcs(value: string): string {
  return String(value || "")
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function nextYmd(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function parseIcsDate(value: string): { date: string; time: string } {
  const raw = String(value || "").trim();
  if (/^\d{8}$/.test(raw)) {
    return {
      date: `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`,
      time: "",
    };
  }
  const utc = /Z$/.test(raw);
  const norm = raw.replace(/Z$/, "");
  const d = norm.slice(0, 8);
  const t = norm.length >= 15 ? norm.slice(9, 15) : "";
  if (!d || !t) {
    return {
      date: d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : "",
      time: "",
    };
  }
  if (utc) {
    const instant = new Date(
      `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}Z`
    );
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
    const get = (k: string) => parts.find((p) => p.type === k)?.value || "";
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      time: `${get("hour")}:${get("minute")}`,
    };
  }
  return {
    date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
    time: `${t.slice(0, 2)}:${t.slice(2, 4)}`,
  };
}

function parseAppleIcs(ics: string): CalendarEventDTO[] {
  const unfolded = String(ics || "").replace(/\r?\n[ \t]/g, "");
  return unfolded
    .split(/BEGIN:VEVENT/i)
    .slice(1)
    .map((block) => {
      const lines = block.split(/\r?\n/);
      const find = (name: string) =>
        lines.find((line) => new RegExp(`^${name}(?:;[^:]*)?:`, "i").test(line)) || "";
      const val = (line: string) => (line ? line.slice(line.indexOf(":") + 1).trim() : "");
      const start = parseIcsDate(val(find("DTSTART")));
      const end = parseIcsDate(val(find("DTEND")));
      const uid = val(find("UID"));
      if (!start.date || !uid) return null;
      const cleanId = uid.replace(/@omniaihub\.net$/i, "").replace(/@lifehub\.app$/i, "");
      return {
        id: cleanId,
        externalId: uid,
        source: "apple" as const,
        title: unescapeIcs(val(find("SUMMARY"))) || "(No title)",
        date: start.date,
        time: start.time,
        endTime: end.time,
        notes: unescapeIcs(val(find("DESCRIPTION"))),
      };
    })
    .filter(Boolean) as CalendarEventDTO[];
}

export async function listAppleEvents(
  conn: AppleConnectionPayload
): Promise<CalendarEventDTO[]> {
  const auth = appleBasicAuth(conn.appleId, conn.appPassword);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const ymd = `${parts.find((p) => p.type === "year")?.value}${parts.find((p) => p.type === "month")?.value}${parts.find((p) => p.type === "day")?.value}`;
  const report = `<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${ymd}T000000Z" end="20301231T235959Z"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;

  const urls = conn.calendarUrls?.length ? conn.calendarUrls : [conn.calendarUrl];
  const settled = await Promise.allSettled(
    urls.map(async (calUrl) => {
      const { response } = await appleCaldavFetch(calUrl, {
        method: "REPORT",
        headers: {
          Authorization: auth,
          Depth: "1",
          "Content-Type": "text/xml; charset=utf-8",
        },
        body: report,
      });
      const xml = await response.text();
      if (!response.ok && response.status !== 207) {
        throw new Error(`Apple Calendar events could not be loaded (HTTP ${response.status}).`);
      }
      const blocks = [
        ...xml.matchAll(
          /<(?:[A-Za-z0-9_-]+:)?calendar-data[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?calendar-data>/gi
        ),
      ];
      return blocks.flatMap((m) => parseAppleIcs(decodeXml(m[1])));
    })
  );

  const ok = settled.filter((r): r is PromiseFulfilledResult<CalendarEventDTO[]> => r.status === "fulfilled");
  if (!ok.length) {
    const firstErr = settled[0] as PromiseRejectedResult;
    throw firstErr.reason;
  }

  const seen = new Set<string>();
  const out: CalendarEventDTO[] = [];
  for (const res of ok) {
    for (const ev of res.value) {
      const key = ev.externalId || ev.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(ev);
    }
  }
  return out;
}

export async function upsertAppleEvent(
  conn: AppleConnectionPayload,
  input: {
    id: string;
    title: string;
    date: string;
    time?: string;
    endTime?: string;
    notes?: string;
  }
) {
  const auth = appleBasicAuth(conn.appleId, conn.appPassword);
  const esc = (v: string) =>
    String(v || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  const datePart = input.date.replace(/-/g, "");
  const timed = !!input.time;
  const start = timed ? `${datePart}T${input.time!.replace(/:/g, "")}00` : datePart;
  const end = timed
    ? `${datePart}T${(input.endTime || input.time!).replace(/:/g, "")}00`
    : nextYmd(input.date).replace(/-/g, "");
  const uid = `${input.id || randomBytes(12).toString("hex")}@lifehub.app`;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LifeHub//MultiUser//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    timed ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${start}`,
    timed ? `DTEND:${end}` : `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(input.title)}`,
    `DESCRIPTION:${esc(input.notes || "")}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  const base = conn.calendarUrl.endsWith("/") ? conn.calendarUrl : `${conn.calendarUrl}/`;
  const eventUrl = new URL(`${encodeURIComponent(input.id)}.ics`, base).toString();
  const { response } = await appleCaldavFetch(eventUrl, {
    method: "PUT",
    headers: {
      Authorization: auth,
      "Content-Type": "text/calendar; charset=utf-8",
    },
    body: ics,
  });
  if (!response.ok) {
    throw new Error(`Apple Calendar save failed (HTTP ${response.status}).`);
  }
}

export async function deleteAppleEvent(conn: AppleConnectionPayload, eventId: string) {
  const auth = appleBasicAuth(conn.appleId, conn.appPassword);
  const base = conn.calendarUrl.endsWith("/") ? conn.calendarUrl : `${conn.calendarUrl}/`;
  const eventUrl = new URL(`${encodeURIComponent(eventId)}.ics`, base).toString();
  const { response } = await appleCaldavFetch(eventUrl, {
    method: "DELETE",
    headers: { Authorization: auth },
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Apple Calendar deletion failed (HTTP ${response.status}).`);
  }
}

function appleMailCfg(conn: AppleConnectionPayload): ImapSmtpConfig {
  return {
    provider: "apple",
    email: conn.appleId,
    password: conn.appPassword,
    imapHost: "imap.mail.me.com",
    imapPort: 993,
    smtpHost: "smtp.mail.me.com",
    smtpPort: 587,
  };
}

export async function listAppleMailMessages(
  conn: AppleConnectionPayload
): Promise<EmailMessageDTO[]> {
  return listImapMessages(appleMailCfg(conn));
}

export async function getAppleMailBody(
  conn: AppleConnectionPayload,
  uidStr: string
): Promise<string> {
  return getImapMessageBody(appleMailCfg(conn), uidStr);
}

export async function sendAppleMailMessage(
  conn: AppleConnectionPayload,
  input: { to: string; subject: string; body: string }
) {
  return sendSmtpMessage(appleMailCfg(conn), input);
}
