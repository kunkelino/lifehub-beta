export interface VideoSlotInput {
  slotIndex: number;
  category: string;
  label: string;
  url: string;
}

export const VIDEO_CATEGORY_PRESETS: Array<{
  category: string;
  label: string;
  url: string;
}> = [
  {
    category: "News",
    label: "LiveNOW FOX",
    url: "https://www.youtube.com/watch?v=C96oohpWBGw",
  },
  {
    category: "News",
    label: "CBS News 24/7",
    url: "https://www.youtube.com/watch?v=sOocoiODEHw",
  },
  {
    category: "News",
    label: "ABC News Live",
    url: "https://www.youtube.com/watch?v=iipR5yUp36o",
  },
  {
    category: "Weather",
    label: "FOX Weather",
    url: "https://www.youtube.com/watch?v=wt6SIE7BXS8",
  },
  {
    category: "Finance",
    label: "Bloomberg Live",
    url: "https://www.youtube.com/@markets",
  },
  {
    category: "Music",
    label: "Lofi Study Radio",
    url: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
  },
  {
    category: "Sports",
    label: "ESPN",
    url: "https://www.youtube.com/@espn",
  },
  {
    category: "Tech & AI",
    label: "NASA Live",
    url: "https://www.youtube.com/watch?v=xRPjKQtRXR8",
  },
];

export const DEFAULT_VIDEO_SLOTS: VideoSlotInput[] = [
  {
    slotIndex: 0,
    category: "News",
    label: "FOX",
    url: "https://www.youtube.com/watch?v=C96oohpWBGw",
  },
  {
    slotIndex: 1,
    category: "World",
    label: "CBS",
    url: "https://www.youtube.com/watch?v=sOocoiODEHw",
  },
  {
    slotIndex: 2,
    category: "Headlines",
    label: "ABC",
    url: "https://www.youtube.com/watch?v=iipR5yUp36o",
  },
  {
    slotIndex: 3,
    category: "Weather",
    label: "Weather",
    url: "https://www.youtube.com/watch?v=wt6SIE7BXS8",
  },
];

const YT_HANDLE_CHANNELS: Record<string, string> = {
  boston25news: "UCFJ2RDc1krJlu38MQUZIsWQ",
  wcvb: "UC72UssJ1DNQcakZXm-B2-zw",
  cbsboston: "UCi4fcBVyo4CAnmdgXeO-NvA",
  channel7boston: "UCGJ_ffsyZW2lAYBXmaFUfFA",
  abcnews: "UCBi2mrWuNuyYy4gbM6fU18Q",
  livenowfox: "UCDiPds0v60wueil5B8w3fPQ",
  markets: "UCIALMKvObZNtJ6AmdCLP7Lg",
  espn: "UCiWLfSweyRNmLpgEHekhoAg",
};

/**
 * Normalizes any YouTube watch URL, youtu.be link, embed URL, or @handle URL
 * into a muted autoplay iframe embed URL. Non-YouTube https URLs pass through.
 */
export function toEmbedUrl(rawUrl: string, autoplay = true): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname
      .replace(/^www\./, "")
      .replace("youtube-nocookie.com", "youtube.com");

    if (host !== "youtube.com" && host !== "youtu.be") {
      return parsed.protocol === "https:" || parsed.protocol === "http:"
        ? parsed.toString()
        : "";
    }

    let videoId = "";
    if (host === "youtu.be") {
      videoId = parsed.pathname.replace(/^\//, "").split("/")[0] || "";
    } else if (parsed.searchParams.get("v")) {
      videoId = parsed.searchParams.get("v") || "";
    } else {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "embed" || parts[0] === "live" || parts[0] === "shorts") && parts[1] && parts[1] !== "live_stream") {
        videoId = parts[1];
      }
    }

    const qs = `autoplay=${autoplay ? 1 : 0}&mute=1&playsinline=1&rel=0`;
    if (videoId) {
      return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${qs}`;
    }

    const handleMatch = parsed.pathname.match(/@([^/]+)/);
    const handleKey = (handleMatch?.[1] || "").toLowerCase();
    const channelId =
      parsed.searchParams.get("channel") || YT_HANDLE_CHANNELS[handleKey];
    if (channelId) {
      return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelId)}&${qs}`;
    }

    return parsed.toString();
  } catch {
    return "";
  }
}
