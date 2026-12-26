import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

let _pool: Pool | null = null;
function getPool() {
  if (!_pool) {
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost")
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return _pool;
}

function getAuthOptions(): BetterAuthOptions {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? "lifehub-dev-secret-change-in-production-min32"
      : undefined);

  return {
    database: getPool(),
    secret,
    baseURL: process.env.BETTER_AUTH_URL,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
      },
    },
    trustedOrigins: [
      "http://localhost:3000",
      "https://*.vercel.app",
      "https://omniaihub.net",
      "https://*.omniaihub.net",
    ],
    plugins: [nextCookies()],
  };
}

let _auth: ReturnType<typeof betterAuth> | null = null;
let _migrationPromise: Promise<void> | null = null;

export function getAuth() {
  if (!_auth) {
    _auth = betterAuth(getAuthOptions());
  }
  return _auth;
}

export async function ensureAuthMigrated() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured yet.");
  }
  if (!_migrationPromise) {
    _migrationPromise = (async () => {
      const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(getAuthOptions());
      if (toBeCreated.length > 0 || toBeAdded.length > 0) {
        await runMigrations();
      }
    })().catch((err) => {
      _migrationPromise = null;
      throw err;
    });
  }
  await _migrationPromise;
}
