export interface GoogleTokenPayload {
  refreshToken: string;
  email: string;
  scopes: string[];
}

export interface CalendarEventDTO {
  id: string;
  source: "lifehub" | "google" | "outlook" | "apple";
  externalId?: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  notes: string;
}

export interface EmailMessageDTO {
  id: string;
  provider: "google" | "outlook" | "apple" | "imap";
  threadId?: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  bodyText?: string;
  unread: boolean;
}

export function getGoogleScopes(): string[] {
  const scopes = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/userinfo.email",
  ];
  if (process.env.GOOGLE_INCLUDE_GMAIL === "true") {
    scopes.push("https://www.googleapis.com/auth/gmail.modify");
  }
  return scopes;
}

export function buildGoogleAuthUrl(baseUrl: string, state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID is not configured.");
  const redirectUri = `${baseUrl}/api/calendar/callback/google`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: getGoogleScopes().join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(baseUrl: string, code: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials are not configured on the server.");
  }
  const redirectUri = `${baseUrl}/api/calendar/callback/google`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokens = await res.json();
  if (!res.ok) {
    throw new Error(tokens.error_description || tokens.error || "Google token exchange failed.");
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const profile = profileRes.ok ? await profileRes.json() : {};
  const scopes = String(tokens.scope || "").split(/\s+/).filter(Boolean);

  return {
    refreshToken: String(tokens.refresh_token || ""),
    email: String(profile.email || ""),
    scopes,
  };
}

export async function getGoogleAccessToken(refreshToken: string): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials are not configured.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || "Google token refresh failed.");
  }
  return String(data.access_token);
}

function nyParts(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

function localOffsetIso(date: string, time: string): string {
  const probe = new Date(`${date}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    timeZoneName: "longOffset",
  }).formatToParts(probe);
  const zone = parts.find((p) => p.type === "timeZoneName")?.value || "GMT-05:00";
  const offset = zone === "GMT" ? "+00:00" : zone.replace("GMT", "");
  return `${date}T${time}:00${offset}`;
}

function nextYmd(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export async function listGoogleEvents(refreshToken: string): Promise<CalendarEventDTO[]> {
  const token = await getGoogleAccessToken(refreshToken);
  const today = nyParts(new Date().toISOString())?.date || new Date().toISOString().slice(0, 10);
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin: localOffsetIso(today, "00:00"),
    timeZone: "America/New_York",
    maxResults: "100",
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Could not load Google Calendar events.");
  }

  return (data.items || []).map((ev: Record<string, unknown>) => {
    const start = (ev.start || {}) as { dateTime?: string; date?: string };
    const end = (ev.end || {}) as { dateTime?: string; date?: string };
    const sp = start.dateTime ? nyParts(start.dateTime) : null;
    const ep = end.dateTime ? nyParts(end.dateTime) : null;
    return {
      id: String(ev.id),
      externalId: String(ev.id),
      source: "google" as const,
      title: String(ev.summary || "(No title)"),
      date: sp ? sp.date : String(start.date || "").slice(0, 10),
      time: start.dateTime ? sp?.time || "" : "",
      endTime: end.dateTime ? ep?.time || "" : "",
      notes: String(ev.description || ""),
    };
  });
}

export async function upsertGoogleEvent(
  refreshToken: string,
  input: {
    externalId?: string;
    title: string;
    date: string;
    time?: string;
    endTime?: string;
    notes?: string;
  }
): Promise<string> {
  const token = await getGoogleAccessToken(refreshToken);
  const timed = !!input.time;
  const body = {
    summary: input.title || "LifeHub Event",
    description: input.notes || "",
    start: timed
      ? { dateTime: localOffsetIso(input.date, input.time!), timeZone: "America/New_York" }
      : { date: input.date },
    end: timed
      ? {
          dateTime: localOffsetIso(input.date, input.endTime || input.time!),
          timeZone: "America/New_York",
        }
      : { date: nextYmd(input.date) },
  };
  const base = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  const url = input.externalId ? `${base}/${encodeURIComponent(input.externalId)}` : base;
  const res = await fetch(url, {
    method: input.externalId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "Failed to save Google event.");
  return String(data.id);
}

export async function deleteGoogleEvent(refreshToken: string, externalId: string) {
  if (!externalId) return;
  const token = await getGoogleAccessToken(refreshToken);
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(externalId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok && res.status !== 404) {
    throw new Error("Failed to delete Google Calendar event.");
  }
}

export async function listGmailMessages(refreshToken: string): Promise<EmailMessageDTO[]> {
  const token = await getGoogleAccessToken(refreshToken);
  const listRes = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=15&q=in:inbox",
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!listRes.ok) {
    const err = await listRes.json().catch(() => ({}));
    throw new Error(
      err.error?.message ||
        "Gmail scope is not enabled for this connection yet (enable GOOGLE_INCLUDE_GMAIL=true)."
    );
  }
  const listData = await listRes.json();
  const ids: Array<{ id: string }> = listData.messages || [];

  const details = await Promise.all(
    ids.slice(0, 12).map(async ({ id }) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!msgRes.ok) return null;
      const msg = await msgRes.json();
      const hdrs: Array<{ name: string; value: string }> = msg.payload?.headers || [];
      const hdr = (name: string) =>
        hdrs.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
      return {
        id: String(msg.id),
        threadId: String(msg.threadId || ""),
        provider: "google" as const,
        from: hdr("From"),
        to: hdr("To"),
        subject: hdr("Subject") || "(No subject)",
        date: hdr("Date"),
        snippet: String(msg.snippet || ""),
        unread: Array.isArray(msg.labelIds) && msg.labelIds.includes("UNREAD"),
      };
    })
  );

  return details.filter(Boolean) as EmailMessageDTO[];
}

export async function getGmailMessageBody(refreshToken: string, messageId: string): Promise<string> {
  const token = await getGoogleAccessToken(refreshToken);
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw new Error("Could not load Gmail message.");
  const data = await res.json();

  function extractText(part: Record<string, unknown>): string {
    const body = part.body as { data?: string } | undefined;
    if (part.mimeType === "text/plain" && body?.data) {
      return Buffer.from(body.data, "base64url").toString("utf8");
    }
    const parts = (part.parts || []) as Array<Record<string, unknown>>;
    for (const child of parts) {
      const text = extractText(child);
      if (text) return text;
    }
    if (body?.data) {
      return Buffer.from(body.data, "base64url")
        .toString("utf8")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }
    return "";
  }

  return extractText(data.payload || {}) || String(data.snippet || "");
}

export async function sendGmailMessage(
  refreshToken: string,
  input: { to: string; subject: string; body: string }
) {
  const token = await getGoogleAccessToken(refreshToken);
  const rawMessage = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    input.body,
  ].join("\r\n");

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      raw: Buffer.from(rawMessage, "utf8").toString("base64url"),
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || "Failed to send Gmail message.");
  }
}
