import { resolvePathTracking } from "@/lib/lp-short-links";

export function formatBrazilianPhone(value: string): string {
  // Clean non-digits
  const digits = value.replace(/\D/g, "").slice(0, 11);

  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function extractUrlUtms(lpSlug?: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const utms: Record<string, string> = {};

  const trackingKeys = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "src",
    "cmp",
    "mid",
    "sck",
    "fbclid",
    "gclid",
  ];

  trackingKeys.forEach((key) => {
    const val = params.get(key);
    if (val) utms[key] = val;
  });

  if (utms["cmp"] && !utms["utm_campaign"]) {
    utms["utm_campaign"] = utms["cmp"];
  }
  if (utms["mid"] && !utms["utm_medium"]) {
    utms["utm_medium"] = utms["mid"];
  }

  if (!utms["utm_source"] && !utms["src"]) {
    const pathTrack = resolvePathTracking(window.location.pathname, lpSlug);
    if (pathTrack.channelDef) {
      utms["utm_source"] = pathTrack.channelDef.utmSource;
      utms["utm_medium"] = pathTrack.channelDef.utmMedium;
      utms["src"] = pathTrack.channelDef.slug;
      utms["source_label"] = pathTrack.channelDef.label;
    }
  }

  try {
    const rawSaved = sessionStorage.getItem("comet_lp_tracking");
    if (rawSaved) {
      const saved = JSON.parse(rawSaved);
      for (const [k, v] of Object.entries(saved)) {
        if (typeof v === "string" && v && !utms[k] && k !== "capturedAt") {
          utms[k] = v;
        }
      }
    }
  } catch {}

  utms["referrer"] = document.referrer || "direct";
  utms["page_url"] = window.location.href;

  return utms;
}
