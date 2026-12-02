export interface LPChannelDef {
  slug: string;
  aliases?: string[];
  label: string;
  utmSource: string;
  utmMedium: string;
}

export const LP_CHANNEL_DEFINITIONS: LPChannelDef[] = [
  {
    slug: "instagram-story",
    aliases: ["instagram-stories", "ig-story", "ig-stories"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "story",
  },
  {
    slug: "instagram-bio",
    aliases: ["ig-bio"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "bio",
  },
  {
    slug: "whatsapp-list",
    aliases: ["whatsapp-lista", "wa-lista", "wa-list"],
    label: "WhatsApp",
    utmSource: "whatsapp",
    utmMedium: "broadcast",
  },
  {
    slug: "google-organico",
    aliases: ["google-organic", "organico"],
    label: "Google Orgânico",
    utmSource: "google",
    utmMedium: "organic",
  },
  {
    slug: "google-ads",
    aliases: ["gads"],
    label: "Google Ads",
    utmSource: "google",
    utmMedium: "cpc",
  },
  {
    slug: "meta-ads",
    aliases: ["facebook-ads", "fb-ads", "ig-ads"],
    label: "Meta Ads",
    utmSource: "meta",
    utmMedium: "paid-social",
  },
  {
    slug: "x-twitter",
    aliases: ["twitter"],
    label: "X / Twitter",
    utmSource: "x",
    utmMedium: "social",
  },
  {
    slug: "instagram",
    aliases: ["instagran", "ig"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "social",
  },
  {
    slug: "facebook",
    aliases: ["fb"],
    label: "Facebook",
    utmSource: "facebook",
    utmMedium: "social",
  },
  {
    slug: "whatsapp",
    aliases: ["wa", "zap", "whats"],
    label: "WhatsApp",
    utmSource: "whatsapp",
    utmMedium: "chat",
  },
  {
    slug: "linkedin",
    aliases: ["li"],
    label: "LinkedIn",
    utmSource: "linkedin",
    utmMedium: "social",
  },
  {
    slug: "telegram",
    aliases: ["tg"],
    label: "Telegram",
    utmSource: "telegram",
    utmMedium: "chat",
  },
  {
    slug: "youtube",
    aliases: ["yt"],
    label: "YouTube",
    utmSource: "youtube",
    utmMedium: "video",
  },
  {
    slug: "tiktok",
    aliases: ["tt"],
    label: "TikTok",
    utmSource: "tiktok",
    utmMedium: "social",
  },
  {
    slug: "referral",
    aliases: ["indicacao", "ref"],
    label: "Referral",
    utmSource: "referral",
    utmMedium: "referral",
  },
  {
    slug: "ligacao",
    aliases: ["telefone", "call"],
    label: "Ligação",
    utmSource: "ligacao",
    utmMedium: "phone",
  },
  {
    slug: "evento",
    aliases: ["event"],
    label: "Evento",
    utmSource: "evento",
    utmMedium: "event",
  },
  {
    slug: "direto",
    aliases: ["direct"],
    label: "Direto",
    utmSource: "direct",
    utmMedium: "none",
  },
  {
    slug: "email",
    aliases: ["e-mail", "mail"],
    label: "Email",
    utmSource: "email",
    utmMedium: "email",
  },
  {
    slug: "outro",
    aliases: ["other"],
    label: "Outro",
    utmSource: "outro",
    utmMedium: "other",
  },
  {
    slug: "sms",
    aliases: [],
    label: "SMS",
    utmSource: "sms",
    utmMedium: "sms",
  },
];

export const RESERVED_ROOT_SLUGS = new Set([
  "app",
  "login",
  "lp",
  "survey",
  "agendar",
  "live",
  "obrigado",
  "preview",
  "playbook",
  "api",
  "assets",
  "templates",
  "p",
  "pesquisa",
  "index",
  "admin",
  "auth",
  "favicon",
]);

const STOP_WORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "pro",
  "pra",
  "com",
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "ao",
  "a-o",
  "copia",
]);

interface SuffixEntry {
  suffix: string;
  channel: LPChannelDef;
}

const SORTED_SUFFIX_ENTRIES: SuffixEntry[] = LP_CHANNEL_DEFINITIONS.flatMap((ch) => [
  { suffix: ch.slug, channel: ch },
  ...(ch.aliases || []).map((a) => ({ suffix: a, channel: ch })),
]).sort((a, b) => b.suffix.length - a.suffix.length);

const RESERVED_CHANNEL_SUFFIXES = new Set(SORTED_SUFFIX_ENTRIES.map((e) => e.suffix));

export function normalizeSlugBasic(input: string): string {
  return String(input || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function findChannelDef(sourceOrSlug?: string | null): LPChannelDef | null {
  if (!sourceOrSlug) return null;
  const raw = String(sourceOrSlug).trim();
  const norm = normalizeSlugBasic(raw);
  if (!norm) return null;

  for (const ch of LP_CHANNEL_DEFINITIONS) {
    if (ch.slug === norm || (ch.aliases || []).some((a) => a === norm)) {
      return ch;
    }
  }

  for (const ch of LP_CHANNEL_DEFINITIONS) {
    if (normalizeSlugBasic(ch.utmSource) === norm || normalizeSlugBasic(ch.label) === norm) {
      return ch;
    }
  }

  return null;
}

export function sourceToChannelSlug(sourceOrId?: string | null): string | null {
  const ch = findChannelDef(sourceOrId);
  return ch ? ch.slug : null;
}

export interface ParsedShortLpToken {
  rawToken: string;
  normalizedToken: string;
  baseTokenWithoutAction: string;
  strippedSlug: string | null;
  channelDef: LPChannelDef | null;
  isActionSuffix: boolean;
}

export function parseShortLpToken(rawToken: string): ParsedShortLpToken {
  let clean = String(rawToken || "").trim();
  try {
    clean = decodeURIComponent(clean);
  } catch {}
  const normalizedToken = normalizeSlugBasic(clean);

  let baseTokenWithoutAction = normalizedToken;
  let isActionSuffix = false;

  for (const actionSfx of ["-cadastro", "-pesquisa"]) {
    if (
      normalizedToken.endsWith(actionSfx) &&
      normalizedToken.length > actionSfx.length + 1
    ) {
      baseTokenWithoutAction = normalizedToken.slice(0, -actionSfx.length);
      isActionSuffix = true;
      break;
    }
  }

  let strippedSlug: string | null = null;
  let channelDef: LPChannelDef | null = null;

  for (const entry of SORTED_SUFFIX_ENTRIES) {
    const marker = `-${entry.suffix}`;
    if (
      baseTokenWithoutAction.endsWith(marker) &&
      baseTokenWithoutAction.length > marker.length + 1
    ) {
      strippedSlug = baseTokenWithoutAction.slice(0, -marker.length);
      channelDef = entry.channel;
      break;
    }
  }

  return {
    rawToken: clean,
    normalizedToken,
    baseTokenWithoutAction,
    strippedSlug,
    channelDef,
    isActionSuffix,
  };
}

export function extractLpSegmentFromPath(pathname: string): string {
  const cleanPath = String(pathname || "").split("?")[0].split("#")[0];
  if (!cleanPath || cleanPath === "/") return "";
  if (cleanPath.startsWith("/lp/")) {
    return cleanPath.slice(4).split("/").filter(Boolean)[0] || "";
  }
  return cleanPath.replace(/^\/+/, "").split("/")[0] || "";
}

export function resolvePathTracking(
  pathname: string,
  resolvedLpSlug?: string | null
): { channelDef: LPChannelDef | null; isActionSuffix: boolean } {
  const seg = extractLpSegmentFromPath(pathname);
  if (!seg) return { channelDef: null, isActionSuffix: false };
  const parsed = parseShortLpToken(seg);

  if (resolvedLpSlug) {
    const normLpSlug = normalizeSlugBasic(resolvedLpSlug);
    if (normLpSlug && parsed.baseTokenWithoutAction === normLpSlug) {
      return { channelDef: null, isActionSuffix: parsed.isActionSuffix };
    }
    if (normLpSlug && parsed.strippedSlug === normLpSlug && parsed.channelDef) {
      return { channelDef: parsed.channelDef, isActionSuffix: parsed.isActionSuffix };
    }
  }

  return { channelDef: parsed.channelDef, isActionSuffix: parsed.isActionSuffix };
}

export function generateShortLpSlug(
  titleOrName: string,
  options: { existingSlugs?: Array<string | undefined | null>; maxLen?: number } = {}
): string {
  const maxLen = options.maxLen ?? 26;
  const cleanedTitle = String(titleOrName || "")
    .replace(/\((?:c[óo]pia|copy|teste|test)\)/gi, " ")
    .replace(/^(?:landing\s+page\s+(?:para|de)?|p[áa]gina\s+(?:de\s+captura|de\s+vendas|de)?|nova\s+landing\s+page)\s+/i, "")
    .trim();

  let rawSlug = normalizeSlugBasic(cleanedTitle);
  if (!rawSlug) {
    rawSlug = `lp-${Math.random().toString(36).slice(2, 6)}`;
  }

  let tokens = rawSlug.split("-").filter(Boolean);
  while (tokens.length > 1 && tokens[tokens.length - 1] === "copia") {
    tokens.pop();
  }
  while (tokens.length > 1 && RESERVED_CHANNEL_SUFFIXES.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  let candidate = tokens.join("-");
  if (candidate.length > maxLen) {
    const compactTokens = tokens.filter((t, idx) => idx === 0 || !STOP_WORDS.has(t));
    const sourceTokens = compactTokens.length > 0 ? compactTokens : tokens;
    const kept: string[] = [];
    for (const tok of sourceTokens) {
      const next = kept.length === 0 ? tok : `${kept.join("-")}-${tok}`;
      if (next.length <= maxLen) {
        kept.push(tok);
      } else {
        break;
      }
    }
    candidate = kept.length > 0 ? kept.join("-") : sourceTokens[0].slice(0, maxLen).replace(/-+$/, "");
  }

  if (!candidate) candidate = "lp";
  if (RESERVED_ROOT_SLUGS.has(candidate)) {
    candidate = `${candidate}-lp`;
  }

  const taken = new Set(
    (options.existingSlugs || [])
      .map((s) => normalizeSlugBasic(String(s || "")))
      .filter(Boolean)
  );

  if (!taken.has(candidate)) {
    return candidate;
  }

  for (let i = 2; i < 100; i++) {
    const withNum = `${candidate}-${i}`;
    if (!taken.has(withNum)) return withNum;
  }

  return `${candidate}-${Math.random().toString(36).slice(2, 5)}`;
}

export function getLpPublicSlug(lp: any, fallbackId?: string): string {
  const rawSlug = String(lp?.slug || "").trim();
  if (rawSlug && !RESERVED_ROOT_SLUGS.has(normalizeSlugBasic(rawSlug))) {
    return rawSlug;
  }
  const titleCandidate = String(lp?.name || lp?.title || "").trim();
  if (titleCandidate) {
    return generateShortLpSlug(titleCandidate);
  }
  return String(lp?.id || fallbackId || "lp").trim();
}

export function buildShortLpUrl(options: {
  origin?: string;
  slugOrId: string;
  source?: string | null;
  linkType?: "traffic" | "action";
  campaign?: string;
  content?: string;
  term?: string;
  extraParams?: Record<string, string>;
}): string {
  const origin =
    options.origin ??
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");

  const cleanBaseSlug = String(options.slugOrId || "lp")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/^lp\//i, "");

  const channelDef = findChannelDef(options.source);
  const channelSlug = channelDef?.slug || null;

  let pathSlug = cleanBaseSlug || "lp";
  if (channelSlug) {
    pathSlug = `${pathSlug}-${channelSlug}`;
  }
  if (options.linkType === "action") {
    pathSlug = `${pathSlug}-cadastro`;
  }

  const url = new URL(`/${encodeURI(pathSlug)}`, origin);

  // If caller passed a custom ad-hoc source not in LP_CHANNEL_DEFINITIONS, preserve ?src=
  if (options.source && !channelSlug) {
    url.searchParams.set("src", normalizeSlugBasic(options.source) || options.source);
  }

  if (options.campaign && options.campaign.trim()) {
    url.searchParams.set("cmp", options.campaign.trim());
  }
  if (options.content && options.content.trim()) {
    url.searchParams.set("utm_content", options.content.trim());
  }
  if (options.term && options.term.trim()) {
    url.searchParams.set("utm_term", options.term.trim());
  }
  if (options.extraParams) {
    for (const [k, v] of Object.entries(options.extraParams)) {
      if (v) url.searchParams.set(k, v);
    }
  }

  return url.toString();
}
