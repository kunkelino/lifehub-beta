import type { CalendarEventDTO, EmailMessageDTO } from "./google";

export interface MicrosoftTokenPayload {
  refreshToken: string;
  email: string;
}

const MS_SCOPES = [
  "offline_access",
  "User.Read",
  "Calendars.ReadWrite",
  "Mail.ReadWrite",
  "Mail.Send",
];

export function buildMicrosoftAuthUrl(baseUrl: string, state: string): string {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  if (!clientId) throw new Error("MICROSOFT_CLIENT_ID is not configured.");
  const redirectUri = `${baseUrl}/api/calendar/callback/microsoft`;
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: MS_SCOPES.join(" "),
    prompt: "select_account",
    state,
  });
  return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
}

export async function exchangeMicrosoftCode(
  baseUrl: string,
  code: string
): Promise<MicrosoftTokenPayload> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Microsoft OAuth credentials are not configured on the server.");
  }
  const redirectUri = `${baseUrl}/api/calendar/callback/microsoft`;
  const res = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      scope: MS_SCOPES.join(" "),
    }),
  });
  const tokens = await res.json();
  if (!res.ok) {
    throw new Error(tokens.error_description || tokens.error || "Microsoft token exchange failed.");
  }

  const meRes = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const me = meRes.ok ? await meRes.json() : {};
  return {
    refreshToken: String(tokens.refresh_token || ""),
    email: String(me.mail || me.userPrincipalName || ""),
  };
}

export async function getMicrosoftAccessToken(refreshToken: string): Promise<string> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Microsoft OAuth credentials are not configured.");
  }
  const res = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: MS_SCOPES.join(" "),
    }),
  });
  const tokens = await res.json();
  if (!res.ok) {
    throw new Error(tokens.error_description || tokens.error || "Microsoft token refresh failed.");
  }
  return String(tokens.access_token);
}

function nextYmd(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export async function listMicrosoftEvents(
  refreshToken: string
): Promise<CalendarEventDTO[]> {
  const token = await getMicrosoftAccessToken(refreshToken);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 90 * 86400_000);
  const params = new URLSearchParams({
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString(),
    $top: "100",
    $orderby: "start/dateTime",
  });
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/calendarview?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Prefer: 'outlook.timezone="America/New_York"',
      },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Could not load Outlook Calendar events.");
  }

  return (data.value || []).map((ev: Record<string, unknown>) => {
    const st = (ev.start || {}) as { dateTime?: string };
    const en = (ev.end || {}) as { dateTime?: string };
    const isAllDay = Boolean(ev.isAllDay);
    const startDt = String(st.dateTime || "");
    const endDt = String(en.dateTime || "");
    return {
      id: String(ev.id),
      externalId: String(ev.id),
      source: "outlook" as const,
      title: String(ev.subject || "(No title)"),
      date: startDt.slice(0, 10),
      time: isAllDay ? "" : startDt.slice(11, 16),
      endTime: isAllDay ? "" : endDt.slice(11, 16),
      notes: String(ev.bodyPreview || ""),
    };
  });
}

export async function upsertMicrosoftEvent(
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
  const token = await getMicrosoftAccessToken(refreshToken);
  const timed = !!input.time;
  const payload = {
    subject: input.title || "LifeHub Event",
    body: {
      contentType: "text",
      content: input.notes || "",
    },
    isAllDay: !timed,
    start: {
      dateTime: timed ? `${input.date}T${input.time}:00` : `${input.date}T00:00:00`,
      timeZone: "America/New_York",
    },
    end: {
      dateTime: timed
        ? `${input.date}T${input.endTime || input.time}:00`
        : `${nextYmd(input.date)}T00:00:00`,
      timeZone: "America/New_York",
    },
  };

  const base = "https://graph.microsoft.com/v1.0/me/events";
  const url = input.externalId ? `${base}/${encodeURIComponent(input.externalId)}` : base;
  const res = await fetch(url, {
    method: input.externalId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to save Outlook Calendar event.");
  }
  return String(data.id);
}

export async function deleteMicrosoftEvent(refreshToken: string, externalId: string) {
  if (!externalId) return;
  const token = await getMicrosoftAccessToken(refreshToken);
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(externalId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok && res.status !== 404) {
    throw new Error("Failed to delete Outlook Calendar event.");
  }
}

export async function listMicrosoftMessages(
  refreshToken: string
): Promise<EmailMessageDTO[]> {
  const token = await getMicrosoftAccessToken(refreshToken);
  const res = await fetch(
    "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$top=15&$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,isRead,conversationId&$orderby=receivedDateTime%20desc",
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Could not load Outlook inbox.");
  }
  return (data.value || []).map((msg: Record<string, unknown>) => {
    const fromObj = msg.from as { emailAddress?: { name?: string; address?: string } } | undefined;
    const toList = (msg.toRecipients || []) as Array<{
      emailAddress?: { address?: string };
    }>;
    const fromLabel = fromObj?.emailAddress?.name
      ? `${fromObj.emailAddress.name} <${fromObj.emailAddress.address || ""}>`
      : fromObj?.emailAddress?.address || "";
    return {
      id: String(msg.id),
      threadId: String(msg.conversationId || ""),
      provider: "outlook" as const,
      from: fromLabel,
      to: toList.map((r) => r.emailAddress?.address || "").filter(Boolean).join(", "),
      subject: String(msg.subject || "(No subject)"),
      date: String(msg.receivedDateTime || ""),
      snippet: String(msg.bodyPreview || ""),
      unread: !Boolean(msg.isRead),
    };
  });
}

export async function getMicrosoftMessageBody(
  refreshToken: string,
  messageId: string
): Promise<string> {
  const token = await getMicrosoftAccessToken(refreshToken);
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}?$select=body,bodyPreview`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw new Error("Could not load Outlook message.");
  const data = await res.json();
  const content = String(data.body?.content || data.bodyPreview || "");
  return data.body?.contentType === "html"
    ? content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    : content;
}

export async function sendMicrosoftMessage(
  refreshToken: string,
  input: { to: string; subject: string; body: string }
) {
  const token = await getMicrosoftAccessToken(refreshToken);
  const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        subject: input.subject,
        body: { contentType: "Text", content: input.body },
        toRecipients: input.to
          .split(",")
          .map((addr) => addr.trim())
          .filter(Boolean)
          .map((address) => ({ emailAddress: { address } })),
      },
      saveToSentItems: true,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || "Failed to send Outlook email.");
  }
}
