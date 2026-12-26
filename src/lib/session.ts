import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";

export async function getSessionUser() {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });
  return session?.user ?? null;
}
