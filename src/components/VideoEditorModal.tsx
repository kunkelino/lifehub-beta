"use client";

import { useState } from "react";
import { VIDEO_CATEGORY_PRESETS } from "@/lib/youtube";
import type { VideoSlot } from "./types";

interface Props {
  slots: VideoSlot[];
  onClose: () => void;
  onSave: (slots: VideoSlot[]) => Promise<void>;
}

export default function VideoEditorModal({ slots, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<VideoSlot[]>(() =>
    [0, 1, 2, 3].map((i) => {
      const found = slots.find((s) => s.slotIndex === i) || slots[i];
      return found
        ? { ...found, slotIndex: i }
        : { slotIndex: i, category: `Category ${i + 1}`, label: `Stream ${i + 1}`, url: "" };
    })
  );
  const [activeSlot, setActiveSlot] = useState(0);
  const [saving, setSaving] = useState(false);

  function update(idx: number, patch: Partial<VideoSlot>) {
    setDraft((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-extrabold">Customize Your 4 Video Categories</h2>
        <p className="text-sm text-slate-500 mt-1">
          Pick which slot to edit or apply a quick preset, then paste any YouTube video, live
          stream, or @channel link.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {VIDEO_CATEGORY_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => update(activeSlot, p)}
              className="text-xs font-semibold px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            >
              Set Slot {activeSlot + 1}: {p.category} ({p.label})
            </button>
          ))}
        </div>

        <div className="mt-5 grid sm:grid-cols-2 gap-4">
          {draft.map((slot, idx) => (
            <div
              key={idx}
              onClick={() => setActiveSlot(idx)}
              className={`border rounded-2xl p-4 cursor-pointer transition space-y-2.5 ${
                activeSlot === idx
                  ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                Slot {idx + 1} {activeSlot === idx ? "(Editing)" : ""}
              </div>
              <input
                value={slot.category}
                onChange={(e) => update(idx, { category: e.target.value })}
                placeholder="Category (e.g. News, Finance)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
              <input
                value={slot.label}
                onChange={(e) => update(idx, { label: e.target.value })}
                placeholder="Short button label"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
              <input
                value={slot.url}
                onChange={(e) => update(idx, { url: e.target.value })}
                placeholder="https://youtube.com/watch?v=... or @channel"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save 4 Categories"}
          </button>
        </div>
      </div>
    </div>
  );
}
