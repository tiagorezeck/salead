"use client";

import { buildShortLpUrl } from "./lp-short-links";

export interface SmartLink {
  id: string;
  landingPageId: string;
  source: string;
  campaign?: string;
  medium?: string;
  content?: string;
  term?: string;
  linkType?: "traffic" | "action";
  url: string;
  createdAt: string;
}

export const SMART_LINK_SOURCES = [
  "Instagram",
  "Facebook",
  "Google Ads",
  "Google Orgânico",
  "LinkedIn",
  "WhatsApp",
  "Email",
  "Referral",
  "Evento",
  "Ligação",
  "Direto",
  "Outro"
];

export function generateSmartUrl(
  baseUrl: string,
  params: Partial<Omit<SmartLink, 'id' | 'url' | 'createdAt' | 'landingPageId'>>
): string {
  const url = new URL(baseUrl);
  const currentOrigin = typeof window !== "undefined" ? window.location.origin : url.origin;
  const isInternalAppUrl =
    url.origin === currentOrigin || url.pathname.startsWith("/lp/");

  if (isInternalAppUrl) {
    const cleanPath = url.pathname.replace(/^\/+|\/+$/g, "");
    const slugOrId = cleanPath.startsWith("lp/") ? cleanPath.slice(3).split("/")[0] : cleanPath.split("/")[0];
    if (slugOrId) {
      const extraParams: Record<string, string> = {};
      url.searchParams.forEach((v, k) => {
        if (!["src", "cmp", "mid", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "acao"].includes(k)) {
          extraParams[k] = v;
        }
      });
      return buildShortLpUrl({
        origin: url.origin,
        slugOrId,
        source: params.source,
        linkType: params.linkType,
        campaign: params.campaign,
        content: params.content,
        term: params.term,
        extraParams,
      });
    }
  }

  if (params.source) {
    url.searchParams.set("src", params.source.toLowerCase().replace(/\s+/g, "_"));
    url.searchParams.set("utm_source", params.source);
  }

  if (params.campaign) {
    url.searchParams.set("cmp", params.campaign);
    url.searchParams.set("utm_campaign", params.campaign);
  }

  if (params.medium) {
    url.searchParams.set("mid", params.medium);
    url.searchParams.set("utm_medium", params.medium);
  }

  if (params.content) url.searchParams.set("utm_content", params.content);
  if (params.term) url.searchParams.set("utm_term", params.term);

  return url.toString();
}