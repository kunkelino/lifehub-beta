import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <Link href="/" className="text-sm font-semibold text-indigo-600 hover:underline">
        ← Back to LifeHub
      </Link>
      <div className="bg-white border border-slate-200 rounded-2xl p-8 mt-4 space-y-4">
        <h1 className="text-3xl font-extrabold">LifeHub Terms of Service</h1>
        <p className="text-sm text-slate-500">Last updated: December 26, 2026</p>
        <p className="text-slate-700 leading-relaxed">
          By creating a LifeHub account, you agree to use the service lawfully and keep your
          account credentials secure. You retain full ownership of all tasks, notes, events, and
          connected calendar/email content you manage inside LifeHub.
        </p>
      </div>
    </div>
  );
}
