// src/modules/landing-pages/services/tracking.ts
import { buildShortLpUrl, resolvePathTracking } from "@/lib/lp-short-links";

export interface Channel {
  id: string;
  label: string;
  utm_source: string;
  utm_medium: string;
  color: string;
  group: "social" | "ads" | "chat" | "own" | "search" | "direct";
}

export const DEFAULT_CHANNELS: Channel[] = [
  { id: "instagram",       label: "Instagram",           utm_source: "instagram", utm_medium: "social",       color: "#E1306C", group: "social" },
  { id: "instagram-bio",   label: "Instagram · Bio",     utm_source: "instagram", utm_medium: "bio",          color: "#E1306C", group: "social" },
  { id: "instagram-story", label: "Instagram · Stories", utm_source: "instagram", utm_medium: "story",        color: "#E1306C", group: "social" },
  { id: "facebook",        label: "Facebook",            utm_source: "facebook",  utm_medium: "social",       color: "#1877F2", group: "social" },
  { id: "whatsapp",        label: "WhatsApp",            utm_source: "whatsapp",  utm_medium: "chat",         color: "#25D366", group: "chat"   },
  { id: "whatsapp-list",   label: "WhatsApp · Lista",    utm_source: "whatsapp",  utm_medium: "broadcast",    color: "#25D366", group: "chat"   },
  { id: "tiktok",          label: "TikTok",              utm_source: "tiktok",    utm_medium: "social",       color: "#000000", group: "social" },
  { id: "youtube",         label: "YouTube",             utm_source: "youtube",   utm_medium: "video",        color: "#FF0000", group: "social" },
  { id: "telegram",        label: "Telegram",            utm_source: "telegram",  utm_medium: "chat",         color: "#2AABEE", group: "chat"   },
  { id: "x-twitter",       label: "X / Twitter",         utm_source: "x",         utm_medium: "social",       color: "#111111", group: "social" },
  { id: "linkedin",        label: "LinkedIn",            utm_source: "linkedin",  utm_medium: "social",       color: "#0A66C2", group: "social" },
  { id: "google-ads",      label: "Google Ads",          utm_source: "google",    utm_medium: "cpc",          color: "#4285F4", group: "ads"    },
  { id: "meta-ads",        label: "Meta Ads",            utm_source: "meta",      utm_medium: "paid-social",  color: "#0668E1", group: "ads"    },
  { id: "email",           label: "E-mail",              utm_source: "email",     utm_medium: "email",        color: "#7C3AED", group: "own"    },
  { id: "sms",             label: "SMS",                 utm_source: "sms",       utm_medium: "sms",          color: "#0EA5E9", group: "own"    },
  { id: "direct",          label: "Direto / Orgânico",   utm_source: "direct",    utm_medium: "none",         color: "#9AA0AA", group: "direct" },
];

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "src",
  "ref",
  "campaign",
] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

export interface BuildTrackingUrlInput {
  origin?: string;
  slug: string;
  channel: Channel;
  campaign?: string;
  content?: string;
  term?: string;
  linkType?: "traffic" | "action";
  extra?: Record<string, string>;
}

export function buildTrackingUrl(input: BuildTrackingUrlInput): string {
  return buildShortLpUrl({
    origin: input.origin,
    slugOrId: input.slug,
    source: input.channel.id || input.channel.utm_source,
    linkType: input.linkType,
    campaign: input.campaign,
    content: input.content,
    term: input.term,
    extraParams: input.extra,
  });
}

export interface ParsedUtm {
  source: string;
  utm: Partial<Record<UtmKey, string>>;
  channel?: Channel;
}

export function parseUtm(
  search: string,
  channels: Channel[] = DEFAULT_CHANNELS,
  pathname?: string,
  lpSlug?: string
): ParsedUtm {
  const p = new URLSearchParams(search);
  const utm: Partial<Record<UtmKey, string>> = {};
  UTM_KEYS.forEach((k) => {
    const v = p.get(k);
    if (v) utm[k] = v;
  });
  const cmp = p.get("cmp");
  if (cmp && !utm.utm_campaign) {
    utm.utm_campaign = cmp;
  }

  const srcId = p.get("src");
  const querySource = srcId || p.get("utm_source") || p.get("ref");

  if (querySource) {
    const channel =
      channels.find((c) => c.id === querySource) ??
      channels.find((c) => c.utm_source === querySource);
    return { source: querySource, utm, channel };
  }

  const activePathname =
    pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
  const pathTrack = resolvePathTracking(activePathname, lpSlug);
  if (pathTrack.channelDef) {
    utm.src = pathTrack.channelDef.slug;
    utm.utm_source = pathTrack.channelDef.utmSource;
    utm.utm_medium = pathTrack.channelDef.utmMedium;

    const channel =
      channels.find((c) => c.id === pathTrack.channelDef!.slug) ??
      channels.find((c) => c.utm_source === pathTrack.channelDef!.utmSource);
    return {
      source: pathTrack.channelDef.slug,
      utm,
      channel,
    };
  }

  const channel = channels.find((c) => c.id === "direct");
  return { source: "direct", utm, channel };
}
