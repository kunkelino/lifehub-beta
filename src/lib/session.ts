import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";

export async function getSessionUser() {
  if (!process.env.DATABASE_URL) {
    return null;
  }
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });
  return session?.user ?? null;
}
