"use client";

import { createFileRoute, useParams } from "@tanstack/react-router";
import { getDeletedLandingPageIds, getInitialAILandingPages } from "@/hooks/use-data";
import { useState, useEffect, useRef, lazy, Suspense, Component, type ReactNode } from "react";
import { 
  X, 
  MessageCircle, 
  Loader2, 
  Globe, 
  ExternalLink, 
  ClipboardList, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft,
  User,
  Phone,
  Mail,
  Building2,
  Sparkles,
  Send,
  ShieldCheck,
  Check,
  ArrowRight,
  MessageSquare,
  Calendar
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    throw lastError;
  });
}

const LandingPageRenderer = lazyWithRetry(() =>
  import("@/components/marketing/comet-lp/components/LandingPageRenderer").then((m) => ({
    default: m.LandingPageRenderer,
  }))
);
const DeepFindSurveyViewer = lazyWithRetry(() =>
  import("@/components/marketing/deepfind-survey-viewer").then((m) => ({
    default: m.DeepFindSurveyViewer,
  }))
);
import { ensureCometLP } from "@/components/marketing/comet-lp/utils/cometAdapter";
import { fetchPageFromServerPreview } from "@/components/marketing/comet-lp/utils/storage";
import { LPTrackingCapture, getStoredTracking } from "@/components/marketing/lp-tracking-capture";
import { PublicRenderer } from "@/modules/landing-pages/renderer/PublicRenderer";
import { getLPModule, parseUtm } from "@/modules/landing-pages";
import { PRESET_TEMPLATES } from "@/components/marketing/comet-lp/data/templates";
import { buildDemoLandingPage, DEMO_LP_ID, DEMO_LP_SLUG } from "@/data/demo-seed";
import { 
  submitLpLeadToDrive, 
  recordLpVisitToDrive,
} from "@/services/googleDriveDatabaseService";
import { cloudStore } from "@/services/cloudStorageService";
import { buildPublicAgendaPath } from "@/lib/agenda-engine";
import {
  DEFAULT_LEAD_ROUTING_CONFIG,
  resolveLeadRoutingAssignment,
} from "@/lib/lead-rules";
import { DEFAULT_PIPELINES } from "@/data/mock";
import { parseShortLpToken, resolvePathTracking } from "@/lib/lp-short-links";

const SURVEY_PRESETS: any[] = [
  {
    id: "survey-diagnostico-vendas",
    name: "Diagnóstico de Performance de Vendas",
    description: "Qualificação e mapeamento de maturidade comercial",
    accentColor: "#FF6B00",
  },
  {
    id: "survey-qualificacao-lead",
    name: "Qualificação Rápida de Lead",
    description: "Pesquisa de pré-atendimento para filtro de ICP",
    accentColor: "#8B5CF6",
  }
];

class LPContentErrorBoundary extends Component<
  { lpId: string; returnPath?: string; mode?: "render" | "survey"; children: ReactNode },
  { hasError: boolean; countdown: number }
> {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(props: { lpId: string; returnPath?: string; mode?: "render" | "survey"; children: ReactNode }) {
    super(props);
    this.state = { hasError: false, countdown: 5 };
  }

  static getDerivedStateFromError() {
    return { hasError: true, countdown: 5 };
  }

  componentDidCatch(error: any) {
    console.error("Erro capturado na renderização da LP:", error);
  }

  componentDidUpdate(_prevProps: any, prevState: { hasError: boolean; countdown: number }) {
    if (this.state.hasError && !prevState.hasError && this.props.mode === "survey") {
      if (this.timer) clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.setState((prev) => {
          if (prev.countdown <= 1) {
            if (this.timer) clearInterval(this.timer);
            if (typeof window !== "undefined") {
              window.location.replace(this.props.returnPath || `/${encodeURIComponent(this.props.lpId)}`);
            }
            return { ...prev, countdown: 0 };
          }
          return { ...prev, countdown: prev.countdown - 1 };
        });
      }, 1000);
    }
  }

  componentWillUnmount() {
    if (this.timer) clearInterval(this.timer);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.mode === "survey") {
        return (
          <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
            <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-zinc-100">Respostas registradas!</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Voltando para a Landing Page em <span className="font-bold text-white">{this.state.countdown}s</span>...
                </p>
              </div>
              <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-1000 ease-linear"
                  style={{ width: `${Math.max(0, Math.min(100, (this.state.countdown / 5) * 100))}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.location.replace(this.props.returnPath || `/${encodeURIComponent(this.props.lpId)}`);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Voltar para a LP agora
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-zinc-100">Carregando versão mais recente</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Ocorreu uma instabilidade momentânea ao montar a página. Clique abaixo para recarregar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, countdown: 5 });
                if (typeof window !== "undefined") {
                  window.location.reload();
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all cursor-pointer"
            >
              Recarregar Página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const Route = createFileRoute("/lp/$id")({
  component: PublicLPPage,
  errorComponent: ({ error }: any) => (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl relative overflow-hidden">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-800/80 border border-zinc-700/50 text-purple-400 flex items-center justify-center shadow-inner">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-zinc-100">Erro ao carregar página</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Ocorreu uma instabilidade momentânea ao carregar os dados desta Landing Page.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-lg cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rotate-90 sm:rotate-0" /> Tentar Novamente
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 text-xs font-bold transition-all cursor-pointer"
          >
            Voltar
          </button>
        </div>
      </div>
    </div>
  ),
});

function isUUID(str?: string): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
}

function normalizeSlug(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getLpTs(p: any): number {
  if (!p || typeof p !== "object") return 0;
  const t1 = p.updatedAt ? new Date(p.updatedAt).getTime() : 0;
  const t2 = p.updated_at ? new Date(p.updated_at).getTime() : 0;
  const t3 = p.createdAt ? new Date(p.createdAt).getTime() : 0;
  return Math.max(Number.isFinite(t1) ? t1 : 0, Number.isFinite(t2) ? t2 : 0, Number.isFinite(t3) ? t3 : 0);
}

function hasFullLpContent(p: any): boolean {
  if (!p || typeof p !== "object") return false;
  if (p.externalUrl || p.external_url || p.type === "URL Externa" || p.template === "External") return true;
  if (
    p.hero &&
    typeof p.hero === "object" &&
    Boolean(
      p.hero.headline ||
        p.hero.subheadline ||
        p.hero.ctaText ||
        p.hero.badgeText ||
        p.hero.imageUrl ||
        p.hero.videoUrl
    )
  ) {
    return true;
  }
  if (Array.isArray(p.bentoGrid?.items) && p.bentoGrid.items.length > 0) return true;
  if (Array.isArray(p.sections) && p.sections.length > 0) return true;
  if (p.headline || p.description) return true;
  if (typeof p["Config JSON"] === "string" && p["Config JSON"].trim().startsWith("{")) return true;
  return false;
}

function PublicLPPage() {
  const { id } = useParams({ from: "/lp/$id" });
  return <PublicLPPageView idOrSlug={id} />;
}

function getOrderedCandidatesForId(idOrSlug: string): string[] {
  const raw = String(idOrSlug || "").trim();
  if (!raw) return [];
  const parsed = parseShortLpToken(raw);
  return Array.from(
    new Set(
      [
        raw,
        parsed.isActionSuffix ? parsed.baseTokenWithoutAction : "",
        parsed.strippedSlug || "",
      ].filter(Boolean)
    )
  );
}

function findBestCandidateMatch(list: any[], candidates: string[], deletedSet: Set<string>): any | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  for (const cand of candidates) {
    const normCand = normalizeSlug(cand);
    const hits = list.filter((p) => {
      if (!p || deletedSet.has(p.id) || deletedSet.has(p.slug)) return false;
      if (p.id === cand || p.slug === cand || p.previewToken === cand || p.originalId === cand) return true;
      if (normCand && normalizeSlug(p.slug || "") === normCand) return true;
      if (p.name && normCand && normalizeSlug(p.name) === normCand) return true;
      if (p.title && normCand && normalizeSlug(p.title) === normCand) return true;
      return false;
    });
    if (hits.length > 0) {
      hits.sort((a, b) => {
        const aFull = hasFullLpContent(a) ? 1 : 0;
        const bFull = hasFullLpContent(b) ? 1 : 0;
        if (bFull !== aFull) return bFull - aFull;
        return getLpTs(b) - getLpTs(a);
      });
      return hits[0];
    }
  }
  return null;
}

export function PublicLPPageView({ idOrSlug }: { idOrSlug: string }) {
  const id = idOrSlug;
  const parsedToken = parseShortLpToken(id);
  const [cloudSnapshot, setCloudSnapshot] = useState(() => cloudStore.getState());
  useEffect(() => {
    return cloudStore.subscribe(() => {
      setCloudSnapshot(cloudStore.getState());
    });
  }, []);
  const products = cloudSnapshot.products || [];
  const pipelines = cloudSnapshot.pipelines || [];
  const surveys = cloudSnapshot.surveys || [];
  const leads = cloudSnapshot.leads || [];

  const [lp, setLp] = useState<any>(null);
  const [assignedSurvey, setAssignedSurvey] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showSurveyModal, setShowSurveyModal] = useState(false);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, any>>({});
  const [surveySubmitted, setSurveySubmitted] = useState(false);
  const visitTracked = useRef(false);

  useEffect(() => {
    let isMounted = true;

    async function loadContent() {
      if (!id) {
        if (isMounted) setLoading(false);
        return;
      }

      const orderedCandidates = getOrderedCandidatesForId(id);

      const recordVisitForLP = async (targetLp: any) => {
        if (visitTracked.current || !targetLp) return;
        visitTracked.current = true;

        const targetId = targetLp.id || targetLp.slug || id;
        const currentVisits = Number(targetLp.visits || targetLp.viewsCount || targetLp.views_count) || 0;
        const newVisits = currentVisits + 1;

        // 1. Atualiza estado local da página no React
        if (isMounted) {
          setLp((prev: any) => {
            const base = prev || targetLp;
            const leadsCount = Number(base.leads || base.leads_count) || 0;
            const updatedVisits = Math.max(newVisits, leadsCount);
            return {
              ...base,
              visits: updatedVisits,
              viewsCount: updatedVisits,
              views_count: updatedVisits,
              conv: updatedVisits > 0 ? Math.min(100, Math.round((leadsCount / updatedVisits) * 100)) : 0
            };
          });
        }

        // 2. Atualiza estado em RAM e sincroniza com Google Sheets/Drive via cloudStore (0% localStorage)
        if (typeof window !== "undefined") {
          try {
            cloudStore.mutate((draft) => {
              const list = Array.isArray(draft.landingPages) ? draft.landingPages : [];
              draft.landingPages = list.map((p: any) => {
                if (p && (p.id === targetLp.id || p.id === id || p.slug === targetLp.slug || p.slug === id)) {
                  const lpLeads = Number(p.leads || p.leads_count) || 0;
                  const updatedVisits = Math.max(newVisits, lpLeads);
                  return {
                    ...p,
                    visits: updatedVisits,
                    viewsCount: updatedVisits,
                    views_count: updatedVisits,
                    conv: updatedVisits > 0 ? Math.min(100, Math.round((lpLeads / updatedVisits) * 100)) : 0,
                    updated_at: new Date().toISOString()
                  };
                }
                return p;
              });

              if (draft.activePreviewPage && (draft.activePreviewPage.id === targetLp.id || draft.activePreviewPage.id === id || draft.activePreviewPage.slug === targetLp.slug || draft.activePreviewPage.slug === id)) {
                const lpLeads = Number(draft.activePreviewPage.leads || draft.activePreviewPage.leads_count) || 0;
                const updatedVisits = Math.max(newVisits, lpLeads);
                draft.activePreviewPage = {
                  ...draft.activePreviewPage,
                  visits: updatedVisits,
                  viewsCount: updatedVisits,
                  views_count: updatedVisits,
                  conv: updatedVisits > 0 ? Math.min(100, Math.round((lpLeads / updatedVisits) * 100)) : 0,
                };
              }
            }, { skipPush: true });

            window.dispatchEvent(new CustomEvent("lp_visit_incremented", { detail: { id: targetId, visits: newVisits } }));
          } catch (csErr) {
            console.warn("Aviso ao atualizar visitas no cloudStore:", csErr);
          }
        }

        // 3. Notifica o Servidor Express e Vercel Serverless (API do Backend)
        try {
          fetch(`/api/landing-pages/${encodeURIComponent(targetId)}/visit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lpId: targetLp.id, id: targetLp.slug || id, slug: targetLp.slug, title: targetLp.title || targetLp.name })
          }).catch(() => {});
        } catch {}

        // 3b. Sincroniza visita diretamente com o Google Drive e Google Sheets (em tempo real)
        try {
          recordLpVisitToDrive({
            lpId: targetLp.id,
            id: String(targetLp.slug || id),
            slug: targetLp.slug,
            pageTitle: targetLp.title || targetLp.name
          }).catch(() => {});
        } catch {}

        // 4. Registra evento de Analytics
        try {
          if (typeof window !== "undefined") {
            const { source, utm } = parseUtm(
              window.location.search,
              undefined,
              window.location.pathname,
              targetLp?.slug
            );
            getLPModule().analytics.track({
              lpId: targetLp.id || id,
              slug: targetLp.slug || targetLp.id || id,
              type: "visit",
              source,
              utm,
              referrer: document.referrer || undefined,
            });
          }
        } catch {}
      };

      // =====================================================================
      // PASSO 0: FAST-PATH INSTANTÂNEO (SESSIONSTORAGE SWR & PRESETS)
      // Custo 0ms - Renderiza imediato e revalida silenciosamente em background
      // =====================================================================
      if (typeof window !== "undefined") {
        try {
          let cachedLp: any = null;
          for (const cand of orderedCandidates) {
            const cNorm = normalizeSlug(cand);
            const cachedStr = sessionStorage.getItem(`lp_cache_${cand}`) || (cNorm ? sessionStorage.getItem(`lp_cache_${cNorm}`) : null);
            if (cachedStr) {
              const parsedCache = JSON.parse(cachedStr);
              if (parsedCache && hasFullLpContent(parsedCache)) {
                cachedLp = parsedCache;
                break;
              }
            }
          }
          if (cachedLp && hasFullLpContent(cachedLp)) {
            if (isMounted) {
              setLp(cachedLp);
              setLoading(false);
              setTimeout(() => {
                recordVisitForLP(cachedLp).catch(() => {});
                cloudStore
                  .fetchPublicLP(id, { preferSheets: false, bypassCache: false })
                  .then((freshLp) => {
                    if (!freshLp || !isMounted || !hasFullLpContent(freshLp)) return;
                    if (getLpTs(freshLp) > getLpTs(cachedLp)) {
                      setLp(freshLp);
                      try { sessionStorage.setItem(`lp_cache_${freshLp.slug || id}`, JSON.stringify(freshLp)); } catch {}
                    }
                  })
                  .catch(() => {});
              }, 25);
            }
            return;
          }
        } catch {}

        // Verificação instantânea em Presets e Templates AI (respeita ordem: exato antes de sufixo removido)
        const numIdx = parseInt(id, 10);
        if (!isNaN(numIdx) && String(numIdx) === id.trim() && numIdx > 0 && numIdx <= PRESET_TEMPLATES.length) {
          const presetByIndex = PRESET_TEMPLATES[numIdx - 1];
          if (presetByIndex && isMounted) {
            setLp(presetByIndex);
            setLoading(false);
            try { sessionStorage.setItem(`lp_cache_${presetByIndex.slug || id}`, JSON.stringify(presetByIndex)); } catch {}
            setTimeout(() => recordVisitForLP(presetByIndex).catch(() => {}), 10);
            return;
          }
        }

        for (const cand of orderedCandidates) {
          const cNorm = normalizeSlug(cand);
          const presetMatch = PRESET_TEMPLATES.find((p) => p.id === cand || p.slug === cand || normalizeSlug(p.id) === cNorm);
          if (presetMatch && isMounted) {
            setLp(presetMatch);
            setLoading(false);
            try { sessionStorage.setItem(`lp_cache_${presetMatch.slug || cand}`, JSON.stringify(presetMatch)); } catch {}
            setTimeout(() => recordVisitForLP(presetMatch).catch(() => {}), 10);
            return;
          }

          if ((cand === DEMO_LP_ID || cNorm === DEMO_LP_SLUG) && !cloudStore.getState().demosDeleted) {
            const demoLp = buildDemoLandingPage();
            if (isMounted) {
              setLp(demoLp);
              setLoading(false);
              setTimeout(() => recordVisitForLP(demoLp).catch(() => {}), 10);
              return;
            }
          }

          const aiTemplates = getInitialAILandingPages();
          const aiMatch = aiTemplates.find((p) => p.id === cand || p.slug === cand || normalizeSlug(p.id) === cNorm);
          if (aiMatch && isMounted) {
            setLp(aiMatch);
            setLoading(false);
            try { sessionStorage.setItem(`lp_cache_${aiMatch.slug || cand}`, JSON.stringify(aiMatch)); } catch {}
            setTimeout(() => recordVisitForLP(aiMatch).catch(() => {}), 10);
            return;
          }
        }
      }

      const deletedIds = new Set(getDeletedLandingPageIds());
      if (orderedCandidates.every((c) => deletedIds.has(c))) {
        if (isMounted) {
          setLp(null);
          setLoading(false);
        }
        return;
      }

      try {
        // =====================================================================
        // PASSO 1: BUSCA SÍNCRONA EM MEMÓRIA RAM (cloudStore)
        // =====================================================================
        const db = cloudStore.getState();
        const foundInRam: any =
          findBestCandidateMatch(
            [...(db.activePreviewPage ? [db.activePreviewPage] : []), ...(Array.isArray(db.landingPages) ? db.landingPages : [])],
            orderedCandidates,
            deletedIds
          ) || null;

        const ramIsComplete = Boolean(foundInRam && hasFullLpContent(foundInRam));
        if (foundInRam && ramIsComplete && isMounted) {
          setLp(foundInRam);
          setLoading(false);
          try { sessionStorage.setItem(`lp_cache_${foundInRam.slug || id}`, JSON.stringify(foundInRam)); } catch {}
          recordVisitForLP(foundInRam).catch(() => {});
          if (cloudStore.getStatus().pendingWrite) {
            return;
          }
        }

        // =====================================================================
        // PASSO 2: BUSCA PARALELA RÁPIDA (SERVIDOR + APPS SCRIPT CACHE/SHEETS)
        // =====================================================================
        let bestPage: any = foundInRam || null;
        let bestTime = ramIsComplete ? getLpTs(foundInRam) : 0;
        let visitRecorded = ramIsComplete;

        const applyRemoteIfNewer = (candidate: any) => {
          if (!candidate || deletedIds.has(candidate.id) || !isMounted) return;
          const candFull = hasFullLpContent(candidate);
          const bestFull = hasFullLpContent(bestPage);
          if (bestPage && bestFull && !candFull) return;

          const candTime = getLpTs(candidate);
          const candModel = candidate.hero?.model || candidate.heroModel || candidate.hero_model || "split_image";
          const bestModel = bestPage?.hero?.model || bestPage?.heroModel || bestPage?.hero_model || "split_image";
          const isTieBreakUpgrade =
            candTime === bestTime && candModel !== "split_image" && bestModel === "split_image";
          const isCompletenessUpgrade = Boolean(candFull && !bestFull);

          if (!bestPage || isCompletenessUpgrade || (!cloudStore.getStatus().pendingWrite && (candTime > bestTime || isTieBreakUpgrade))) {
            bestPage = candidate;
            bestTime = candTime;
            setLp(candidate);
            setLoading(false);
            if (candFull) {
              try { sessionStorage.setItem(`lp_cache_${candidate.slug || id}`, JSON.stringify(candidate)); } catch {}
            }
            if (!visitRecorded) {
              visitRecorded = true;
              recordVisitForLP(candidate).catch(() => {});
            }
          }
        };

        try {
          await new Promise<void>((resolveFast) => {
            let settled = false;
            const finish = () => {
              if (!settled) {
                settled = true;
                resolveFast();
              }
            };
            const deadline = setTimeout(finish, 3500);

            cloudStore
              .fetchPublicLP(id, { preferSheets: false, bypassCache: false })
              .then((cloudPage) => {
                if (cloudPage) applyRemoteIfNewer(cloudPage);
              })
              .catch(() => {})
              .finally(() => {
                clearTimeout(deadline);
                finish();
              });
          });
        } catch (srvErr) {
          console.error("Step 2 (Cloud/Sheets Fetch) error:", srvErr);
        }

        if (bestPage && hasFullLpContent(bestPage)) return;

        if (!bestPage) {
          const latestRam = cloudStore.getState();
          const lateMatch = findBestCandidateMatch(
            [...(latestRam.activePreviewPage ? [latestRam.activePreviewPage] : []), ...(Array.isArray(latestRam.landingPages) ? latestRam.landingPages : [])],
            orderedCandidates,
            deletedIds
          );
          if (lateMatch) bestPage = lateMatch;
        }

        if (bestPage && isMounted) {
          setLp(bestPage);
          setLoading(false);
          if (!visitRecorded) recordVisitForLP(bestPage).catch(() => {});
          return;
        }

        // =====================================================================
        // PASSO 4: RESOLUÇÃO EM TEMPLATES PRÉ-CONFIGURADOS
        // =====================================================================
        for (const cand of orderedCandidates) {
          const cNorm = normalizeSlug(cand);
          const presetMatch = PRESET_TEMPLATES.find((p) => p.id === cand || p.slug === cand || normalizeSlug(p.id) === cNorm);
          if (presetMatch && isMounted) {
            setLp(presetMatch);
            setLoading(false);
            recordVisitForLP(presetMatch).catch(() => {});
            return;
          }
          const aiTemplates = getInitialAILandingPages();
          const aiMatch = aiTemplates.find((p) => p.id === cand || p.slug === cand || normalizeSlug(p.id) === cNorm);
          if (aiMatch && isMounted) {
            setLp(aiMatch);
            setLoading(false);
            recordVisitForLP(aiMatch).catch(() => {});
            return;
          }
        }

        // Se não encontrou de forma alguma
        if (isMounted) {
          setLp(null);
          setLoading(false);
        }
      } catch (err) {
        console.error("Erro ao carregar LP pública:", err);
        if (isMounted) setLoading(false);
      }
    }

    loadContent();

    const pollLatestUpdates = async () => {
      if (!isMounted || !id || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
      if (cloudStore.getStatus().pendingWrite) return;
      try {
        const [srvRes, cldRes] = await Promise.allSettled([
          fetchPageFromServerPreview(id, { bypassCache: false }),
          cloudStore.fetchPublicLP(id, { bypassCache: false }),
        ]);
        const candidates = [
          srvRes.status === "fulfilled" ? srvRes.value : null,
          cldRes.status === "fulfilled" ? cldRes.value : null,
        ].filter(Boolean);
        if (!isMounted || candidates.length === 0) return;
        setLp((prev: any) => {
          let next = prev;
          for (const cand of candidates) {
            const candFull = hasFullLpContent(cand);
            const nextFull = hasFullLpContent(next);
            if (next && nextFull && !candFull) continue;
            const prevTime = getLpTs(next);
            const candTime = getLpTs(cand);
            const prevModel = next?.hero?.model || next?.heroModel || next?.hero_model || "split_image";
            const candModel = cand?.hero?.model || cand?.heroModel || cand?.hero_model || "split_image";
            const isUpgrade =
              !next ||
              Boolean(candFull && !nextFull) ||
              candTime > prevTime ||
              (candTime === prevTime && candModel !== "split_image" && prevModel === "split_image");
            if (isUpgrade) next = cand;
          }
          return next;
        });
      } catch {}
    };

    const pollTimer = typeof window !== "undefined" ? window.setInterval(pollLatestUpdates, 30000) : null;
    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        pollLatestUpdates();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityOrFocus);
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    }

    const unsubscribe = cloudStore.subscribe(() => {
      if (!isMounted || !id) return;
      const deletedSet = new Set(getDeletedLandingPageIds());
      const ordered = getOrderedCandidatesForId(id);
      if (ordered.every((c) => deletedSet.has(c))) return;
      const db = cloudStore.getState();
      const liveMatch = findBestCandidateMatch(
        [...(db.activePreviewPage ? [db.activePreviewPage] : []), ...(Array.isArray(db.landingPages) ? db.landingPages : [])],
        ordered,
        deletedSet
      );
      if (liveMatch) {
        setLp((prev: any) => {
          if (!prev) return liveMatch;
          const candFull = hasFullLpContent(liveMatch);
          const prevFull = hasFullLpContent(prev);
          if (prevFull && !candFull) return prev;
          const prevTime = getLpTs(prev);
          const nextTime = getLpTs(liveMatch);
          const prevModel = prev.hero?.model || prev.heroModel || prev.hero_model || "split_image";
          const nextModel = liveMatch.hero?.model || liveMatch.heroModel || liveMatch.hero_model || "split_image";
          const isUpgrade =
            Boolean(candFull && !prevFull) ||
            nextTime > prevTime ||
            (nextTime === prevTime && nextModel !== "split_image" && prevModel === "split_image");
          return isUpgrade ? liveMatch : prev;
        });
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityOrFocus);
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      }
    };
  }, [id]);

  // Carrega a pesquisa vinculada se houver surveyId ou constrói a partir do quiz da LP
  useEffect(() => {
    const surveyId = lp?.surveyId || (lp as any)?.config?.surveyId || (lp as any)?.minSurveyId || (lp as any)?.survey_id;
    
    if (surveyId) {
      // 0. Pesquisa já veio embutida no payload da LP (0ms, zero chamada extra!)
      if ((lp as any)?._embeddedSurvey && typeof (lp as any)._embeddedSurvey === "object") {
        setAssignedSurvey((lp as any)._embeddedSurvey);
        return;
      }

      // 1. Procura no array local primeiro
      const foundInLocal = surveys.find((s) => s.id === surveyId || s.slug === surveyId);
      if (foundInLocal) {
        setAssignedSurvey(foundInLocal);
        return;
      }

      // 2. Procura nos presets pré-configurados
      const foundPreset = SURVEY_PRESETS.find((p) => p.id === surveyId);
      if (foundPreset) {
        setAssignedSurvey({
          ...foundPreset,
          status: "active",
          settings: {
            headline: foundPreset.name,
            description: foundPreset.description,
            buttonText: "Iniciar Diagnóstico",
            thankYouMessage: "Obrigado por responder nosso diagnóstico!",
            accentColor: foundPreset.accentColor || "#FF6B00",
          },
        });
        return;
      }

      // 3. Busca direta na nuvem Google Apps Script / API Express (/api/surveys/:id) com fallback para o quiz próprio da LP
      cloudStore
        .fetchPublicSurvey(surveyId)
        .then((cloudSurvey) => {
          if (cloudSurvey) {
            setAssignedSurvey(cloudSurvey);
          } else if (Array.isArray(lp?.quiz?.questions) && lp.quiz.questions.length > 0) {
            setAssignedSurvey({
              id: surveyId,
              name: lp.name || lp.title || "Diagnóstico Personalizado",
              description: lp.hero?.subheadline || "",
              questions: lp.quiz.questions,
              settings: {
                headline: lp.quiz.title || lp.name || "Diagnóstico",
                description: lp.quiz.subtitle || lp.hero?.subheadline || "",
                buttonText: lp.hero?.ctaText || "Iniciar",
                thankYouMessage: lp.quiz.resultDescription || "Obrigado!",
              },
            });
          }
        })
        .catch(() => {
          if (Array.isArray(lp?.quiz?.questions) && lp.quiz.questions.length > 0) {
            setAssignedSurvey({
              id: surveyId,
              name: lp.name || lp.title || "Diagnóstico Personalizado",
              description: lp.hero?.subheadline || "",
              questions: lp.quiz.questions,
              settings: {
                headline: lp.quiz.title || lp.name || "Diagnóstico",
                description: lp.quiz.subtitle || lp.hero?.subheadline || "",
                buttonText: lp.hero?.ctaText || "Iniciar",
                thankYouMessage: lp.quiz.resultDescription || "Obrigado!",
              },
            });
          }
        });
      return;
    }

    // Se NÃO houver surveyId explícito, mas a LP possui quiz customizado próprio (lp.quiz), constrói a pesquisa a partir do quiz da página
    if (Array.isArray(lp?.quiz?.questions) && lp.quiz.questions.length > 0) {
      setAssignedSurvey({
        id: `survey_${lp.id || "local"}`,
        name: lp.name || lp.title || "Diagnóstico da Página",
        description: lp.hero?.subheadline || "",
        questions: lp.quiz.questions,
        settings: {
          headline: lp.quiz.title || lp.name || "Diagnóstico",
          description: lp.quiz.subtitle || lp.hero?.subheadline || "",
          buttonText: lp.hero?.ctaText || "Iniciar",
          thankYouMessage: lp.quiz.resultDescription || "Obrigado!",
        }
      });
      return;
    }

    setAssignedSurvey(undefined);
  }, [lp?.surveyId, (lp as any)?.config?.surveyId, (lp as any)?.minSurveyId, (lp as any)?.survey_id, lp?.quiz, surveys]);

  // Verifica se há parâmetros ou sufixo de pesquisa/cadastro na URL para abrir o fluxo do sistema
  const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const resolvedPathTrack = typeof window !== "undefined"
    ? resolvePathTracking(window.location.pathname, lp?.slug || parsedToken.strippedSlug)
    : { channelDef: null, isActionSuffix: false };
  const hasSurveyParam = Boolean(
    (searchParams && (
      searchParams.get("survey") === "true" ||
      searchParams.get("cadastro") === "true" ||
      searchParams.get("register") === "true" ||
      searchParams.get("open_survey") === "true" ||
      searchParams.get("leads") === "true" ||
      searchParams.get("pesquisa") === "true" ||
      searchParams.get("acao") === "cadastro" ||
      searchParams.get("action") === "register" ||
      searchParams.get("acao") === "pesquisa" ||
      searchParams.get("form") === "true"
    )) ||
    resolvedPathTrack.isActionSuffix ||
    parsedToken.isActionSuffix
  );

  // Helper para formatar e mesclar parâmetros UTM na URL externa
  const buildRedirectUrl = (targetUrl: string, currentSearch: string) => {
    try {
      let raw = targetUrl.trim();
      if (!/^https?:\/\//i.test(raw)) {
        raw = `https://${raw}`;
      }
      const dest = new URL(raw);
      if (currentSearch) {
        const currentParams = new URLSearchParams(currentSearch);
        currentParams.forEach((val, key) => {
          if (!dest.searchParams.has(key)) {
            dest.searchParams.set(key, val);
          }
        });
      }
      return dest.toString();
    } catch {
      return targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`;
    }
  };

  const hasAttachedSurvey = Boolean(lp?.surveyId || (lp as any)?.config?.surveyId || (lp as any)?.minSurveyId || (lp as any)?.survey_id || assignedSurvey);

  const isExternalLP = Boolean(
    lp?.externalUrl &&
    String(lp.externalUrl).trim() !== "" &&
    String(lp.externalUrl) !== "null" &&
    String(lp.externalUrl) !== "undefined" &&
    (lp.type === "URL Externa" || lp.template === "External" || lp.isExternal === true) &&
    !lp.hero
  );

  // Redirecionamento automático para LPs com URL externa APENAS se NÃO houver pesquisa vinculada e NÃO for ação de formulário
  useEffect(() => {
    if (isExternalLP && !hasAttachedSurvey && !hasSurveyParam && typeof window !== "undefined") {
      const finalUrl = buildRedirectUrl(lp.externalUrl, window.location.search);
      // Timeout gracioso para garantir registro da visita
      const timer = setTimeout(() => {
        window.location.replace(finalUrl);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isExternalLP, lp, hasAttachedSurvey, hasSurveyParam]);

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center text-white font-bold gap-4">
        <div className="w-12 h-12 rounded-2xl bg-purple-600/20 text-purple-400 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
        <span className="text-xs text-zinc-400 font-medium">Carregando landing page...</span>
      </div>
    );
  }

  if (!lp) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl relative overflow-hidden">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-800/80 border border-zinc-700/50 text-purple-400 flex items-center justify-center shadow-inner">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-zinc-100">Página Temporariamente Indisponível</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              O link acessado não pôde ser carregado no momento ou o identificador <span className="text-purple-400 font-mono font-medium">"{id}"</span> foi modificado.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") window.location.reload();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 rotate-90 sm:rotate-0" /> Tentar Novamente
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") window.history.back();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 text-xs font-bold transition-all cursor-pointer"
            >
              Voltar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // CASO 1: LANDING PAGE EXTERNA (MODELO 1)
  // ============================================================================
  if (isExternalLP) {
    if (!hasAttachedSurvey && !hasSurveyParam) {
      // Caso 1A: Redirecionamento automático e limpo para evitar iframes/cortes
      return (
        <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center text-white font-bold gap-6 p-6 text-center select-none relative overflow-hidden">
          <LPTrackingCapture lpSlug={lp?.slug} />
          {/* Círculos abstratos de iluminação */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute bottom-1/4 left-1/3 w-[300px] h-[300px] bg-blue-500/10 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 space-y-6 max-w-md">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shadow-xl relative">
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-purple-500/20 to-blue-500/20 opacity-50" />
              <Globe className="h-9 w-9 text-purple-400 animate-pulse relative z-10" />
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-zinc-950 flex items-center justify-center">
                <Loader2 className="h-2.5 w-2.5 animate-spin text-white" />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] tracking-wider font-bold text-purple-400 uppercase">Acesso Autorizado</span>
              <h2 className="text-xl font-black text-zinc-100 tracking-tight">Redirecionando você...</h2>
              <p className="text-xs text-zinc-400 font-normal leading-relaxed max-w-xs mx-auto">
                Estamos levando você para o site oficial da página de destino com segurança.
              </p>
            </div>

            <div className="p-4 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl space-y-1">
              <span className="text-[10px] text-zinc-500 block uppercase font-bold">Destino Oficial</span>
              <span className="text-xs text-zinc-300 font-medium truncate block max-w-[280px] mx-auto">
                {lp.name}
              </span>
            </div>

            <div className="pt-4 border-t border-zinc-900">
              <a
                href={lp.externalUrl}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 underline font-normal transition-all"
              >
                Clique aqui para acessar diretamente se não redirecionar <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      );
    }

    // Caso 1B: Cadastro/Pesquisa Ativada (Se houver pesquisa vinculada, abre DeepFindSurveyViewer; se não houver, abre formulário direto de alta conversão)
    const surveyReturnPath = `/${encodeURIComponent(lp?.slug || parsedToken.baseTokenWithoutAction || parsedToken.strippedSlug || id)}`;
    if (!assignedSurvey) {
      return (
        <div className="min-h-screen w-full relative flex flex-col bg-zinc-950 text-white selection:bg-purple-600/30">
          <LPTrackingCapture lpSlug={lp?.slug} />
          {/* Efeitos visuais modernos ao fundo */}
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[140px] pointer-events-none -mr-40 -mt-40" />
          <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none -ml-40 -mb-40" />

          <div className="max-w-xl mx-auto w-full p-4 md:p-8 flex-1 flex flex-col justify-center relative z-10">
            <LPContentErrorBoundary lpId={id} returnPath={surveyReturnPath} mode="render">
              <DirectExternalLeadForm 
                lp={lp} 
                pipelines={pipelines} 
                onComplete={() => {
                  toast.success("✅ Inscrição realizada com sucesso!");
                }}
              />
            </LPContentErrorBoundary>
          </div>
        </div>
      );
    }

    const externalSurveyTrack = parseUtm(
      typeof window !== "undefined" ? window.location.search : "",
      undefined,
      typeof window !== "undefined" ? window.location.pathname : "",
      lp?.slug
    );

    return (
      <div className="min-h-screen w-full relative flex flex-col bg-zinc-950 text-white selection:bg-purple-600/30">
        <LPTrackingCapture lpSlug={lp?.slug} />
        
        {/* Efeitos visuais modernos ao fundo */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-purple-600/5 rounded-full blur-[140px] pointer-events-none -mr-40 -mt-40" />
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-600/5 rounded-full blur-[120px] pointer-events-none -ml-40 -mb-40" />

        <div className="max-w-4xl mx-auto w-full p-4 md:p-8 flex-1 flex flex-col justify-center relative z-10">
          <div className="bg-zinc-900/40 backdrop-blur-md border border-zinc-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Inscrição & Diagnóstico</span>
                </div>
                <h1 className="text-base font-extrabold text-zinc-100 truncate max-w-sm sm:max-w-md">{lp.name}</h1>
              </div>
              <div>
                <a
                  href={lp.externalUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition-all border border-zinc-700/50 hover:border-zinc-600"
                >
                  <span>Ir para o Site Oficial</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden bg-zinc-950/40 border border-zinc-800/80 p-1">
              <LPContentErrorBoundary lpId={id} returnPath={surveyReturnPath} mode="survey">
              <Suspense
                fallback={
                  <div className="py-12 flex items-center justify-center text-zinc-400">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                }
              >
                <DeepFindSurveyViewer
                  survey={assignedSurvey}
                  leadData={{
                    landingPageId: lp.id,
                    landingPageTitle: lp.name || lp.title || "",
                    source: externalSurveyTrack.source !== "direct" ? externalSurveyTrack.source : undefined,
                    utm: externalSurveyTrack.utm,
                  }}
                  autoReturnSeconds={5}
                  onReturnToLp={
                    lp?.externalUrl &&
                    String(lp.externalUrl).trim() !== "" &&
                    String(lp.externalUrl) !== "null" &&
                    String(lp.externalUrl) !== "undefined"
                      ? () => {
                          if (typeof window !== "undefined") {
                            window.location.assign(buildRedirectUrl(lp.externalUrl, window.location.search));
                          }
                        }
                      : undefined
                  }
                onComplete={async (answers, score, contactInfo) => {
                  const tracking = getStoredTracking();
                  const { source, utm } = parseUtm(
                    typeof window !== "undefined" ? window.location.search : "",
                    undefined,
                    typeof window !== "undefined" ? window.location.pathname : "",
                    lp?.slug
                  );
                  const safePipelines = Array.isArray(pipelines) && pipelines.length > 0 ? pipelines : DEFAULT_PIPELINES;
                  const effectiveSource = source || utm?.utm_source || "direct";

                  const leadName = contactInfo?.name || "Lead Capturado (Pesquisa)";
                  const leadEmail = contactInfo?.email || "";
                  const leadWhatsapp = contactInfo?.whatsapp || "";
                  const leadTemp = contactInfo?.temperature || "Quente";

                  // Verifica se o lead já foi cadastrado anteriormente ou se já é cliente
                  let isCustomer = false;
                  let priorVisits = 0;
                  try {
                    const cleanPhone = (leadWhatsapp || "").replace(/\D/g, "");
                    const normEmail = (leadEmail || "").trim().toLowerCase();
                    const allPrior = (leads as any[]) || [];
                    
                    const match = allPrior.find((x: any) => {
                      if (normEmail && x.email && x.email.trim().toLowerCase() === normEmail) return true;
                      if (cleanPhone && x.whatsapp && x.whatsapp.replace(/\D/g, "") === cleanPhone) return true;
                      return false;
                    });

                    if (match) {
                      priorVisits = Number(match.lpVisits || match.metadata?.lpVisits || 1);
                      if (match.stage === "Ganho" || match.stage === "Recebimento" || match.classification === "Cliente" || match.isCustomer) {
                        isCustomer = true;
                      }
                    }
                  } catch {}

                  const totalLpVisits = priorVisits + 1;
                  const isRecurring = isCustomer || totalLpVisits > 1;

                  const tags = [effectiveSource, utm?.utm_campaign || "inbound", "comet-lp", "pesquisa-externa"].filter(Boolean);
                  if (isCustomer) tags.push("cliente");
                  if (isRecurring) tags.push("recorrência");
                  if (lp.status === "Teste") tags.push("leadtest", "modo-teste");

                  const generatedSurveyLeadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
                  const currentDraft = cloudStore.getState();
                  const surveyPipes =
                    Array.isArray(currentDraft.pipelines) && currentDraft.pipelines.length > 0
                      ? currentDraft.pipelines
                      : safePipelines;
                  const surveyRoutingCfg = currentDraft.leadRoutingConfig || DEFAULT_LEAD_ROUTING_CONFIG;
                  const surveyResolved = resolveLeadRoutingAssignment({
                    config: surveyRoutingCfg,
                    leadData: { temperature: leadTemp, name: leadName },
                    pipelines: surveyPipes as any,
                    users: (currentDraft.users || []) as any,
                    existingLeads: (currentDraft.leads || []) as any,
                  });

                  const routedPipelineId = surveyResolved.targetPipelineId;
                  const routedStage = surveyResolved.targetStage;
                  const routedOwner = surveyResolved.assignedOwner;

                  const leadRecord = {
                    id: generatedSurveyLeadId,
                    name: leadName,
                    email: leadEmail,
                    whatsapp: leadWhatsapp,
                    company: contactInfo?.company || `${leadName} (LP: ${lp.name || lp.title})`,
                    source: effectiveSource,
                    landing_page: lp.name || lp.title || lp.id,
                    landingPage: lp.name || lp.title || lp.id,
                    landingPageId: lp.id,
                    product_id: lp.productId || null,
                    pipelineId: routedPipelineId,
                    pipeline_id: routedPipelineId,
                    stage: routedStage,
                    owner: routedOwner,
                    classification: lp.status === "Teste" ? "Lead Teste" : (isCustomer ? "Cliente" : "Lead"),
                    temperature: leadTemp,
                    score: typeof score === "number" ? score : 85,
                    minScore: contactInfo?.minScore || undefined,
                    minQualification: contactInfo?.minQualification || undefined,
                    type: isRecurring ? "Recorrente" : "Inbound",
                    tags,
                    quizAnswers: answers || {},
                    utms: utm || {},
                    lpVisits: totalLpVisits,
                    isCustomer,
                    isRecurring,
                    isTest: lp.status === "Teste",
                    metadata: {
                      capturedVia: "COMET External Survey Link Engine",
                      source: effectiveSource,
                      utm,
                      answers: answers || {},
                      tracking,
                      pageTitle: lp.name || lp.title,
                      pipelineId: routedPipelineId,
                      stage: routedStage,
                      owner: routedOwner,
                      capturedAt: new Date().toISOString(),
                      lpVisits: totalLpVisits,
                      isCustomer,
                      isRecurring,
                      isTest: lp.status === "Teste",
                    },
                  };

                  // 1. Grava imediatamente na RAM + dispara persistência confiável no servidor (Vercel) e Google Sheets
                  cloudStore.mutate(
                    (draft) => {
                      const newLead = {
                        ...leadRecord,
                        createdAt: new Date().toISOString(),
                      };
                      draft.leads = [newLead, ...(draft.leads || []).filter((x: any) => x.id !== newLead.id)];
                      draft.leadRoutingConfig = {
                        ...surveyRoutingCfg,
                        lastAssignedIndex: surveyResolved.nextLastAssignedIndex,
                        roleCursors: surveyResolved.nextRoleCursors,
                      };
                    },
                    { skipPush: true }
                  );

                  await Promise.allSettled([
                    fetch("/api/submit-lead", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      keepalive: true,
                      body: JSON.stringify({
                        id: generatedSurveyLeadId,
                        pageId: lp.id,
                        landingPageId: lp.id,
                        pageTitle: lp.name || lp.title || "Landing Page",
                        name: leadName,
                        whatsapp: leadWhatsapp,
                        email: leadEmail,
                        company: leadRecord.company,
                        source: effectiveSource,
                        pipelineId: routedPipelineId,
                        stage: routedStage,
                        owner: routedOwner,
                        temperature: leadTemp,
                        score: leadRecord.score,
                        minScore: leadRecord.minScore,
                        minQualification: leadRecord.minQualification,
                        quizAnswers: answers || {},
                        utms: utm || {},
                        tags,
                        isTest: lp.status === "Teste",
                      }),
                    }),
                    submitLpLeadToDrive({
                      id: generatedSurveyLeadId,
                      landingPageId: lp.id,
                      landingPageTitle: lp.name || lp.title || "Landing Page",
                      name: leadName,
                      email: leadEmail,
                      whatsapp: leadWhatsapp,
                      company: leadRecord.company,
                      source: effectiveSource,
                      pipelineId: routedPipelineId,
                      stage: routedStage,
                      owner: routedOwner,
                      temperature: leadTemp,
                      tags,
                      utm,
                      answers: answers || {},
                      isTest: lp.status === "Teste",
                    }),
                    fetch("/api/surveys/responses", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      keepalive: true,
                      body: JSON.stringify({
                        surveyId: assignedSurvey?.id || lp.surveyId,
                        leadForm: {
                          id: generatedSurveyLeadId,
                          name: leadName,
                          whatsapp: leadWhatsapp,
                          email: leadEmail,
                          company: leadRecord.company,
                        },
                        answers,
                        duration: 0,
                        extraPayload: {
                          landingPageId: lp.id,
                          pageTitle: lp.name || lp.title,
                          pipelineId: routedPipelineId,
                          stage: routedStage,
                          owner: routedOwner,
                          score: leadRecord.score,
                          temperature: leadTemp,
                          isTest: lp.status === "Teste",
                        },
                        tracking: {
                          source: effectiveSource,
                          utm,
                        },
                      }),
                    }),
                    fetch(`/api/landing-pages/${encodeURIComponent(lp.id)}/conversion`, {
                      method: "POST",
                      keepalive: true,
                    }),
                  ]).catch((dbErr) => {
                    console.warn("Background lead submission notice:", dbErr);
                  });

                  toast.success("✅ Cadastro e respostas enviadas com sucesso!");

                  const fsCfgSurvey = lp?.cometData?.formSection || lp?.formSection;
                  const targetEvtId = fsCfgSurvey?.postSubmitEventId || lp?.agendaEventId;
                  const targetEvtSlug = fsCfgSurvey?.postSubmitEventSlug || lp?.agendaEventSlug;
                  const isBookingAction =
                    fsCfgSurvey?.postSubmitAction === "booking_event" ||
                    (fsCfgSurvey?.postSubmitAction !== "thank_you" && Boolean(targetEvtId || targetEvtSlug));
                  if (isBookingAction) {
                    const events = Array.isArray(cloudStore.getState().agendaEvents) ? cloudStore.getState().agendaEvents : [];
                    const matched = events.find(
                      (ev) => ev?.id_evento === targetEvtId || ev?.slug === targetEvtSlug
                    );
                    const bookingUrl = buildPublicAgendaPath(matched?.slug || targetEvtSlug || undefined, {
                      nome: leadName,
                      whatsapp: leadWhatsapp,
                      email: leadEmail,
                      lp: lp?.id,
                      lp_title: lp?.name || lp?.title,
                      utm_source: utm?.utm_source,
                      utm_medium: utm?.utm_medium,
                      utm_campaign: utm?.utm_campaign,
                      src: effectiveSource,
                    });
                    setTimeout(() => {
                      window.location.assign(bookingUrl);
                    }, 1100);
                  }
                }}
              />
              </Suspense>
              </LPContentErrorBoundary>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // CASO 2: MOTOR COMET DE ALTA CONVERSÃO (CRO COM GRAVAÇÃO INTEGRADA DE LEADS)
  // ============================================================================
  const lpThemeCandidate = lp?.theme && typeof lp.theme === "object" ? lp.theme?.mode : lp?.theme;
  const isDarkTheme = lpThemeCandidate !== "light";

  return (
    <div className={cn("min-h-screen w-full relative", isDarkTheme ? "bg-zinc-950 text-white" : "bg-white text-zinc-900")}>
      <LPTrackingCapture lpSlug={lp?.slug} />

      <LPContentErrorBoundary lpId={id} returnPath={`/${encodeURIComponent(lp?.slug || parsedToken.baseTokenWithoutAction || parsedToken.strippedSlug || id)}`} mode="render">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-purple-500" />
          </div>
        }
      >
        <SafeCometLPRenderer
          lp={lp}
          assignedSurvey={assignedSurvey}
          onLeadSubmit={async (lead: any) => {
            const cometPage = ensureCometLP(lp);
          const tracking = getStoredTracking();
          const { source, utm } = parseUtm(
            typeof window !== "undefined" ? window.location.search : "",
            undefined,
            typeof window !== "undefined" ? window.location.pathname : "",
            lp?.slug
          );
          const safePipelines = Array.isArray(pipelines) ? pipelines : [];
          const defaultPipeline = safePipelines.find((p) => p?.name?.toUpperCase().includes("PROSPECÇÃO")) || safePipelines[0];

          const effectiveSource = source || utm?.utm_source || "direct";

          // DeepFindSurveyViewer já realiza a gravação completa do lead, resposta, conversão e Drive/Sheets no fluxo comet-survey-flow
          if ((lead as any)?.source === "comet-survey-flow") {
            try {
              getLPModule().analytics.track({
                lpId: lp.id,
                slug: lp.slug || lp.id,
                type: "conversion" as any,
                source: effectiveSource,
                utm,
                leadId: lead.name || "Lead",
              } as any);
            } catch {}
            return;
          }

          // Verifica se o lead já foi cadastrado anteriormente ou se já é cliente (para sabermos que é recorrência)
          let isCustomer = false;
          let priorVisits = 0;
          try {
            const cleanPhone = (lead.whatsapp || "").replace(/\D/g, "");
            const normEmail = (lead.email || "").trim().toLowerCase();
            const allPrior = Array.isArray(leads) ? (leads as any[]) : [];
            
            const match = allPrior.find((x: any) => {
              if (normEmail && x?.email && String(x.email).trim().toLowerCase() === normEmail) return true;
              if (cleanPhone && x?.whatsapp && String(x.whatsapp).replace(/\D/g, "") === cleanPhone) return true;
              return false;
            });

            if (match) {
              priorVisits = Number(match.lpVisits || match.metadata?.lpVisits || 1);
              if (match.stage === "Ganho" || match.stage === "Recebimento" || match.classification === "Cliente" || match.isCustomer) {
                isCustomer = true;
              }
            }
          } catch {}

          const totalLpVisits = priorVisits + 1;
          const isRecurring = isCustomer || totalLpVisits > 1;

          const tags = [effectiveSource, utm?.utm_campaign || "inbound", "comet-lp"].filter(Boolean);
          if (isCustomer) tags.push("cliente");
          if (isRecurring) tags.push("recorrência");
          if (lp.status === "Teste") tags.push("leadtest", "modo-teste");

          const linkedProductIds = Array.isArray(lp.productIds) && lp.productIds.length > 0 ? lp.productIds : (lp.productId ? [lp.productId] : []);
          const primaryProductId = linkedProductIds[0] || null;
          const safeProducts = Array.isArray(products) ? products : [];
          const totalDealValue = linkedProductIds.reduce((sum: number, pid: any) => {
            const p = safeProducts.find((prod: any) => prod?.id === pid);
            return sum + (p ? Number(p.salePrice || 0) : 0);
          }, 0);

          const leadRecord = {
            name: lead.name || "Lead Capturado",
            email: lead.email || "",
            whatsapp: lead.whatsapp || "",
            company: lead.company || `${lead.name || "Lead"} (LP: ${lp.name || lp.title})`,
            source: effectiveSource,
            landing_page: lp.name || lp.title || lp.id,
            product_id: primaryProductId,
            value: totalDealValue,
            pipeline_id: defaultPipeline?.id || null,
            stage: "Leads",
            classification: lp.status === "Teste" ? "Lead Teste" : (isCustomer ? "Cliente" : "Lead"),
            temperature: "Quente",
            type: isRecurring ? "Recorrente" : "Inbound",
            tags,
            lpVisits: totalLpVisits,
            isCustomer,
            isRecurring,
            isTest: lp.status === "Teste",
            metadata: {
              capturedVia: "COMET High-Conversion Engine",
              source: effectiveSource,
              utm,
              answers: lead.quizAnswers || {},
              tracking,
              pageTitle: lp.name || lp.title,
              capturedAt: new Date().toISOString(),
              lpVisits: totalLpVisits,
              isCustomer,
              isRecurring,
              isTest: lp.status === "Teste",
            },
          };

          // 1. Resolve roteamento SDR/LDR/BDR e ID único ANTES de persistir no servidor e Sheets
          const generatedLeadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          let routedPipelineId = defaultPipeline?.id || "sdr";
          let routedStage = "Lead/Oportunidade Recebida";
          let routedOwner = "Sem responsável";

          if (typeof window !== "undefined") {
            try {
              let savedLeadRecord: any = null;

              cloudStore.mutate(
                (draft) => {
                  const pipes =
                    Array.isArray(draft.pipelines) && draft.pipelines.length > 0
                      ? draft.pipelines
                      : DEFAULT_PIPELINES;
                  const routingCfg = draft.leadRoutingConfig || DEFAULT_LEAD_ROUTING_CONFIG;
                  const resolved = resolveLeadRoutingAssignment({
                    config: routingCfg,
                    leadData: { temperature: leadRecord.temperature || "Quente", name: leadRecord.name },
                    pipelines: pipes as any,
                    users: (draft.users || []) as any,
                    existingLeads: (draft.leads || []) as any,
                  });

                  routedPipelineId = resolved.targetPipelineId;
                  routedStage = resolved.targetStage;
                  routedOwner = resolved.assignedOwner;

                  const fullLeadRecord = {
                    id: generatedLeadId,
                    ...leadRecord,
                    pipelineId: routedPipelineId,
                    pipeline_id: routedPipelineId,
                    stage: routedStage,
                    owner: routedOwner,
                    landingPage: lp.name || lp.title || lp.id,
                    createdAt: new Date().toISOString(),
                    activities: [
                      {
                        id: `act_${Date.now()}`,
                        type: "conversion",
                        description: `Capturado via Landing Page ${lp.name || lp.title} (Funil: ${routedPipelineId} · Responsável: ${routedOwner})`,
                        timestamp: new Date().toISOString(),
                      }
                    ],
                  };

                  savedLeadRecord = fullLeadRecord;
                  draft.leads = [fullLeadRecord, ...(draft.leads || []).filter((x: any) => x.id !== fullLeadRecord.id)];
                  draft.leadRoutingConfig = {
                    ...routingCfg,
                    lastAssignedIndex: resolved.nextLastAssignedIndex,
                    roleCursors: resolved.nextRoleCursors,
                  };
                  draft.landingPages = (draft.landingPages || []).map((p: any) =>
                    p && (p.id === lp.id || (lp.slug && p.slug === lp.slug))
                      ? { ...p, leads: (Number(p.leads || p.leads_count) || 0) + 1 }
                      : p
                  );
                },
                { immediate: true }
              );

              if (savedLeadRecord) {
                window.dispatchEvent(new CustomEvent("lead-submitted", { detail: savedLeadRecord }));
              }
            } catch (storageErr) {
              console.warn("Cloud persistence notice in LP submit:", storageErr);
            }
          }

          // 2. Grava no servidor (Vercel/Express) e no Google Apps Script com os mesmos ID, Funil e Etapa
          try {
            await fetch("/api/submit-lead", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              keepalive: true,
              body: JSON.stringify({
                id: generatedLeadId,
                pageId: lp.id,
                landingPageId: lp.id,
                pageTitle: lp.name || lp.title,
                name: lead.name,
                whatsapp: lead.whatsapp,
                email: lead.email,
                company: lead.company || `${lead.name || "Lead"} (LP: ${lp.name || lp.title})`,
                pipelineId: routedPipelineId,
                stage: routedStage,
                owner: routedOwner,
                temperature: "Quente",
                quizAnswers: lead.quizAnswers,
                utms: utm,
                source: effectiveSource,
                tags,
                webhookUrl: (cometPage as any).settings?.webhookUrl,
                isTest: lp.status === "Teste",
              }),
            });
          } catch (dbErr) {
            console.warn("Direct database submit notice:", dbErr);
          }

          fetch(`/api/landing-pages/${encodeURIComponent(lp.id)}/conversion`, {
            method: "POST",
            keepalive: true,
          }).catch(() => {});

          submitLpLeadToDrive({
            id: generatedLeadId,
            landingPageId: lp.id,
            landingPageTitle: lp.name || lp.title || "Landing Page",
            name: lead.name || "",
            email: lead.email || "",
            whatsapp: lead.whatsapp || "",
            company: lead.company || `${lead.name || "Lead"} (LP: ${lp.name || lp.title})`,
            source: effectiveSource,
            pipelineId: routedPipelineId,
            stage: routedStage,
            owner: routedOwner,
            temperature: "Quente",
            tags,
            utm,
            answers: lead.quizAnswers || {},
            isTest: lp.status === "Teste",
          }).catch((gErr) => console.warn("Google Drive background sync notice:", gErr));

          // 5. Notifica Analytics de Conversão da LP
          try {
            getLPModule().analytics.track({
              lpId: lp.id,
              slug: lp.slug || lp.id,
              type: "conversion" as any,
              source: effectiveSource,
              utm,
              leadId: leadRecord.name,
            } as any);
          } catch {}

          toast.success("✅ Dados enviados com sucesso! Entraremos em contato em breve.");
          }}
        />
      </Suspense>
      </LPContentErrorBoundary>
    </div>
  );
}

function SafeCometLPRenderer({
  lp,
  assignedSurvey,
  onLeadSubmit,
}: {
  lp: any;
  assignedSurvey: any;
  onLeadSubmit: (lead: any) => Promise<void>;
}) {
  const cometPage = ensureCometLP(lp);
  return (
    <LandingPageRenderer
      page={cometPage}
      assignedSurvey={assignedSurvey}
      onLeadSubmit={onLeadSubmit}
    />
  );
}

// ============================================================================
// COMPONENTE DE FORMULÁRIO DIRETO DE ALTA CONVERSÃO (LPS EXTERNAS / BRIDGE)
// ============================================================================
interface DirectExternalLeadFormProps {
  lp: any;
  pipelines: any[];
  onComplete: () => void;
}

function DirectExternalLeadForm({ lp, pipelines, onComplete }: DirectExternalLeadFormProps) {
  const leads = Array.isArray(cloudStore.getState().leads) ? cloudStore.getState().leads : [];
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [returnSeconds, setReturnSeconds] = useState(5);

  // Formatação em tempo real do telefone/whatsapp
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, "");
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length > 10) {
      v = v.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
    } else if (v.length > 6) {
      v = v.replace(/^(\d{2})(\d{4})(\d{0,4})$/, "($1) $2-$3");
    } else if (v.length > 2) {
      v = v.replace(/^(\d{2})(\d{0,5})$/, "($1) $2");
    }
    setWhatsapp(v);
  };

  const { source, utm } = parseUtm(
    typeof window !== "undefined" ? window.location.search : "",
    undefined,
    typeof window !== "undefined" ? window.location.pathname : "",
    lp?.slug
  );
  const tracking = getStoredTracking();
  const effectiveSource = source || utm?.utm_source || "direct";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Por favor, preencha o seu nome completo.");
      return;
    }
    const cleanPhone = whatsapp.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      toast.error("Por favor, informe um WhatsApp válido com DDD.");
      return;
    }

    setIsSubmitting(true);

    try {
      const safePipelines = Array.isArray(pipelines) ? pipelines : [];
      const defaultPipeline = safePipelines.find((p) => p?.name?.toUpperCase().includes("PROSPECÇÃO")) || safePipelines[0];

      // Checa se o lead já existia anteriormente diretamente no banco de dados
      let isCustomer = false;
      let priorVisits = 0;
      try {
        const normEmail = email.trim().toLowerCase();
        const allPrior = (leads as any[]) || [];
        
        const match = allPrior.find((x: any) => {
          if (normEmail && x.email && x.email.trim().toLowerCase() === normEmail) return true;
          if (cleanPhone && x.whatsapp && x.whatsapp.replace(/\D/g, "") === cleanPhone) return true;
          return false;
        });

        if (match) {
          priorVisits = Number(match.lpVisits || match.metadata?.lpVisits || 1);
          if (match.stage === "Ganho" || match.stage === "Recebimento" || match.classification === "Cliente" || match.isCustomer) {
            isCustomer = true;
          }
        }
      } catch {}

      const totalLpVisits = priorVisits + 1;
      const isRecurring = isCustomer || totalLpVisits > 1;

      const tags = [
        effectiveSource, 
        utm?.utm_campaign ? `campanha:${utm.utm_campaign}` : null,
        "comet-lp", 
        "lp-externa", 
        "cadastro-direto"
      ].filter(Boolean) as string[];

      if (isCustomer) tags.push("cliente");
      if (isRecurring) tags.push("recorrência");
      if (lp.status === "Teste") tags.push("leadtest", "modo-teste");

      const generatedBridgeLeadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const bridgeState = cloudStore.getState();
      const bridgePipes =
        Array.isArray(bridgeState.pipelines) && bridgeState.pipelines.length > 0
          ? bridgeState.pipelines
          : DEFAULT_PIPELINES;
      const bridgeRoutingCfg = bridgeState.leadRoutingConfig || DEFAULT_LEAD_ROUTING_CONFIG;
      const bridgeResolved = resolveLeadRoutingAssignment({
        config: bridgeRoutingCfg,
        leadData: { temperature: "Quente", name: name.trim() },
        pipelines: bridgePipes as any,
        users: (bridgeState.users || []) as any,
        existingLeads: (bridgeState.leads || []) as any,
      });

      const leadRecord = {
        id: generatedBridgeLeadId,
        name: name.trim(),
        email: email.trim(),
        whatsapp: whatsapp.trim(),
        company: notes.trim() || `${name.trim()} (LP: ${lp.name || lp.title})`,
        source: effectiveSource,
        landing_page: lp.name || lp.title || lp.id,
        landingPage: lp.name || lp.title || lp.id,
        landingPageId: lp.id,
        product_id: lp.productId || null,
        pipelineId: bridgeResolved.targetPipelineId,
        pipeline_id: bridgeResolved.targetPipelineId,
        stage: bridgeResolved.targetStage,
        owner: bridgeResolved.assignedOwner,
        classification: lp.status === "Teste" ? "Lead Teste" : (isCustomer ? "Cliente" : "Lead"),
        temperature: "Quente",
        type: isRecurring ? "Recorrente" : "Inbound",
        tags,
        lpVisits: totalLpVisits,
        isCustomer,
        isRecurring,
        isTest: lp.status === "Teste",
        metadata: {
          capturedVia: "COMET Direct Bridge Lead Form",
          source: effectiveSource,
          utm,
          tracking,
          notes: notes.trim(),
          pageTitle: lp.name || lp.title,
          pipelineId: bridgeResolved.targetPipelineId,
          stage: bridgeResolved.targetStage,
          owner: bridgeResolved.assignedOwner,
          capturedAt: new Date().toISOString(),
          lpVisits: totalLpVisits,
          isCustomer,
          isRecurring,
          isTest: lp.status === "Teste",
        },
      };

      // 1. Grava diretamente no banco de dados do sistema (Express / Vercel API)
      try {
        await fetch("/api/submit-lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            id: generatedBridgeLeadId,
            pageId: lp.id,
            landingPageId: lp.id,
            pageTitle: lp.name || lp.title,
            name: name.trim(),
            whatsapp: whatsapp.trim(),
            email: email.trim(),
            company: leadRecord.company,
            pipelineId: bridgeResolved.targetPipelineId,
            stage: bridgeResolved.targetStage,
            owner: bridgeResolved.assignedOwner,
            temperature: "Quente",
            tags,
            quizAnswers: { observacoes: notes.trim() },
            utms: utm,
            source: effectiveSource,
            isTest: lp.status === "Teste",
          }),
        });

        fetch(`/api/landing-pages/${encodeURIComponent(lp.id)}/conversion`, {
          method: "POST",
          keepalive: true,
        }).catch(() => {});
      } catch (dbErr) {
        console.warn("Direct database submit notice:", dbErr);
      }

      // Persistência imediata no cloudStore (RAM)
      if (typeof window !== "undefined") {
        try {
          const fullLeadRecord = {
            ...leadRecord,
            createdAt: new Date().toISOString(),
            activities: [
              {
                id: `act_${Date.now()}`,
                type: "conversion",
                description: `Capturado via formulário bridge na LP ${lp.name || lp.title}`,
                timestamp: new Date().toISOString(),
              }
            ],
          };

          cloudStore.mutate(
            (draft) => {
              draft.leads = [fullLeadRecord, ...(draft.leads || []).filter((x: any) => x.id !== fullLeadRecord.id)];
              draft.leadRoutingConfig = {
                ...bridgeRoutingCfg,
                lastAssignedIndex: bridgeResolved.nextLastAssignedIndex,
                roleCursors: bridgeResolved.nextRoleCursors,
              };
              draft.landingPages = (draft.landingPages || []).map((p: any) =>
                p && (p.id === lp.id || (lp.slug && p.slug === lp.slug))
                  ? { ...p, leads: (Number(p.leads || p.leads_count) || 0) + 1 }
                  : p
              );
            },
            { skipPush: true }
          );

          window.dispatchEvent(new CustomEvent("lead-submitted", { detail: fullLeadRecord }));
        } catch (storageErr) {
          console.warn("Cloud persistence notice in Direct form submit:", storageErr);
        }
      }

      // 2. Gravação atômica única no Google Apps Script / Google Sheets
      submitLpLeadToDrive({
        id: generatedBridgeLeadId,
        landingPageId: lp.id,
        landingPageTitle: lp.name || lp.title || "Landing Page",
        name: name.trim(),
        email: email.trim(),
        whatsapp: whatsapp.trim(),
        company: leadRecord.company,
        source: effectiveSource,
        pipelineId: bridgeResolved.targetPipelineId,
        stage: bridgeResolved.targetStage,
        owner: bridgeResolved.assignedOwner,
        temperature: "Quente",
        tags,
        utm,
        answers: { observacoes: notes.trim() },
        isTest: lp.status === "Teste",
      })
        .then(() => cloudStore.pullNow(false).catch(() => {}))
        .catch((gErr) => {
          console.warn("Google Drive direct sync notice:", gErr);
        });

      // 3. Analytics
      try {
        getLPModule().analytics.track({
          lpId: lp.id,
          slug: lp.slug || lp.id,
          type: "conversion" as any,
          source: effectiveSource,
          utm,
          leadId: leadRecord.name,
        } as any);
      } catch {}

      setReturnSeconds(5);
      setIsSubmitted(true);
      onComplete();

      const fsCfg = lp?.cometData?.formSection || lp?.formSection;
      const targetEvtId = fsCfg?.postSubmitEventId || lp?.agendaEventId;
      const targetEvtSlug = fsCfg?.postSubmitEventSlug || lp?.agendaEventSlug;
      const isBookingFlow =
        fsCfg?.postSubmitAction === "booking_event" ||
        (fsCfg?.postSubmitAction !== "thank_you" && Boolean(targetEvtId || targetEvtSlug));
      if (isBookingFlow) {
        const events = Array.isArray(cloudStore.getState().agendaEvents) ? cloudStore.getState().agendaEvents : [];
        const matched = events.find(
          (ev) => ev?.id_evento === targetEvtId || ev?.slug === targetEvtSlug
        );
        const finalSlug = matched?.slug || targetEvtSlug || "";
        const bookingUrl = buildPublicAgendaPath(finalSlug || undefined, {
          nome: name.trim(),
          whatsapp: whatsapp.trim(),
          email: email.trim(),
          lp: lp?.id,
          lp_title: lp?.name || lp?.title,
          utm_source: utm?.utm_source,
          utm_medium: utm?.utm_medium,
          utm_campaign: utm?.utm_campaign,
          src: effectiveSource,
        });
        setTimeout(() => {
          window.location.assign(bookingUrl);
        }, 1000);
      }
    } catch (err) {
      console.error("Erro ao enviar lead:", err);
      toast.error("Ocorreu um erro ao salvar o cadastro. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const fsCfgCurrent = lp?.cometData?.formSection || lp?.formSection;
  const targetEvtIdCurrent = fsCfgCurrent?.postSubmitEventId || lp?.agendaEventId;
  const targetEvtSlugCurrent = fsCfgCurrent?.postSubmitEventSlug || lp?.agendaEventSlug;
  const isBookingFlowCurrent =
    fsCfgCurrent?.postSubmitAction === "booking_event" ||
    (fsCfgCurrent?.postSubmitAction !== "thank_you" && Boolean(targetEvtIdCurrent || targetEvtSlugCurrent));

  const hasValidExternalUrl = Boolean(
    lp?.externalUrl &&
    String(lp.externalUrl).trim() !== "" &&
    String(lp.externalUrl) !== "null" &&
    String(lp.externalUrl) !== "undefined"
  );

  const handleReturnToLp = () => {
    if (hasValidExternalUrl && typeof window !== "undefined") {
      const raw = String(lp.externalUrl).trim();
      const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      window.location.assign(target);
      return;
    }
    if (typeof window !== "undefined") {
      const curPath = window.location.pathname || "";
      const tok = parseShortLpToken(curPath.replace(/^\/+/, "").split("/")[0] || "");
      if (tok.isActionSuffix && tok.baseTokenWithoutAction) {
        window.location.assign(`/${encodeURIComponent(tok.baseTokenWithoutAction)}`);
        return;
      }
    }
    setIsSubmitted(false);
    setReturnSeconds(5);
    setName("");
    setWhatsapp("");
    setEmail("");
    setNotes("");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (!isSubmitted || isBookingFlowCurrent) return;
    if (returnSeconds <= 0) {
      handleReturnToLp();
      return;
    }
    const timer = window.setTimeout(() => {
      setReturnSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isSubmitted, isBookingFlowCurrent, returnSeconds]);

  if (isSubmitted) {
    const safeName = name ? String(name) : "Visitante";
    const safePhone = whatsapp ? String(whatsapp) : "";
    const safeCleanPhone = safePhone.replace(/\D/g, "");
    const safeEmail = email ? String(email) : "";
    const safeSource = effectiveSource ? String(effectiveSource) : "Direto";

    const postBookingUrl = isBookingFlowCurrent
      ? (() => {
          const events = Array.isArray(cloudStore.getState().agendaEvents) ? cloudStore.getState().agendaEvents : [];
          const matched = events.find(
            (ev) => ev?.id_evento === targetEvtIdCurrent || ev?.slug === targetEvtSlugCurrent
          );
          return buildPublicAgendaPath(matched?.slug || targetEvtSlugCurrent || undefined, {
            nome: safeName,
            whatsapp: safePhone,
            email: safeEmail,
            lp: lp?.id,
            lp_title: lp?.name || lp?.title,
            utm_source: utm?.utm_source,
            utm_medium: utm?.utm_medium,
            utm_campaign: utm?.utm_campaign,
            src: effectiveSource,
          });
        })()
      : null;

    return (
      <div className="bg-zinc-900/70 backdrop-blur-xl border border-zinc-800 rounded-3xl p-8 md:p-10 shadow-2xl text-center space-y-6 animate-in zoom-in-95 duration-300">
        <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shadow-lg shadow-emerald-500/10">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
            Inscrição Confirmada
          </span>
          <h2 className="text-2xl font-black text-zinc-100 tracking-tight">Obrigado, {safeName.split(" ")[0]}!</h2>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
            {postBookingUrl
              ? "Seus dados foram registrados. Você está sendo direcionado para escolher seu dia e horário na agenda."
              : "Seus dados foram recebidos com sucesso. Nossa equipe entrará em contato via WhatsApp em breve."}
          </p>
        </div>

        <div className="p-4 bg-zinc-950/50 border border-zinc-800/80 rounded-2xl text-left space-y-2 text-xs">
          <div className="flex items-center justify-between text-zinc-400">
            <span>WhatsApp Cadastrado:</span>
            <span className="font-semibold text-zinc-200">{safePhone}</span>
          </div>
          {safeEmail && (
            <div className="flex items-center justify-between text-zinc-400">
              <span>E-mail:</span>
              <span className="font-semibold text-zinc-200 truncate max-w-[200px]">{safeEmail}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-zinc-400 pt-1 border-t border-zinc-800/60">
            <span>Origem:</span>
            <span className="font-bold text-purple-400 capitalize">{safeSource}</span>
          </div>
        </div>

        {!postBookingUrl && (
          <div className="max-w-xs mx-auto space-y-2">
            <p className="text-xs text-zinc-400">
              Voltando para a Landing Page em{" "}
              <span className="font-bold text-emerald-400">{returnSeconds}s</span>...
            </p>
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-1000 ease-linear"
                style={{ width: `${Math.max(0, Math.min(100, (returnSeconds / 5) * 100))}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {postBookingUrl && (
            <a
              href={postBookingUrl}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-all shadow-lg cursor-pointer"
            >
              <Calendar className="h-4 w-4" />
              <span>Escolher Dia e Horário Agora</span>
            </a>
          )}

          <a
            href={`https://wa.me/55${safeCleanPhone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-lg shadow-emerald-600/20 cursor-pointer"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Falar no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleReturnToLp}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition-all border border-zinc-700/50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{hasValidExternalUrl ? "Voltar ao Site Oficial" : "Voltar para a LP agora"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-900/70 backdrop-blur-xl border border-zinc-800 rounded-3xl p-6 sm:p-8 md:p-10 shadow-2xl space-y-6">
      
      {/* Header do Formulário */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
              Cadastro de Interesse
            </span>
            {effectiveSource && effectiveSource !== "direct" && (
              <span className="text-[9px] font-bold text-purple-300 bg-purple-950/80 border border-purple-800 px-2 py-0.5 rounded-full capitalize">
                Via {effectiveSource}
              </span>
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-black text-zinc-100 tracking-tight">
            {lp.name || "Preencha seus dados para continuar"}
          </h1>
          <p className="text-xs text-zinc-400">
            Cadastre-se para receber atendimento exclusivo e materiais complementares.
          </p>
        </div>

        {lp.externalUrl && (
          <a
            href={lp.externalUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition-all border border-zinc-700/50 shrink-0 self-start sm:self-center"
          >
            <span>Ver Site</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {/* Inputs */}
      <form onSubmit={handleSubmit} className="space-y-4">
        
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-purple-400" /> Nome Completo
            </span>
            <span className="text-[10px] text-purple-400 font-semibold">Obrigatório</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: João da Silva"
            className="w-full bg-zinc-950/80 border border-zinc-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors shadow-inner"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-purple-400" /> WhatsApp com DDD
            </span>
            <span className="text-[10px] text-purple-400 font-semibold">Obrigatório</span>
          </label>
          <input
            type="tel"
            required
            value={whatsapp}
            onChange={handlePhoneChange}
            placeholder="(11) 99999-9999"
            className="w-full bg-zinc-950/80 border border-zinc-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors shadow-inner font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-purple-400" /> E-mail (Opcional)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="joao@empresa.com.br"
            className="w-full bg-zinc-950/80 border border-zinc-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors shadow-inner"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-purple-400" /> Empresa ou Mensagem (Opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex: Tenho interesse em consultoria"
            className="w-full bg-zinc-950/80 border border-zinc-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors shadow-inner"
          />
        </div>

        {/* Botão de Envio */}
        <div className="pt-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25 hover:shadow-purple-600/40 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processando Inscrição...</span>
              </>
            ) : (
              <>
                <span>Enviar Cadastro</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-500 pt-2">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Seus dados estão protegidos e não enviamos spam.</span>
        </div>
      </form>

    </div>
  );
}
