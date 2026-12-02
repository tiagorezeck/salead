import { LandingPage } from "../types/landingPage";
import { PRESET_TEMPLATES } from "../data/templates";
import { uid } from "@/lib/lp-store";
import { createDefaultPhotoGridSection } from "../data/defaultPhotoGrid";
import { generateShortLpSlug } from "@/lib/lp-short-links";

function parseMultiColumnConfigJsonAdapter(rawLP: any): any {
  const col1 = rawLP["Config JSON"] ?? rawLP.configJson ?? rawLP.config;
  if (typeof col1 === "object" && col1 !== null) return col1;
  const col2 = rawLP["Config JSON (Cont.)"] ?? "";
  const col3 = rawLP["Config JSON (Cont. 2)"] ?? "";
  const combined =
    (typeof col1 === "string" ? col1 : "") +
    (typeof col2 === "string" ? col2 : "") +
    (typeof col3 === "string" ? col3 : "");
  if (combined.trim().startsWith("{")) {
    try {
      return JSON.parse(combined);
    } catch {}
  }
  return {};
}

function asPlainObject(val: any): Record<string, any> {
  if (!val) return {};
  if (typeof val === "object" && !Array.isArray(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch {}
    }
  }
  return {};
}

export function ensureCometLP(rawLP: any): LandingPage {
  if (!rawLP || typeof rawLP !== "object") return PRESET_TEMPLATES[0];

  try {
    // 1. Unpack nested config (including multi-column Config JSON from Sheets) if stringified or object
    const unpackedConfig: any = asPlainObject(parseMultiColumnConfigJsonAdapter(rawLP));

    // 1b. Unpack nested content if stringified or object
    const unpackedContent: any = asPlainObject(rawLP.content);

    // Find matching preset template base only if rawLP actually matches a preset
    const templateId = rawLP.templateId || unpackedConfig.templateId || rawLP.template;
    const matchedPreset = PRESET_TEMPLATES.find(
      (t) => t.id === rawLP.id || t.id === templateId || (rawLP.slug && t.slug === rawLP.slug)
    );
    const base = matchedPreset || PRESET_TEMPLATES[0];
    const isUserCustomLP = !matchedPreset;

    // Merge sources prioritizing rawLP properties, unpackedConfig and unpackedContent
    const source: any = {
      ...unpackedContent,
      ...unpackedConfig,
      ...rawLP,
    };

    const photoGridObj = asPlainObject(source.photoGrid);
    const unpackedPhotoGrid = asPlainObject(unpackedConfig.photoGrid);
    const photoGrid =
      Object.keys(photoGridObj).length > 0
        ? photoGridObj
        : Object.keys(unpackedPhotoGrid).length > 0
          ? unpackedPhotoGrid
          : createDefaultPhotoGridSection(6);

    const srcVis = asPlainObject(source.visibility);
    const visibility = {
      ...base.visibility,
      ...asPlainObject(unpackedContent.visibility),
      ...asPlainObject(unpackedConfig.visibility),
      ...srcVis,
      photoGrid: srcVis.photoGrid !== undefined ? srcVis.photoGrid : true,
    };

    const currentOrder: string[] =
      Array.isArray(source.sectionOrder) && source.sectionOrder.length > 0
        ? source.sectionOrder.filter((s: any) => typeof s === "string")
        : Array.isArray(unpackedConfig.sectionOrder) && unpackedConfig.sectionOrder.length > 0
          ? unpackedConfig.sectionOrder.filter((s: any) => typeof s === "string")
          : base.sectionOrder;
    const sectionOrder = currentOrder.includes("photoGrid")
      ? currentOrder
      : [...currentOrder.filter((s: string) => s !== "photoGrid"), "photoGrid"];

    const rawHeroObj = asPlainObject(rawLP.hero);
    const sourceHeroObj = asPlainObject(source.hero);
    const unpackedConfigHeroObj = asPlainObject(unpackedConfig.hero);
    const unpackedContentHeroObj = asPlainObject(unpackedContent.hero);

    // Ensure hero model is NEVER lost or overridden by stale nested config
    const heroModel =
      rawHeroObj.model ||
      rawLP.heroModel ||
      rawLP.hero_model ||
      rawLP.model ||
      source.heroModel ||
      sourceHeroObj.model ||
      source.hero_model ||
      source.model ||
      unpackedConfig.heroModel ||
      unpackedConfigHeroObj.model ||
      unpackedContent.heroModel ||
      unpackedContentHeroObj.model ||
      base.hero.model ||
      "split_image";

    const rawHero =
      Object.keys(sourceHeroObj).length > 0
        ? sourceHeroObj
        : Object.keys(unpackedConfigHeroObj).length > 0
          ? unpackedConfigHeroObj
          : unpackedContentHeroObj;

    const resolvedPageTitle = String(source.title || source.name || "Landing Page");
    const defaultBrandWord =
      resolvedPageTitle
        .replace(/[^a-zA-Z0-9À-ÿ\s]/g, " ")
        .trim()
        .split(/\s+/)[0]
        ?.toUpperCase() || "COMET";

    const resolvedMediaType: "image" | "video" =
      rawHero.mediaType ||
      source.mediaType ||
      (heroModel === "split_video" ? "video" : isUserCustomLP ? "image" : base.hero.mediaType);

    const neutralHeroImage =
      "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80";

    const heroBase = isUserCustomLP
      ? {
          ...base.hero,
          badgeText: source.niche ? `⚡ ${String(source.niche)}` : "⚡ Oferta Exclusiva",
          headline: resolvedPageTitle,
          subheadline: source.targetAudience
            ? `Solução desenhada para ${String(source.targetAudience)}.`
            : "Apresente sua proposta de valor com alta conversão e clareza.",
          ctaText: "QUERO SABER MAIS AGORA",
          ctaSubtext: "",
          mediaType: resolvedMediaType,
          videoUrl: "",
          videoThumbnail: neutralHeroImage,
          imageUrl: neutralHeroImage,
        }
      : base.hero;

    const mergedSlideshowImages =
      Array.isArray(rawHero.slideshowImages) && rawHero.slideshowImages.length > 0
        ? rawHero.slideshowImages
        : Array.isArray(source.slideshowImages) && source.slideshowImages.length > 0
          ? source.slideshowImages
          : Array.isArray(unpackedConfigHeroObj.slideshowImages) && unpackedConfigHeroObj.slideshowImages.length > 0
            ? unpackedConfigHeroObj.slideshowImages
            : base.hero.slideshowImages;

    const rawResolvedVideoUrl =
      rawHero.videoUrl !== undefined
        ? rawHero.videoUrl
        : source.videoUrl !== undefined
          ? source.videoUrl
          : heroBase.videoUrl;
    const resolvedVideoUrl = typeof rawResolvedVideoUrl === "string" ? rawResolvedVideoUrl : "";

    const hero = {
      ...heroBase,
      ...rawHero,
      model: heroModel,
      mediaType: resolvedMediaType,
      headline: rawHero.headline || source.headline || rawLP.headline || heroBase.headline,
      subheadline: rawHero.subheadline || source.subheadline || rawLP.subheadline || heroBase.subheadline,
      ctaText: rawHero.ctaText || source.ctaText || rawLP.ctaText || heroBase.ctaText,
      ctaSubtext:
        rawHero.ctaSubtext !== undefined
          ? rawHero.ctaSubtext
          : source.ctaSubtext !== undefined
            ? source.ctaSubtext
            : heroBase.ctaSubtext,
      imageUrl: rawHero.imageUrl || source.imageUrl || rawLP.imageUrl || heroBase.imageUrl,
      videoUrl: isUserCustomLP && resolvedVideoUrl.includes("dQw4w9WgXcQ") ? "" : resolvedVideoUrl,
      videoThumbnail:
        rawHero.videoThumbnail || source.videoThumbnail || rawLP.videoThumbnail || rawHero.imageUrl || heroBase.videoThumbnail,
      b2bMetrics: Array.isArray(rawHero.b2bMetrics)
        ? rawHero.b2bMetrics
        : Array.isArray(source.b2bMetrics)
          ? source.b2bMetrics
          : base.hero.b2bMetrics,
      socialProofAvatars: Array.isArray(rawHero.socialProofAvatars)
        ? rawHero.socialProofAvatars
        : Array.isArray(source.socialProofAvatars)
          ? source.socialProofAvatars
          : base.hero.socialProofAvatars,
      ...(mergedSlideshowImages ? { slideshowImages: mergedSlideshowImages } : {}),
    };

    const tUpdatedAt = new Date(source.updatedAt || 0).getTime() || 0;
    const tUpdatedSnake = new Date(source.updated_at || 0).getTime() || 0;
    const resolvedUpdatedAt =
      tUpdatedAt >= tUpdatedSnake
        ? source.updatedAt || source.updated_at || new Date().toISOString()
        : source.updated_at || source.updatedAt || new Date().toISOString();

    const candidateTheme =
      source.theme && typeof source.theme === "object" ? source.theme?.mode : source.theme;
    const resolvedTheme: LandingPage["theme"] =
      candidateTheme === "light" || candidateTheme === "dark" || candidateTheme === "midnight" || candidateTheme === "hybrid"
        ? candidateTheme
        : isUserCustomLP
          ? "dark"
          : base.theme || "light";

    const resolvedHeaderNavBase = isUserCustomLP
      ? { ...base.headerNav, logoText: defaultBrandWord }
      : base.headerNav;

    const resolvedSlug =
      source.slug ||
      generateShortLpSlug(String(source.name || source.title || ""));

    const resolvedSocialProof = isUserCustomLP
      ? {
          ...base.socialProof,
          marqueeTitle: `${defaultBrandWord} • RESULTADOS COMPROVADOS`,
        }
      : base.socialProof;

    const srcSocialProof = asPlainObject(source.socialProof);
    const cfgSocialProof = asPlainObject(unpackedConfig.socialProof);
    const srcQuiz = asPlainObject(source.quiz);
    const cfgQuiz = asPlainObject(unpackedConfig.quiz);
    const srcBento = asPlainObject(source.bentoGrid);
    const cfgBento = asPlainObject(unpackedConfig.bentoGrid);
    const srcTestimonials = asPlainObject(source.testimonials);
    const cfgTestimonials = asPlainObject(unpackedConfig.testimonials);
    const srcForm = asPlainObject(source.formSection);
    const cfgForm = asPlainObject(unpackedConfig.formSection);
    const srcHeaderNav = asPlainObject(source.headerNav);
    const cfgHeaderNav = asPlainObject(unpackedConfig.headerNav);
    const srcFooter = asPlainObject(source.footer);
    const cfgFooter = asPlainObject(unpackedConfig.footer);

    return {
      ...base,
      ...source,
      id: String(source.id || `lp_${uid()}`),
      title: resolvedPageTitle,
      name: String(source.name || resolvedPageTitle),
      slug: String(resolvedSlug),
      surveyId: source.surveyId || source.survey_id || unpackedConfig.surveyId || undefined,
      agendaEventId: source.agendaEventId || source.agenda_event_id || unpackedConfig.agendaEventId || undefined,
      agendaEventSlug: source.agendaEventSlug || source.agenda_event_slug || unpackedConfig.agendaEventSlug || undefined,
      externalUrl: source.externalUrl || source.external_url || unpackedConfig.externalUrl || undefined,
      accentColor: source.accentColor || (source.theme?.primary ? "orange" : isUserCustomLP ? "purple" : base.accentColor || "orange"),
      accentShade: source.accentShade || base.accentShade || "600",
      theme: resolvedTheme,
      viewsCount: Number(source.visits ?? source.viewsCount ?? source.views_count ?? 0) || 0,
      leadsCount: Number(source.leads ?? source.leads_count ?? source.leadsCount ?? 0) || 0,
      status: source.status === "draft" || source.status === "Pausada" ? "draft" : "published",
      createdAt: source.createdAt || source.created_at || new Date().toISOString(),
      updatedAt: resolvedUpdatedAt,
      updated_at: resolvedUpdatedAt,
      heroModel,
      hero_model: heroModel,
      hero,
      socialProof:
        Object.keys(srcSocialProof).length > 0
          ? { ...resolvedSocialProof, ...srcSocialProof }
          : Object.keys(cfgSocialProof).length > 0
            ? { ...resolvedSocialProof, ...cfgSocialProof }
            : resolvedSocialProof,
      quiz:
        Object.keys(srcQuiz).length > 0
          ? { ...base.quiz, ...srcQuiz }
          : Object.keys(cfgQuiz).length > 0
            ? { ...base.quiz, ...cfgQuiz }
            : base.quiz,
      bentoGrid:
        Object.keys(srcBento).length > 0
          ? { ...base.bentoGrid, ...srcBento }
          : Object.keys(cfgBento).length > 0
            ? { ...base.bentoGrid, ...cfgBento }
            : base.bentoGrid,
      testimonials:
        Object.keys(srcTestimonials).length > 0
          ? { ...base.testimonials, ...srcTestimonials }
          : Object.keys(cfgTestimonials).length > 0
            ? { ...base.testimonials, ...cfgTestimonials }
            : base.testimonials,
      formSection:
        Object.keys(srcForm).length > 0
          ? { ...base.formSection, ...srcForm }
          : Object.keys(cfgForm).length > 0
            ? { ...base.formSection, ...cfgForm }
            : base.formSection,
      faq: Array.isArray(source.faq) ? source.faq : Array.isArray(unpackedConfig.faq) ? unpackedConfig.faq : base.faq,
      headerNav:
        Object.keys(srcHeaderNav).length > 0
          ? { ...resolvedHeaderNavBase, ...srcHeaderNav }
          : Object.keys(cfgHeaderNav).length > 0
            ? { ...resolvedHeaderNavBase, ...cfgHeaderNav }
            : resolvedHeaderNavBase,
      footer:
        Object.keys(srcFooter).length > 0
          ? { ...base.footer, ...srcFooter }
          : Object.keys(cfgFooter).length > 0
            ? { ...base.footer, ...cfgFooter }
            : base.footer,
      photoGrid: photoGrid as any,
      visibility,
      sectionOrder: sectionOrder as any,
    };
  } catch (err) {
    console.error("ensureCometLP recovery fallback:", err);
    return {
      ...PRESET_TEMPLATES[0],
      id: String(rawLP?.id || `lp_${uid()}`),
      title: String(rawLP?.title || rawLP?.name || PRESET_TEMPLATES[0].title),
      name: String(rawLP?.name || rawLP?.title || PRESET_TEMPLATES[0].name),
      slug: String(rawLP?.slug || PRESET_TEMPLATES[0].slug),
    };
  }
}

export function createBlankCometLP(title: string, companyName?: string): LandingPage {
  const base = PRESET_TEMPLATES[0];
  const newId = `lp_${uid()}`;
  const nowIso = new Date().toISOString();
  return {
    ...base,
    id: newId,
    title: title || "Nova Landing Page COMET",
    slug: generateShortLpSlug(title || "nova-lp"),
    niche: "Negócios & Serviços",
    cityOrRegion: "Brasil",
    targetAudience: "Público Geral",
    accentColor: "orange",
    theme: "light",
    heroModel: "split_image",
    hero_model: "split_image",
    viewsCount: 0,
    leadsCount: 0,
    status: "published",
    createdAt: nowIso,
    updatedAt: nowIso,
    updated_at: nowIso,
    ...(base.headerNav
      ? {
          headerNav: {
            ...base.headerNav,
            logoText: companyName ? companyName.toUpperCase() : "COMET",
          },
        }
      : {}),
    hero: {
      ...base.hero,
      model: "split_image",
      mediaType: "image",
      videoUrl: "",
      badgeText: "⚡ Nova Página de Alta Conversão",
      headline: "Transforme Visitantes em Clientes com Alta Conversão",
      subheadline: "Apresente sua oferta com clareza, direção de arte profissional e gatilhos de persuasão.",
      ctaText: "COMEÇAR AGORA",
      ctaSubtext: "",
    },
  };
}
