import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <Link href="/" className="text-sm font-semibold text-indigo-600 hover:underline">
        ← Back to LifeHub
      </Link>
      <div className="bg-white border border-slate-200 rounded-2xl p-8 mt-4 space-y-4">
        <h1 className="text-3xl font-extrabold">LifeHub Privacy Policy</h1>
        <p className="text-sm text-slate-500">Last updated: December 26, 2026</p>
        <p className="text-slate-700 leading-relaxed">
          LifeHub stores each user&apos;s tasks, shopping items, notes, custom video slots, and
          calendar events strictly under that user&apos;s authenticated account. No user can access
          another user&apos;s data.
        </p>
        <h2 className="text-xl font-bold pt-2">Connected Calendar &amp; Email Accounts</h2>
        <p className="text-slate-700 leading-relaxed">
          When you choose to connect Google, Microsoft Outlook, or Apple iCloud, your OAuth refresh
          tokens or app-specific passwords are encrypted at rest using AES-256-GCM and used only to
          display and sync your calendars and email inside your own LifeHub session. We never sell,
          rent, or share your calendar or email data with third parties.
        </p>
        <h2 className="text-xl font-bold pt-2">Disconnecting &amp; Data Removal</h2>
        <p className="text-slate-700 leading-relaxed">
          You can disconnect any Google, Microsoft, or Apple account at any time from your Calendar
          Setup panel, which immediately removes the encrypted credentials from our database.
        </p>
      </div>
    </div>
  );
}
