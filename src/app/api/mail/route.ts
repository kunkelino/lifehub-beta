import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getConnection } from "@/lib/connections";
import {
  getGmailMessageBody,
  listGmailMessages,
  sendGmailMessage,
  type EmailMessageDTO,
  type GoogleTokenPayload,
} from "@/lib/providers/google";
import {
  getMicrosoftMessageBody,
  listMicrosoftMessages,
  sendMicrosoftMessage,
  type MicrosoftTokenPayload,
} from "@/lib/providers/microsoft";
import {
  getAppleMailBody,
  listAppleMailMessages,
  sendAppleMailMessage,
  type AppleConnectionPayload,
} from "@/lib/providers/apple";
import {
  getImapMessageBody,
  listImapMessages,
  sendSmtpMessage,
  type ImapSmtpConfig,
} from "@/lib/providers/imap-shared";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const provider = url.searchParams.get("provider");
  const messageId = url.searchParams.get("id");

  const [googleConn, msConn, appleConn, imapConn] = await Promise.all([
    getConnection<GoogleTokenPayload>(user.id, "google"),
    getConnection<MicrosoftTokenPayload>(user.id, "microsoft"),
    getConnection<AppleConnectionPayload>(user.id, "apple"),
    getConnection<ImapSmtpConfig>(user.id, "imap"),
  ]);

  if (provider && messageId) {
    try {
      let bodyText = "";
      if (provider === "google" && googleConn) {
        bodyText = await getGmailMessageBody(googleConn.payload.refreshToken, messageId);
      } else if (provider === "outlook" && msConn) {
        bodyText = await getMicrosoftMessageBody(msConn.payload.refreshToken, messageId);
      } else if (provider === "apple" && appleConn) {
        bodyText = await getAppleMailBody(appleConn.payload, messageId);
      } else if (provider === "imap" && imapConn) {
        bodyText = await getImapMessageBody(imapConn.payload, messageId);
      } else {
        return NextResponse.json({ error: "Provider not connected." }, { status: 400 });
      }
      return NextResponse.json({ bodyText });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Could not read message." },
        { status: 500 }
      );
    }
  }

  const providerNotes: Record<string, string> = {};
  const googleHasGmail = Boolean(
    googleConn?.payload.scopes?.some((s) => s.includes("gmail"))
  );

  const [gRes, mRes, aRes, iRes] = await Promise.allSettled([
    googleConn && googleHasGmail
      ? listGmailMessages(googleConn.payload.refreshToken)
      : Promise.resolve([]),
    msConn ? listMicrosoftMessages(msConn.payload.refreshToken) : Promise.resolve([]),
    appleConn ? listAppleMailMessages(appleConn.payload) : Promise.resolve([]),
    imapConn ? listImapMessages(imapConn.payload) : Promise.resolve([]),
  ]);

  const messages: EmailMessageDTO[] = [];
  if (gRes.status === "fulfilled") messages.push(...gRes.value);
  else if (googleConn) providerNotes.google = gRes.reason instanceof Error ? gRes.reason.message : "Gmail unavailable";
  if (googleConn && !googleHasGmail) {
    providerNotes.google = "Connected for Google Calendar. Enable GOOGLE_INCLUDE_GMAIL=true after Google CASA verification to sync Gmail inbox.";
  }

  if (mRes.status === "fulfilled") messages.push(...mRes.value);
  else if (msConn) providerNotes.outlook = mRes.reason instanceof Error ? mRes.reason.message : "Outlook Mail unavailable";

  if (aRes.status === "fulfilled") messages.push(...aRes.value);
  else if (appleConn) providerNotes.apple = aRes.reason instanceof Error ? aRes.reason.message : "iCloud Mail unavailable";

  if (iRes.status === "fulfilled") messages.push(...iRes.value);
  else if (imapConn) providerNotes.imap = iRes.reason instanceof Error ? iRes.reason.message : "Custom IMAP Mail unavailable";

  messages.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

  return NextResponse.json({ messages, providerNotes });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const provider = String(body.provider || "");
    const to = String(body.to || "").trim();
    const subject = String(body.subject || "").trim();
    const text = String(body.body || "").trim();

    if (!to || !subject || !text) {
      return NextResponse.json({ error: "Recipient, subject, and message are required." }, { status: 400 });
    }

    if (provider === "outlook") {
      const conn = await getConnection<MicrosoftTokenPayload>(user.id, "microsoft");
      if (!conn) return NextResponse.json({ error: "Outlook is not connected." }, { status: 400 });
      await sendMicrosoftMessage(conn.payload.refreshToken, { to, subject, body: text });
    } else if (provider === "apple") {
      const conn = await getConnection<AppleConnectionPayload>(user.id, "apple");
      if (!conn) return NextResponse.json({ error: "Apple iCloud is not connected." }, { status: 400 });
      await sendAppleMailMessage(conn.payload, { to, subject, body: text });
    } else if (provider === "google") {
      const conn = await getConnection<GoogleTokenPayload>(user.id, "google");
      if (!conn) return NextResponse.json({ error: "Google is not connected." }, { status: 400 });
      await sendGmailMessage(conn.payload.refreshToken, { to, subject, body: text });
    } else if (provider === "imap") {
      const conn = await getConnection<ImapSmtpConfig>(user.id, "imap");
      if (!conn) return NextResponse.json({ error: "Custom IMAP email is not connected." }, { status: 400 });
      await sendSmtpMessage(conn.payload, { to, subject, body: text });
    } else {
      return NextResponse.json({ error: "Select a connected email account." }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send email." },
      { status: 500 }
    );
  }
}
