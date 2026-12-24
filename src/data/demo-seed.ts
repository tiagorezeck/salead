import { PRESET_TEMPLATES } from "@/components/marketing/comet-lp/data/templates";
import { type Product } from "@/data/mock";

export const DEMO_PRODUCT_ID = "demo-product-1";
export const DEMO_LP_ID = "demo-lp-1";
export const DEMO_LP_SLUG = "exemplo-modelo-lp";

export interface DemoMetadata {
  isDemo?: boolean;
}

export function isDemoRecord(item: any): boolean {
  if (!item || typeof item !== "object") return false;
  if (item.isDemo === true) return true;
  const id = String(item.id || "").trim();
  const slug = String(item.slug || "").trim().toLowerCase();
  return id === DEMO_PRODUCT_ID || id === DEMO_LP_ID || slug === DEMO_LP_SLUG;
}

export function buildDemoProduct(): Product & DemoMetadata {
  return {
    id: DEMO_PRODUCT_ID,
    name: "[DEMO] Consultoria Comercial & Escala",
    category: "Serviço / Modelo Demo",
    price: 4900,
    cost: 1200,
    recurring: true,
    recurrenceMonths: 6,
    installments: 6,
    imageUrl:
      "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80",
    strategy: "Up Sell",
    relatedProductIds: [],
    isDemo: true,
  };
}

export function buildDemoLandingPage(): any {
  const base = JSON.parse(JSON.stringify(PRESET_TEMPLATES[0] || {}));
  const nowIso = "2026-01-01T00:00:00.000Z";
  return {
    ...base,
    id: DEMO_LP_ID,
    slug: DEMO_LP_SLUG,
    name: "[DEMO] Modelo de Landing Page — Diagnóstico",
    title: "Diagnóstico Comercial Gratuito (Modelo Demo)",
    niche: "Modelo de Exemplo",
    sector: "Consultoria / B2B",
    status: "published",
    isDemo: true,
    createdAt: nowIso,
    created_at: nowIso,
    updatedAt: base.updatedAt || nowIso,
    updated_at: base.updatedAt || nowIso,
    visits: Number(base.visits || 0),
    leads: Number(base.leads || 0),
    viewsCount: Number(base.viewsCount || 0),
    leadsCount: Number(base.leadsCount || 0),
    headerNav: {
      ...(base.headerNav || {}),
      logoText: "MODELO.DEMO",
    },
    hero: {
      ...(base.hero || {}),
      badgeText: "Exemplo interativo — edite ou exclua em Configurações > Dados",
      headline:
        "Escale suas Vendas com Processo, Funil Previsível e Diagnóstico Gratuito",
      subheadline:
        "Esta Landing Page é um modelo pronto para você testar edição visual, link público e captura de leads direto no CRM.",
      ctaText: "QUERO TESTAR O DIAGNÓSTICO",
    },
  };
}
