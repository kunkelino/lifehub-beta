import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import type { EmailMessageDTO } from "./google";

export interface ImapSmtpConfig {
  provider: "apple" | "imap";
  email: string;
  password: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
}

export async function verifyImapCredentials(cfg: ImapSmtpConfig) {
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.email.trim(),
      pass: cfg.password.replace(/\s+/g, ""),
    },
    logger: false,
  });
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    lock.release();
  } finally {
    await client.logout().catch(() => {});
  }
}

export async function listImapMessages(cfg: ImapSmtpConfig): Promise<EmailMessageDTO[]> {
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.email.trim(),
      pass: cfg.password.replace(/\s+/g, ""),
    },
    logger: false,
  });

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const total = client.mailbox ? client.mailbox.exists : 0;
      if (!total) return [];
      const fromSeq = Math.max(1, total - 11);
      const out: EmailMessageDTO[] = [];
      for await (const msg of client.fetch(`${fromSeq}:*`, {
        uid: true,
        flags: true,
        envelope: true,
      })) {
        const env = msg.envelope;
        const fromFirst = env?.from?.[0];
        const fromLabel = fromFirst?.name
          ? `${fromFirst.name} <${fromFirst.address || ""}>`
          : fromFirst?.address || "";
        out.push({
          id: String(msg.uid),
          provider: cfg.provider,
          from: fromLabel,
          to: (env?.to || []).map((t) => t.address || "").filter(Boolean).join(", "),
          subject: env?.subject || "(No subject)",
          date: env?.date instanceof Date ? env.date.toISOString() : String(env?.date || ""),
          snippet: `Email from ${fromLabel}`,
          unread: !msg.flags?.has("\\Seen"),
        });
      }
      return out.reverse();
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
}

export async function getImapMessageBody(cfg: ImapSmtpConfig, uidStr: string): Promise<string> {
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.email.trim(),
      pass: cfg.password.replace(/\s+/g, ""),
    },
    logger: false,
  });

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const downloaded = await client.download(uidStr, undefined, { uid: true });
      const chunks: Buffer[] = [];
      if (downloaded?.content) {
        for await (const chunk of downloaded.content) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      const splitIdx = raw.search(/\r?\n\r?\n/);
      const body = splitIdx !== -1 ? raw.slice(splitIdx).trim() : raw;
      return body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 4000);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
}

export async function sendSmtpMessage(
  cfg: ImapSmtpConfig,
  input: { to: string; subject: string; body: string }
) {
  const transporter = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpPort === 465,
    auth: {
      user: cfg.email.trim(),
      pass: cfg.password.replace(/\s+/g, ""),
    },
  });
  await transporter.sendMail({
    from: cfg.email.trim(),
    to: input.to,
    subject: input.subject,
    text: input.body,
  });
}
