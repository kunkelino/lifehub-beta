import { randomBytes, createCipheriv, createDecipheriv, createHash } from "node:crypto";

function getKeyBuffer(): Buffer {
  const secret =
    process.env.LIFEHUB_CREDENTIAL_ENCRYPTION_KEY ||
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV !== "production" ? "lifehub-dev-only-encryption-key-change-me" : "");

  if (!secret) {
    throw new Error("LIFEHUB_CREDENTIAL_ENCRYPTION_KEY is not configured.");
  }
  return createHash("sha256").update(secret).digest();
}

export interface EncryptedEnvelope {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

export function encryptSecret(payload: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKeyBuffer(), iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const envelope: EncryptedEnvelope = {
    v: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: encrypted.toString("base64url"),
  };
  return JSON.stringify(envelope);
}

export function decryptSecret<T = Record<string, unknown>>(raw: string): T {
  const parsed = JSON.parse(raw) as EncryptedEnvelope;
  if (!parsed || parsed.v !== 1) {
    throw new Error("Saved credentials are invalid or corrupted.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getKeyBuffer(),
    Buffer.from(parsed.iv, "base64url")
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(decrypted) as T;
}
