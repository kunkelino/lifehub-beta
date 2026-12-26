import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import LifeHubClient from "@/components/LifeHubClient";

async function HubGate() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return <LifeHubClient initialUser={{ id: user.id, name: user.name, email: user.email }} />;
}

export default function HubPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading your LifeHub workspace...
        </div>
      }
    >
      <HubGate />
    </Suspense>
  );
}
