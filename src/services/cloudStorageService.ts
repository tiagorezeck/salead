// =========================================================================
// CLOUD STORAGE SERVICE (ARQUITETURA ESTILO SUPABASE / FIREBASE VIA APPS SCRIPT)
// Fonte única da verdade em RAM sincronizada em tempo real com Google Sheets
// e database_root.json no Google Drive (0% localStorage para dados de negócio).
// =========================================================================

import {
  DEFAULT_PIPELINES,
  DEFAULT_ROLE_MODULES,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_VISIBILITY,
  type LandingPage,
  type Survey,
  type SurveyResponse,
} from "@/data/mock";
import { DEFAULT_LEAD_ROUTING_CONFIG, type LeadRoutingConfig } from "@/lib/lead-rules";
import { normalizeWeekdayList, processExpiredNoShowTransitions } from "@/lib/agenda-engine";
import { parseShortLpToken } from "@/lib/lp-short-links";
import {
  getDriveConfig,
  initializeSharedDriveConfig,
  fetchFromGoogleDrive,
  forceReadSpreadsheetFromDrive,
  pushToGoogleDrive,
  saveLandingPageToDrive,
  fetchPublicLpFromDrive,
  fetchPublicSurveyFromDrive,
  saveLocalDatabaseRoot,
  saveDriveConfig,
  resetSystemInDrive,
} from "@/services/googleDriveDatabaseService";
import { getGlobalGasConfig } from "@/config/gasConfig";

function getLpTimestampMs(lp: any): number {
  if (!lp || typeof lp !== "object") return 0;
  const t1 = lp.updatedAt ? new Date(lp.updatedAt).getTime() : 0;
  const t2 = lp.updated_at ? new Date(lp.updated_at).getTime() : 0;
  const t3 = !t1 && !t2 && (lp.createdAt || lp.created_at)
    ? new Date(lp.createdAt || lp.created_at).getTime()
    : 0;
  return Math.max(Number.isNaN(t1) ? 0 : t1, Number.isNaN(t2) ? 0 : t2, Number.isNaN(t3) ? 0 : t3);
}

function isCorruptedLeadAsLp(lp: any): boolean {
  if (!lp || typeof lp !== "object") return true;
  const st = String(lp.status || "").trim().toLowerCase();
  return st === "novo lead" && !lp.hero && !lp.externalUrl && !lp["Config JSON"] && !lp.config;
}

function parseMultiColumnConfigJsonCloud(raw: any): any {
  if (!raw || typeof raw !== "object") return {};
  const col1 = raw["Config JSON"] ?? raw.configJson ?? raw.config;
  if (typeof col1 === "object" && col1 !== null) return col1;
  const col2 = raw["Config JSON (Cont.)"] ?? "";
  const col3 = raw["Config JSON (Cont. 2)"] ?? "";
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

function hasFullLpContentCloud(lp: any): boolean {
  if (!lp || typeof lp !== "object") return false;
  if (lp.externalUrl || lp.external_url || lp.type === "URL Externa" || lp.template === "External" || lp.isExternal) {
    return true;
  }
  if (
    lp.hero &&
    typeof lp.hero === "object" &&
    Boolean(
      lp.hero.headline ||
        lp.hero.subheadline ||
        lp.hero.ctaText ||
        lp.hero.badgeText ||
        lp.hero.imageUrl ||
        lp.hero.videoUrl
    )
  ) {
    return true;
  }
  if (Array.isArray(lp.bentoGrid?.items) && lp.bentoGrid.items.length > 0) return true;
  if (Array.isArray(lp.sections) && lp.sections.length > 0) return true;
  if (lp.headline || lp.description) return true;
  if (typeof lp["Config JSON"] === "string" && lp["Config JSON"].trim().startsWith("{")) return true;
  return false;
}

function mirrorFullLpsToAnalytics(
  currentAnalytics: any,
  lps: any[],
  deletedSet?: Set<string>
): any {
  const baseAnalytics =
    currentAnalytics && typeof currentAnalytics === "object" ? { ...currentAnalytics } : {};
  const existingConfigs =
    baseAnalytics.configsById && typeof baseAnalytics.configsById === "object"
      ? { ...baseAnalytics.configsById }
      : {};

  if (deletedSet && deletedSet.size > 0) {
    for (const key of Object.keys(existingConfigs)) {
      const item = existingConfigs[key];
      if (
        deletedSet.has(key) ||
        (item?.id && deletedSet.has(String(item.id))) ||
        (item?.slug && deletedSet.has(String(item.slug)))
      ) {
        delete existingConfigs[key];
      }
    }
  }

  for (const lp of lps || []) {
    if (!lp || !lp.id || !hasFullLpContentCloud(lp)) continue;
    if (deletedSet && (deletedSet.has(String(lp.id)) || (lp.slug && deletedSet.has(String(lp.slug))))) {
      continue;
    }
    const cleanSnapshot = { ...lp };
    delete (cleanSnapshot as any)._serverFetchedAt;
    delete (cleanSnapshot as any)._embeddedSurvey;
    delete (cleanSnapshot as any)._embeddedCompany;
    existingConfigs[String(lp.id)] = cleanSnapshot;
  }

  return {
    ...baseAnalytics,
    configsById: existingConfigs,
  };
}

export interface CloudDatabase {
  leads: any[];
  leads_landing_pages: any[];
  landingPages: LandingPage[];
  surveys: Survey[];
  surveyResponses: SurveyResponse[];
  tasks: any[];
  products: any[];
  pipelines: any[];
  historico_pipeline: any[];
  playbooks: any[];
  objections: any[];
  automations: any[];
  handoffRules: any[];
  stageWorkflows: Record<string, any> | any[];
  marketingInvestments: any[];
  users: any[];
  company: any;
  aiConfig: any;
  visibility: any;
  slaThresholds: { alerta: number; critico: number; vencido: number };
  leadRoutingConfig: LeadRoutingConfig;
  rolePermissions: Record<string, string[]>;
  roleModulePermissions: Record<string, string[]>;
  userModulePermissions: Record<string, { enabled: boolean; modules: string[] }>;
  workingDays: number[];
  holidays: string[];
  funnelTypes: string[];
  deletedLpIds: string[];
  activePreviewPage: any | null;
  lpAnalytics: Record<string, any>;
  automationLogs: any[];
  brandIdentity: any | null;
  agendaEvents: any[];
  agendaSchedules: any[];
  agendaBlocks: any[];
  agendaBookings: any[];
  agendaFormFields: any[];
  agendaFormResponses: any[];
  agendaWaitlist: any[];
  agendaCustomItems: any[];
  agendaGoals: any[];
  agendaCrm?: any[];
  agendaHistoricoCrm?: any[];
  agendaNotificacoes?: any[];
  agendaTarefas?: any[];
  agendaConfig?: any[];
  agendaUsuarios?: any[];
  driveShards?: Array<{
    id: string;
    name: string;
    gasUrl: string;
    apiToken?: string;
    ownerEmail?: string;
    notes?: string;
    enabled: boolean;
    lastPingAt?: string;
    lastStatus?: "ok" | "error";
    lastMessage?: string;
    createdAt: string;
    updatedAt: string;
  }>;
  skipStarterSeeds?: boolean;
  systemResetZero?: boolean;
  demosDeleted?: boolean;
  resetAt?: string;
  revision: number;
  ultimoBackup?: string;
  versao?: string;
}

export interface CloudSyncStatus {
  bootstrapping: boolean;
  loadedFromCloud: boolean;
  syncing: boolean;
  pendingWrite: boolean;
  dirtyRevision: number;
  lastSyncTimestamp: number | null;
  lastPushTimestamp: number | null;
  lastError: string | null;
  connected: boolean;
  webappUrl: string;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
}


const LEGACY_BUSINESS_STORAGE_KEYS = [
  "salead_database_root",
  "salead_system_checkpoints_history",
  "salead_registered_users",
  "salead_initial_checkpoint_created",
  "app_drive_config",
  "active_preview_page",
  "comet_deleted_lp_ids",
  "comet_lp_seed_initialized",
  "comet_working_days",
  "comet_holidays",
  "comet_funnel_types",
  "comet_role_permissions",
  "comet_role_stage_permissions",
  "comet_role_module_permissions",
  "comet_user_module_permissions",
  "comet_visibility_settings",
  "comet_sla_thresholds",
  "comet_ai_config",
  "comet_ai_settings",
  "comet_company_settings",
  "comet_lead_routing_config",
  "comet_inbound_leads_queue",
  "comet_automation_logs",
  "comet_google_calendar_token",
  "people_cro_leads_v1",
  "people_cro_landing_pages_v1",
  "app:lps:v1",
  "salead_brand_identity",
];

const LEGACY_BUSINESS_PREFIXES = [
  "comet_local_",
  "comet_crm_",
  "comet_lp_",
  "lp_analytics_",
  "salead_lp_",
];

const PRESERVED_SESSION_UI_KEYS = new Set([
  "comet_theme",
  "agenda_public_theme",
  "salead_agenda_cleared_by_user",
  "sidebar_pinned",
  "comet_local_session",
  "comet_user_email",
]);

let legacyPurged = false;

export function purgeLegacyBusinessLocalStorage(): void {
  if (typeof window === "undefined" || legacyPurged) return;
  legacyPurged = true;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || PRESERVED_SESSION_UI_KEYS.has(key)) continue;

      if (
        LEGACY_BUSINESS_STORAGE_KEYS.includes(key) ||
        LEGACY_BUSINESS_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {}
    });
  } catch {}
}

function createInitialCloudDatabase(): CloudDatabase {
  return {
    leads: [],
    leads_landing_pages: [],
    landingPages: [],
    surveys: [],
    surveyResponses: [],
    tasks: [],
    products: [],
    pipelines: JSON.parse(JSON.stringify(DEFAULT_PIPELINES)),
    historico_pipeline: [],
    playbooks: [],
    objections: [],
    automations: [],
    handoffRules: [],
    stageWorkflows: {},
    marketingInvestments: [],
    users: [],
    company: {
      id: "00000000-0000-0000-0000-000000000000",
      name: "Minha Empresa",
    },
    aiConfig: null,
    visibility: JSON.parse(JSON.stringify(DEFAULT_VISIBILITY)),
    slaThresholds: { alerta: 24, critico: 48, vencido: 72 },
    leadRoutingConfig: { ...DEFAULT_LEAD_ROUTING_CONFIG },
    rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
    roleModulePermissions: { ...DEFAULT_ROLE_MODULES },
    userModulePermissions: {},
    workingDays: [1, 2, 3, 4, 5],
    holidays: [],
    funnelTypes: ["Voucher", "Ebook", "Webinar", "Diagnóstico"],
    deletedLpIds: [],
    activePreviewPage: null,
    lpAnalytics: {},
    automationLogs: [],
    brandIdentity: null,
    agendaEvents: [],
    agendaSchedules: [],
    agendaBlocks: [],
    agendaBookings: [],
    agendaFormFields: [],
    agendaFormResponses: [],
    agendaWaitlist: [],
    agendaCustomItems: [],
    agendaGoals: [],
    agendaCrm: [],
    agendaHistoricoCrm: [],
    agendaNotificacoes: [],
    agendaTarefas: [],
    agendaConfig: [],
    agendaUsuarios: [],
    driveShards: [],
    skipStarterSeeds: true,
    systemResetZero: true,
    revision: 0,
    versao: "4.0-InboxBatchEngine",
  };
}

function mergeLandingPageLists(
  remoteList: any[],
  currentList: any[],
  deletedSet: Set<string>
): LandingPage[] {
  const isDeleted = (lp: any) => {
    if (!lp || isCorruptedLeadAsLp(lp)) return true;
    if (lp.id && deletedSet.has(String(lp.id))) return true;
    if (lp.slug && deletedSet.has(String(lp.slug))) return true;
    return false;
  };

  const currentMap = new Map<string, any>();
  for (const item of currentList || []) {
    if (!item || isDeleted(item)) continue;
    const key = item.id || item.slug;
    if (key) currentMap.set(String(key), item);
  }

  const out: LandingPage[] = [];
  const seen = new Set<string>();

  for (const rawRemote of remoteList || []) {
    if (!rawRemote || isDeleted(rawRemote)) continue;
    const parsedConfig = parseMultiColumnConfigJsonCloud(rawRemote);

    const remoteId =
      rawRemote.id || parsedConfig.id || parsedConfig.client_id || rawRemote.slug;
    const key = String(remoteId || rawRemote.slug || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const existing = currentMap.get(key) || (rawRemote.slug ? currentMap.get(String(rawRemote.slug)) : null);

    const assembledRemote = { ...parsedConfig, ...rawRemote };
    const existingTime = getLpTimestampMs(existing);
    const remoteTime = Math.max(getLpTimestampMs(rawRemote), getLpTimestampMs(parsedConfig));
    const existingHasFullHero = hasFullLpContentCloud(existing);
    const remoteHasFullHero = hasFullLpContentCloud(assembledRemote);

    const remoteHeroModel =
      rawRemote.heroModel ||
      rawRemote.hero?.model ||
      parsedConfig.heroModel ||
      parsedConfig.hero?.model ||
      rawRemote.hero_model;

    const existingHeroModel =
      existing?.heroModel || existing?.hero?.model || existing?.hero_model;

    // Nunca rebaixa uma LP completa em RAM para uma linha resumo sem hero!
    const preferExisting = Boolean(
      existing &&
        ((existingHasFullHero && !remoteHasFullHero) ||
          existingTime > remoteTime ||
          (existingTime === remoteTime &&
            existingHeroModel &&
            existingHeroModel !== "split_image" &&
            (!remoteHeroModel || remoteHeroModel === "split_image")))
    );

    const chosenHeroModel = preferExisting
      ? (existingHeroModel || remoteHeroModel || "split_image")
      : (remoteHeroModel || existingHeroModel || "split_image");

    const mergedHero =
      rawRemote.hero || parsedConfig.hero || existing?.hero
        ? {
            ...(preferExisting ? parsedConfig.hero || {} : existing?.hero || {}),
            ...(preferExisting ? rawRemote.hero || {} : parsedConfig.hero || {}),
            ...(preferExisting ? existing?.hero || {} : rawRemote.hero || {}),
            model: chosenHeroModel,
          }
        : undefined;

    const primary = preferExisting ? existing : assembledRemote;
    const secondary = preferExisting ? assembledRemote : (existing || {});

    out.push({
      ...secondary,
      ...primary,
      id: remoteId,
      heroModel: chosenHeroModel,
      hero_model: chosenHeroModel,
      hero: mergedHero,
      quiz: primary.quiz || secondary.quiz,
      bentoGrid: primary.bentoGrid || secondary.bentoGrid,
      testimonials: primary.testimonials || secondary.testimonials,
      formSection: primary.formSection || secondary.formSection,
      photoGrid: primary.photoGrid || secondary.photoGrid,
      visibility: primary.visibility || secondary.visibility,
      sectionOrder: primary.sectionOrder || secondary.sectionOrder,
      customElementStyles: primary.customElementStyles || secondary.customElementStyles,
      floatingImages: primary.floatingImages || secondary.floatingImages,
      faq: primary.faq || secondary.faq,
      visits: Math.max(Number(rawRemote.visits || 0), Number(existing?.visits || 0)),
      leads: Math.max(Number(rawRemote.leads || 0), Number(existing?.leads || 0)),
    });
  }

  return out;
}

class CloudStorageService {
  private db: CloudDatabase = createInitialCloudDatabase();
  private status: CloudSyncStatus = {
    bootstrapping: false,
    loadedFromCloud: false,
    syncing: false,
    pendingWrite: false,
    dirtyRevision: 0,
    lastSyncTimestamp: null,
    lastPushTimestamp: null,
    lastError: null,
    connected: false,
    webappUrl: getGlobalGasConfig().WEBAPP_URL,
    spreadsheetUrl: getGlobalGasConfig().SPREADSHEET_URL,
    spreadsheetName: getGlobalGasConfig().SPREADSHEET_NAME,
  };

  private listeners = new Set<() => void>();
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private lpSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private bootstrapPromise: Promise<CloudDatabase> | null = null;
  private publicLpInflight = new Map<string, Promise<LandingPage | null>>();
  private isPushing = false;
  private isPulling = false;
  private realtimeStarted = false;
  private bcChannel: BroadcastChannel | null = null;

  getState(): CloudDatabase {
    return this.db;
  }

  getStatus(): CloudSyncStatus {
    return { ...this.status };
  }

  getSnapshot(): { db: CloudDatabase; status: CloudSyncStatus } {
    return { db: this.db, status: { ...this.status } };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(broadcast = false): void {
    saveLocalDatabaseRoot(this.db);
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {}
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("salead_database_root_updated"));
      if (broadcast && this.bcChannel) {
        try {
          this.bcChannel.postMessage({
            type: "CLOUD_INVALIDATE",
            revision: this.db.revision,
            timestamp: Date.now(),
          });
        } catch {}
      }
      this.scheduleIntegrationsSync();
    }
  }

  private integrationsSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private isSyncingIntegrations = false;

  private scheduleIntegrationsSync(): void {
    if (typeof window === "undefined") return;
    if (this.integrationsSyncTimer) clearTimeout(this.integrationsSyncTimer);
    this.integrationsSyncTimer = setTimeout(() => {
      void this.syncIntegrationsLeadsToServer();
    }, 1200);
  }

  async syncIntegrationsLeadsToServer(): Promise<void> {
    if (typeof window === "undefined" || this.isSyncingIntegrations) return;
    if (!Array.isArray(this.db.leads)) return;
    this.isSyncingIntegrations = true;
    try {
      const resp = await fetch("/api/integrations/leads-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leads: this.db.leads }),
      });
      if (!resp.ok) return;
      const json = await resp.json();
      const inbound: any[] = Array.isArray(json?.inboundInbox) ? json.inboundInbox : [];
      if (inbound.length > 0) {
        const ackIds: string[] = [];
        this.mutate((draft) => {
          const list: any[] = Array.isArray(draft.leads) ? [...draft.leads] : [];
          for (const item of inbound) {
            if (!item || !item.inboxId || !item.payload) continue;
            ackIds.push(String(item.inboxId));
            if (item.kind === "create_lead") {
              const p = item.payload;
              const pEmail = String(p.email || "").trim().toLowerCase();
              const pPhone = String(p.whatsapp || "").replace(/\D/g, "");
              let idx = list.findIndex((l) => l && l.id === p.id);
              if (idx < 0 && pEmail) {
                idx = list.findIndex((l) => String(l?.email || "").trim().toLowerCase() === pEmail);
              }
              if (idx < 0 && pPhone.length >= 10) {
                idx = list.findIndex((l) => {
                  const sp = String(l?.whatsapp || "").replace(/\D/g, "");
                  return sp.length >= 10 && sp.slice(-9) === pPhone.slice(-9);
                });
              }
              if (idx >= 0) {
                list[idx] = {
                  ...list[idx],
                  ...p,
                  id: list[idx].id,
                  source: list[idx].source || p.source,
                  tags: Array.from(new Set([...(list[idx].tags || []), ...(p.tags || [])])),
                };
              } else {
                list.unshift(p);
              }
            } else if (item.kind === "update_stage") {
              const idx = list.findIndex((l) => l && l.id === item.payload.id);
              if (idx >= 0 && item.payload.stage) {
                list[idx] = {
                  ...list[idx],
                  stage: item.payload.stage,
                  dataMovimentacao: item.payload.updatedAt || new Date().toISOString(),
                };
              }
            }
          }
          draft.leads = list;
        });
        if (ackIds.length > 0) {
          await fetch("/api/integrations/inbox/ack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ inboxIds: ackIds }),
          }).catch(() => {});
        }
      }
    } catch {
      // Silencioso para não interromper UX
    } finally {
      this.isSyncingIntegrations = false;
    }
  }

  private hydrateFromRemote(
    raw: any,
    options: { authoritative?: boolean } = {}
  ): void {
    if (!raw || typeof raw !== "object") return;
    const payload = raw.data && typeof raw.data === "object" && !Array.isArray(raw.leads)
      ? raw.data
      : raw;
    const authoritative = options.authoritative === true;

    const deletedSet = authoritative
      ? new Set<string>(
          Array.isArray(payload.deletedLpIds)
            ? payload.deletedLpIds.map(String)
            : []
        )
      : new Set<string>(
          Array.isArray(payload.deletedLpIds)
            ? payload.deletedLpIds.map(String)
            : this.db.deletedLpIds.map(String)
        );

    const rawRemoteLps = Array.isArray(payload.landingPages)
      ? payload.landingPages
      : Array.isArray(payload.landing_pages)
      ? payload.landing_pages
      : [];

    // Reconcilia activePreviewPage, lpConfigs e lpAnalytics.configsById (proteção contra GAS legado < v3.2)
    const extraFullCandidates: any[] = [];
    if (payload.activePreviewPage && typeof payload.activePreviewPage === "object") {
      extraFullCandidates.push(payload.activePreviewPage);
    }
    if (payload.landingPage && typeof payload.landingPage === "object") {
      extraFullCandidates.push(payload.landingPage);
    }
    if (payload.lpConfigs && typeof payload.lpConfigs === "object") {
      extraFullCandidates.push(...Object.values(payload.lpConfigs).filter((v) => v && typeof v === "object"));
    }
    if (payload.lpAnalytics?.configsById && typeof payload.lpAnalytics.configsById === "object") {
      extraFullCandidates.push(...Object.values(payload.lpAnalytics.configsById).filter((v) => v && typeof v === "object"));
    }

    const remoteLps = rawRemoteLps.map((item: any) => {
      if (!item || typeof item !== "object") return item;
      const itemFull = hasFullLpContentCloud(item);
      const itemTs = getLpTimestampMs(item);
      let enriched = item;
      for (const extra of extraFullCandidates) {
        const sameId =
          (item.id && extra.id && String(item.id) === String(extra.id)) ||
          (item.slug && extra.slug && String(item.slug) === String(extra.slug));
        if (!sameId) continue;
        const extraFull = hasFullLpContentCloud(extra);
        const extraTs = getLpTimestampMs(extra);
        if ((extraFull && !itemFull) || (extraFull === itemFull && extraTs > itemTs)) {
          enriched = {
            ...item,
            ...extra,
            visits: Math.max(Number(item.visits || 0), Number(extra.visits || 0)),
            leads: Math.max(Number(item.leads || 0), Number(extra.leads || 0)),
            status: item.status || extra.status || "Ativa",
          };
        }
      }
      return enriched;
    });

    const remoteSurveys = Array.isArray(payload.surveys) ? payload.surveys : null;
    const mergedSurveysMap = new Map<string, Survey>();
    if (remoteSurveys) {
      for (const s of remoteSurveys) {
        if (s && s.id) {
          const prev = mergedSurveysMap.get(s.id);
          mergedSurveysMap.set(s.id, {
            ...(prev || {}),
            ...s,
            questions:
              Array.isArray(s.questions) && s.questions.length > 0
                ? s.questions
                : prev?.questions || [],
          });
        }
      }
    }

    const mergedLandingPages =
      remoteLps.length > 0
        ? mergeLandingPageLists(remoteLps, this.db.landingPages, deletedSet)
        : Array.isArray(payload.landingPages)
        ? []
        : this.db.landingPages;

    const mergedLpIds = new Set(
      mergedLandingPages.flatMap((p) =>
        [p?.id ? String(p.id) : "", p?.slug ? String(p.slug) : ""].filter(Boolean)
      )
    );

    const incomingActive = payload.activePreviewPage;
    const currentActive = this.db.activePreviewPage;
    const currentActiveStillValid =
      !authoritative &&
      currentActive &&
      !deletedSet.has(String(currentActive.id || "")) &&
      (!Array.isArray(payload.landingPages) ||
        mergedLpIds.has(String(currentActive.id || "")) ||
        (currentActive.slug && mergedLpIds.has(String(currentActive.slug))));

    const nextActivePreviewPage =
      incomingActive &&
      !deletedSet.has(String(incomingActive.id || "")) &&
      hasFullLpContentCloud(incomingActive) &&
      (!Array.isArray(payload.landingPages) ||
        mergedLpIds.has(String(incomingActive.id || "")) ||
        (incomingActive.slug && mergedLpIds.has(String(incomingActive.slug)))) &&
      (!currentActiveStillValid ||
        getLpTimestampMs(incomingActive) >= getLpTimestampMs(currentActive))
        ? incomingActive
        : currentActiveStillValid
        ? currentActive
        : null;

    const nextLpAnalytics = mirrorFullLpsToAnalytics(
      authoritative
        ? { ...(payload.lpAnalytics || {}), configsById: {} }
        : { ...(this.db.lpAnalytics || {}), ...(payload.lpAnalytics || {}) },
      [...mergedLandingPages, ...(nextActivePreviewPage ? [nextActivePreviewPage] : [])],
      deletedSet
    );

    this.db = {
      ...this.db,
      leads: Array.isArray(payload.leads) ? payload.leads : this.db.leads,
      leads_landing_pages: Array.isArray(payload.leads_landing_pages)
        ? payload.leads_landing_pages
        : authoritative
        ? []
        : this.db.leads_landing_pages,
      landingPages: mergedLandingPages,
      activePreviewPage: nextActivePreviewPage,
      surveys: remoteSurveys ? Array.from(mergedSurveysMap.values()) : this.db.surveys,
      surveyResponses: Array.isArray(payload.surveyResponses)
        ? payload.surveyResponses
        : Array.isArray(payload.survey_responses)
        ? payload.survey_responses
        : this.db.surveyResponses,
      tasks: Array.isArray(payload.tasks) ? payload.tasks : this.db.tasks,
      products: Array.isArray(payload.products) ? payload.products : this.db.products,
      pipelines:
        Array.isArray(payload.pipelines) && payload.pipelines.length > 0
          ? payload.pipelines
          : this.db.pipelines,
      historico_pipeline: Array.isArray(payload.historico_pipeline)
        ? payload.historico_pipeline
        : Array.isArray(payload.pipelineHistory)
        ? payload.pipelineHistory
        : this.db.historico_pipeline,
      playbooks: Array.isArray(payload.playbooks)
        ? payload.playbooks
        : this.db.playbooks,
      objections: Array.isArray(payload.objections)
        ? payload.objections
        : this.db.objections,
      automations: Array.isArray(payload.automations)
        ? payload.automations
        : this.db.automations,
      handoffRules: Array.isArray(payload.handoffRules)
        ? payload.handoffRules
        : Array.isArray(payload.handoff_rules)
        ? payload.handoff_rules
        : this.db.handoffRules,
      stageWorkflows:
        payload.stageWorkflows || payload.stage_workflows || this.db.stageWorkflows,
      marketingInvestments: Array.isArray(payload.marketingInvestments)
        ? payload.marketingInvestments
        : Array.isArray(payload.marketing_investments)
        ? payload.marketing_investments
        : this.db.marketingInvestments,
      users: Array.isArray(payload.users) ? payload.users : this.db.users,
      company: payload.company || this.db.company,
      aiConfig: payload.aiConfig || payload.ai_config || this.db.aiConfig,
      visibility: payload.visibility || this.db.visibility,
      slaThresholds: payload.slaThresholds || this.db.slaThresholds,
      leadRoutingConfig: payload.leadRoutingConfig || this.db.leadRoutingConfig,
      rolePermissions: payload.rolePermissions || this.db.rolePermissions,
      roleModulePermissions:
        payload.roleModulePermissions || this.db.roleModulePermissions,
      userModulePermissions:
        payload.userModulePermissions || this.db.userModulePermissions,
      workingDays: Array.isArray(payload.workingDays)
        ? payload.workingDays
        : this.db.workingDays,
      holidays: Array.isArray(payload.holidays) ? payload.holidays : this.db.holidays,
      funnelTypes:
        Array.isArray(payload.funnelTypes) && payload.funnelTypes.length > 0
          ? payload.funnelTypes
          : this.db.funnelTypes,
      deletedLpIds: Array.from(deletedSet),
      lpAnalytics: nextLpAnalytics,
      automationLogs: Array.isArray(payload.automationLogs)
        ? payload.automationLogs
        : this.db.automationLogs,
      brandIdentity: payload.brandIdentity || this.db.brandIdentity,
      agendaEvents: Array.isArray(payload.agendaEvents)
        ? payload.agendaEvents
        : Array.isArray(payload.eventos)
        ? payload.eventos
        : this.db.agendaEvents,
      agendaSchedules: Array.isArray(payload.agendaSchedules)
        ? payload.agendaSchedules
        : Array.isArray(payload.horarios)
        ? payload.horarios
        : this.db.agendaSchedules,
      agendaBlocks: Array.isArray(payload.agendaBlocks)
        ? payload.agendaBlocks
        : Array.isArray(payload.bloqueios)
        ? payload.bloqueios
        : this.db.agendaBlocks,
      agendaBookings: Array.isArray(payload.agendaBookings)
        ? payload.agendaBookings
        : Array.isArray(payload.agendamentos)
        ? payload.agendamentos
        : this.db.agendaBookings,
      agendaFormFields: Array.isArray(payload.agendaFormFields)
        ? payload.agendaFormFields
        : Array.isArray(payload.campos_formulario)
        ? payload.campos_formulario
        : this.db.agendaFormFields,
      agendaFormResponses: Array.isArray(payload.agendaFormResponses)
        ? payload.agendaFormResponses
        : Array.isArray(payload.respostas)
        ? payload.respostas
        : this.db.agendaFormResponses,
      agendaWaitlist: Array.isArray(payload.agendaWaitlist)
        ? payload.agendaWaitlist
        : Array.isArray(payload.lista_espera)
        ? payload.lista_espera
        : this.db.agendaWaitlist,
      agendaCustomItems: Array.isArray(payload.agendaCustomItems)
        ? payload.agendaCustomItems
        : this.db.agendaCustomItems,
      agendaGoals: Array.isArray(payload.agendaGoals)
        ? payload.agendaGoals
        : Array.isArray(payload.metas)
        ? payload.metas
        : this.db.agendaGoals,
      agendaCrm: Array.isArray(payload.agendaCrm)
        ? payload.agendaCrm
        : Array.isArray(payload.crm)
        ? payload.crm
        : (this.db.agendaCrm || []),
      agendaHistoricoCrm: Array.isArray(payload.agendaHistoricoCrm)
        ? payload.agendaHistoricoCrm
        : Array.isArray(payload.historico_crm)
        ? payload.historico_crm
        : (this.db.agendaHistoricoCrm || []),
      agendaNotificacoes: Array.isArray(payload.agendaNotificacoes)
        ? payload.agendaNotificacoes
        : Array.isArray(payload.notificacoes)
        ? payload.notificacoes
        : (this.db.agendaNotificacoes || []),
      agendaTarefas: Array.isArray(payload.agendaTarefas)
        ? payload.agendaTarefas
        : Array.isArray(payload.tarefas)
        ? payload.tarefas
        : (this.db.agendaTarefas || []),
      agendaConfig: Array.isArray(payload.agendaConfig)
        ? payload.agendaConfig
        : Array.isArray(payload.config)
        ? payload.config
        : (this.db.agendaConfig || []),
      agendaUsuarios: Array.isArray(payload.agendaUsuarios)
        ? payload.agendaUsuarios
        : (this.db.agendaUsuarios || []),
      driveShards: Array.isArray(payload.driveShards)
        ? payload.driveShards
        : (this.db.driveShards || []),
      skipStarterSeeds:
        payload.skipStarterSeeds !== undefined
          ? Boolean(payload.skipStarterSeeds)
          : true,
      systemResetZero:
        payload.systemResetZero !== undefined
          ? Boolean(payload.systemResetZero)
          : Boolean(this.db.systemResetZero),
      demosDeleted:
        payload.demosDeleted !== undefined
          ? Boolean(payload.demosDeleted)
          : Boolean(this.db.demosDeleted),
      resetAt: payload.resetAt !== undefined ? payload.resetAt : this.db.resetAt,
      revision: Number(payload.revision) || this.db.revision,
      ultimoBackup: payload.ultimoBackup || this.db.ultimoBackup,
      versao: payload.versao || "4.0-InboxBatchEngine",
    };

    // Auto-correção de horários legados cujos dias_aplicaveis ficaram desconectados de dias_semana do evento
    if (Array.isArray(this.db.agendaSchedules) && this.db.agendaSchedules.length > 0) {
      const eventMap = new Map<string, any>();
      for (const ev of this.db.agendaEvents || []) {
        if (ev?.id_evento) eventMap.set(ev.id_evento, ev);
      }
      this.db.agendaSchedules = this.db.agendaSchedules.map((sch: any) => {
        if (!sch || !sch.id_evento) return sch;
        const parent = eventMap.get(sch.id_evento);
        if (!parent) return sch;
        const evDays = normalizeWeekdayList(parent.dias_semana);
        if (evDays.length === 0) return sch;
        const schDays = normalizeWeekdayList(sch.dias_aplicaveis);
        if (schDays.length === 0 || !schDays.some((d) => evDays.includes(d))) {
          return { ...sch, dias_aplicaveis: evDays };
        }
        return sch;
      });
    }

    saveLocalDatabaseRoot(this.db);
    processExpiredNoShowTransitions(this.db);
    if (Array.isArray(payload.agendaEvents) && !this.status.pendingWrite) {
      this.syncAgendaToServer().catch(() => {});
    }
    this.scheduleIntegrationsSync();
  }

  async syncAgendaToServer(): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      await fetch("/api/agenda/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agendaEvents: this.db.agendaEvents || [],
          agendaSchedules: this.db.agendaSchedules || [],
          agendaBlocks: this.db.agendaBlocks || [],
          agendaBookings: this.db.agendaBookings || [],
          agendaFormFields: this.db.agendaFormFields || [],
          agendaFormResponses: this.db.agendaFormResponses || [],
          agendaWaitlist: this.db.agendaWaitlist || [],
          agendaCustomItems: this.db.agendaCustomItems || [],
          agendaGoals: this.db.agendaGoals || [],
          agendaCrm: this.db.agendaCrm || [],
          agendaHistoricoCrm: this.db.agendaHistoricoCrm || [],
          agendaNotificacoes: this.db.agendaNotificacoes || [],
          agendaTarefas: this.db.agendaTarefas || [],
          agendaConfig: this.db.agendaConfig || [],
          agendaUsuarios: this.db.agendaUsuarios || [],
          company: this.db.company,
          products: this.db.products,
        }),
      });
    } catch {}
  }

  async fetchPublicAgendaFromServer(slug?: string): Promise<any | null> {
    if (typeof window === "undefined") return null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const endpoint = slug
        ? `/api/public/agenda/${encodeURIComponent(slug)}?t=${Date.now()}`
        : `/api/public/agenda?t=${Date.now()}`;
      const res = await fetch(endpoint, {
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      if (!json || typeof json !== "object") return null;
      const eventsList = Array.isArray(json.agendaEvents) ? json.agendaEvents : [];
      if (eventsList.length > 0 && !this.status.pendingWrite && !this.isPushing) {
        const healedSchedules = (Array.isArray(json.agendaSchedules) ? json.agendaSchedules : []).map((sch: any) => {
          const parent = eventsList.find((e: any) => e?.id_evento === sch?.id_evento);
          if (!parent) return sch;
          const evDays = normalizeWeekdayList(parent.dias_semana);
          if (evDays.length === 0) return sch;
          const schDays = normalizeWeekdayList(sch?.dias_aplicaveis);
          if (schDays.length === 0 || !schDays.some((d) => evDays.includes(d))) {
            return { ...sch, dias_aplicaveis: evDays };
          }
          return sch;
        });

        // Mescla eventos e metadados do cache rápido sem sobrescrever estado mais novo do Drive já carregado
        const existingEvents = Array.isArray(this.db.agendaEvents) ? this.db.agendaEvents : [];
        const mergedEventsMap = new Map<string, any>();
        for (const ev of this.status.loadedFromCloud ? existingEvents : []) {
          if (ev?.id_evento) mergedEventsMap.set(ev.id_evento, ev);
        }
        for (const ev of eventsList) {
          if (!ev?.id_evento) continue;
          const prev = mergedEventsMap.get(ev.id_evento);
          const prevTs = prev?.atualizado_em ? new Date(prev.atualizado_em).getTime() : 0;
          const nextTs = ev?.atualizado_em ? new Date(ev.atualizado_em).getTime() : 0;
          if (!prev || nextTs >= prevTs) {
            mergedEventsMap.set(ev.id_evento, ev);
          }
        }
        const mergedEvents = Array.from(mergedEventsMap.values());

        this.db = {
          ...this.db,
          agendaEvents: mergedEvents.length > 0 ? mergedEvents : this.db.agendaEvents,
          agendaSchedules:
            healedSchedules.length > 0 || !this.status.loadedFromCloud
              ? healedSchedules
              : this.db.agendaSchedules,
          agendaBlocks:
            Array.isArray(json.agendaBlocks) && (!this.status.loadedFromCloud || json.agendaBlocks.length > 0)
              ? json.agendaBlocks
              : this.db.agendaBlocks,
          agendaBookings:
            Array.isArray(json.agendaBookings) && (!this.status.loadedFromCloud || json.agendaBookings.length > 0)
              ? json.agendaBookings
              : this.db.agendaBookings,
          agendaFormFields:
            Array.isArray(json.agendaFormFields) && (!this.status.loadedFromCloud || json.agendaFormFields.length > 0)
              ? json.agendaFormFields
              : this.db.agendaFormFields,
          agendaFormResponses:
            Array.isArray(json.agendaFormResponses) && (!this.status.loadedFromCloud || json.agendaFormResponses.length > 0)
              ? json.agendaFormResponses
              : this.db.agendaFormResponses,
          agendaWaitlist:
            Array.isArray(json.agendaWaitlist) && (!this.status.loadedFromCloud || json.agendaWaitlist.length > 0)
              ? json.agendaWaitlist
              : this.db.agendaWaitlist,
          agendaCustomItems:
            Array.isArray(json.agendaCustomItems) && (!this.status.loadedFromCloud || json.agendaCustomItems.length > 0)
              ? json.agendaCustomItems
              : this.db.agendaCustomItems,
          agendaGoals:
            Array.isArray(json.agendaGoals) && (!this.status.loadedFromCloud || json.agendaGoals.length > 0)
              ? json.agendaGoals
              : this.db.agendaGoals,
          agendaCrm:
            Array.isArray(json.agendaCrm) && (!this.status.loadedFromCloud || json.agendaCrm.length > 0)
              ? json.agendaCrm
              : (this.db.agendaCrm || []),
          agendaHistoricoCrm:
            Array.isArray(json.agendaHistoricoCrm) && (!this.status.loadedFromCloud || json.agendaHistoricoCrm.length > 0)
              ? json.agendaHistoricoCrm
              : (this.db.agendaHistoricoCrm || []),
          agendaNotificacoes:
            Array.isArray(json.agendaNotificacoes) && (!this.status.loadedFromCloud || json.agendaNotificacoes.length > 0)
              ? json.agendaNotificacoes
              : (this.db.agendaNotificacoes || []),
          agendaTarefas:
            Array.isArray(json.agendaTarefas) && (!this.status.loadedFromCloud || json.agendaTarefas.length > 0)
              ? json.agendaTarefas
              : (this.db.agendaTarefas || []),
          agendaConfig:
            Array.isArray(json.agendaConfig) && (!this.status.loadedFromCloud || json.agendaConfig.length > 0)
              ? json.agendaConfig
              : (this.db.agendaConfig || []),
          agendaUsuarios:
            Array.isArray(json.agendaUsuarios) && (!this.status.loadedFromCloud || json.agendaUsuarios.length > 0)
              ? json.agendaUsuarios
              : (this.db.agendaUsuarios || []),
          company: json.company || this.db.company,
          products:
            Array.isArray(json.products) && json.products.length > 0
              ? json.products
              : this.db.products,
        };
        processExpiredNoShowTransitions(this.db);
        this.emit(false);
      }
      return json;
    } catch {
      return null;
    }
  }

  async bootstrap(forceNoCache = false): Promise<CloudDatabase> {
    if (this.bootstrapPromise && !forceNoCache) return this.bootstrapPromise;

    this.bootstrapPromise = (async () => {
      purgeLegacyBusinessLocalStorage();
      this.status.bootstrapping = true;
      this.status.lastError = null;
      this.emit(false);

      try {
        // Aquecimento instantâneo via servidor Node para páginas públicas (/agendar/:slug)
        const serverWarmPromise = this.fetchPublicAgendaFromServer().catch(() => null);
        const cfg = await initializeSharedDriveConfig();
        const url = cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL;
        this.status.webappUrl = url;
        this.status.connected = !!url;
        this.status.spreadsheetUrl = cfg.spreadsheetUrl;
        this.status.spreadsheetName = cfg.spreadsheetName;

        const [, remoteInitial] = await Promise.all([
          serverWarmPromise,
          url ? fetchFromGoogleDrive<any>(url, forceNoCache).catch(() => null) : Promise.resolve(null),
        ]);

        if (url) {
          let remote = remoteInitial;
          if (!remote) {
            remote = await forceReadSpreadsheetFromDrive<any>(url);
          }
          if (remote && typeof remote === "object") {
            this.hydrateFromRemote(remote);
            this.status.loadedFromCloud = true;
            this.status.lastSyncTimestamp = Date.now();
          }
        }
      } catch (err: any) {
        this.status.lastError =
          err?.message || "Falha ao carregar base de dados na nuvem.";
      } finally {
        this.status.bootstrapping = false;
        this.emit(false);
      }

      return this.db;
    })();

    try {
      return await this.bootstrapPromise;
    } finally {
      this.bootstrapPromise = null;
    }
  }

  async pullNow(forceReadSheets = false, nocache = false): Promise<CloudDatabase | null> {
    if (typeof window === "undefined") return this.db;
    if (this.isPulling || this.isPushing) {
      return null;
    }
    if (!forceReadSheets && this.status.pendingWrite) {
      return null;
    }
    if (
      !forceReadSheets &&
      !nocache &&
      this.status.lastPushTimestamp &&
      Date.now() - this.status.lastPushTimestamp < 3000
    ) {
      return null;
    }

    const cfg = getDriveConfig();
    const url = cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL;
    if (!url) return null;

    if (forceReadSheets) {
      if (this.pushTimer) {
        clearTimeout(this.pushTimer);
        this.pushTimer = null;
      }
      this.status.pendingWrite = false;
    }

    try {
      this.isPulling = true;
      this.status.syncing = true;

      const remote = forceReadSheets
        ? await forceReadSpreadsheetFromDrive<any>(url)
        : await fetchFromGoogleDrive<any>(url, nocache);

      if (remote && typeof remote === "object") {
        // Re-check dirty flag before overwriting RAM (unless explicit forceReadSheets)
        if (forceReadSheets || (!this.status.pendingWrite && !this.isPushing)) {
          this.hydrateFromRemote(remote, { authoritative: forceReadSheets });
          this.status.loadedFromCloud = true;
          this.status.lastSyncTimestamp = Date.now();
          this.status.lastError = null;
          this.emit(false);

          if (forceReadSheets) {
            fetch("/api/drive/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ data: { ...this.db, _replaceMode: true } }),
            }).catch(() => {});
          }
        }
      }
      return this.db;
    } catch (err: any) {
      this.status.lastError = err?.message || "Erro ao sincronizar com a nuvem.";
      return null;
    } finally {
      this.isPulling = false;
      this.status.syncing = false;
      this.emit(false);
    }
  }

  private activePushPromise: Promise<boolean> | null = null;

  async pushNow(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (this.isPushing && this.activePushPromise) {
      await this.activePushPromise.catch(() => false);
      if (!this.status.pendingWrite) return true;
    }

    const cfg = getDriveConfig();
    const url = cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL;
    if (!url) {
      this.status.pendingWrite = false;
      return false;
    }

    const capturedDirtyRevision = this.status.dirtyRevision;
    const run = (async () => {
      try {
        this.isPushing = true;
        this.status.syncing = true;
        this.status.lastError = null;

        const payload = {
          ...this.db,
          revision: (Number(this.db.revision) || 0) + 1,
          ultimoBackup: new Date().toISOString(),
          versao: "3.1-SheetsFirst",
        };
        this.db.revision = payload.revision;
        this.db.ultimoBackup = payload.ultimoBackup;

        await pushToGoogleDrive(url, payload);

        this.status.lastPushTimestamp = Date.now();
        this.status.lastSyncTimestamp = Date.now();
        this.status.loadedFromCloud = true;
        this.status.connected = true;

        if (this.status.dirtyRevision === capturedDirtyRevision) {
          this.status.pendingWrite = false;
        } else {
          this.scheduleSync(200);
        }

        saveDriveConfig(
          {
            syncStatus: "synced",
            lastSyncTimestamp: Date.now(),
          },
          false
        );

        this.emit(true);
        return true;
      } catch (err: any) {
        this.status.pendingWrite = true;
        this.status.lastError =
          err?.message || "Falha ao gravar alterações no Google Drive/Sheets.";
        saveDriveConfig(
          {
            syncStatus: err?.isBusy ? "syncing" : "error",
            lastSyncMessage: this.status.lastError || undefined,
          },
          false
        );
        if (err?.isBusy) {
          this.scheduleSync(1500);
        }
        this.emit(false);
        return false;
      } finally {
        this.isPushing = false;
        this.status.syncing = false;
        this.activePushPromise = null;
        this.emit(false);
      }
    })();

    this.activePushPromise = run;
    return run;
  }

  scheduleSync(delayMs = 180): void {
    if (typeof window === "undefined") return;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      this.pushNow().catch(() => {});
    }, delayMs);
  }

  mutate(
    updater: (draft: CloudDatabase) => void | Partial<CloudDatabase>,
    options: { immediate?: boolean; skipPush?: boolean } = {}
  ): CloudDatabase {
    const draft: CloudDatabase = { ...this.db };
    const result = updater(draft);
    this.db = result && typeof result === "object" ? { ...draft, ...result } : draft;

    this.status.dirtyRevision += 1;
    if (!options.skipPush) {
      this.status.pendingWrite = true;
    }

    this.emit(true);

    if (!options.skipPush) {
      if (options.immediate) {
        if (this.pushTimer) {
          clearTimeout(this.pushTimer);
          this.pushTimer = null;
        }
        this.pushNow().catch(() => {});
      } else {
        this.scheduleSync(160);
      }
    }

    return this.db;
  }

  async mutateAndSync(
    updater: (draft: CloudDatabase) => void | Partial<CloudDatabase>
  ): Promise<{ db: CloudDatabase; synced: boolean; error?: string | null }> {
    const draft: CloudDatabase = { ...this.db };
    const result = updater(draft);
    this.db = result && typeof result === "object" ? { ...draft, ...result } : draft;

    this.status.dirtyRevision += 1;
    this.status.pendingWrite = true;
    if (this.pushTimer) {
      clearTimeout(this.pushTimer);
      this.pushTimer = null;
    }

    this.emit(true);
    const [synced] = await Promise.all([
      this.pushNow(),
      this.syncAgendaToServer().catch(() => {}),
    ]);
    return {
      db: this.db,
      synced,
      error: this.status.lastError,
    };
  }

  async resetSystemToZero(): Promise<{
    checkpointFileName: string;
    spreadsheetBackupName?: string;
    spreadsheetUrl?: string;
    spreadsheetName?: string;
    db: CloudDatabase;
  }> {
    if (this.pushTimer) {
      clearTimeout(this.pushTimer);
      this.pushTimer = null;
    }

    const clientBackup = JSON.parse(JSON.stringify(this.db));
    const resetIso = new Date().toISOString();

    const zeroedDb: CloudDatabase = {
      leads: [],
      leads_landing_pages: [],
      landingPages: [],
      surveys: [],
      surveyResponses: [],
      tasks: [],
      products: [],
      pipelines:
        Array.isArray(this.db.pipelines) && this.db.pipelines.length > 0
          ? JSON.parse(JSON.stringify(this.db.pipelines))
          : JSON.parse(JSON.stringify(DEFAULT_PIPELINES)),
      historico_pipeline: [],
      playbooks: [],
      objections: [],
      automations: [],
      handoffRules: [],
      stageWorkflows: {},
      marketingInvestments: [],
      users: [],
      company: this.db.company || {
        id: "00000000-0000-0000-0000-000000000000",
        name: "Minha Empresa",
      },
      aiConfig: this.db.aiConfig || null,
      visibility:
        this.db.visibility || JSON.parse(JSON.stringify(DEFAULT_VISIBILITY)),
      slaThresholds:
        this.db.slaThresholds || { alerta: 24, critico: 48, vencido: 72 },
      leadRoutingConfig:
        this.db.leadRoutingConfig || { ...DEFAULT_LEAD_ROUTING_CONFIG },
      rolePermissions:
        this.db.rolePermissions || { ...DEFAULT_ROLE_PERMISSIONS },
      roleModulePermissions:
        this.db.roleModulePermissions || { ...DEFAULT_ROLE_MODULES },
      userModulePermissions: this.db.userModulePermissions || {},
      workingDays: Array.isArray(this.db.workingDays)
        ? this.db.workingDays
        : [1, 2, 3, 4, 5],
      holidays: Array.isArray(this.db.holidays) ? this.db.holidays : [],
      funnelTypes:
        Array.isArray(this.db.funnelTypes) && this.db.funnelTypes.length > 0
          ? this.db.funnelTypes
          : ["Voucher", "Ebook", "Webinar", "Diagnóstico"],
      deletedLpIds: [],
      activePreviewPage: null,
      lpAnalytics: {},
      automationLogs: [],
      brandIdentity: null,
      agendaEvents: [],
      agendaSchedules: [],
      agendaBlocks: [],
      agendaBookings: [],
      agendaFormFields: [],
      agendaFormResponses: [],
      agendaWaitlist: [],
      agendaCustomItems: [],
      agendaGoals: [],
      skipStarterSeeds: true,
      systemResetZero: true,
      resetAt: resetIso,
      revision: (Number(this.db.revision) || 0) + 1,
      ultimoBackup: resetIso,
      versao: "3.5-ResetZero",
    };

    let checkpointFileName = `Checkpoint-PreReset-${resetIso.slice(0, 19).replace(/[:T]/g, "-")}.json`;
    let spreadsheetBackupName: string | undefined;
    let spreadsheetUrl: string | undefined = this.status.spreadsheetUrl;
    let spreadsheetName: string | undefined = this.status.spreadsheetName;

    const cfg = getDriveConfig();
    const url = cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL;

    if (url) {
      this.isPushing = true;
      this.status.syncing = true;
      this.status.lastError = null;
      this.emit(false);
      try {
        const driveRes = await resetSystemInDrive(clientBackup, url);
        if (driveRes.checkpointFileName) {
          checkpointFileName = driveRes.checkpointFileName;
        }
        spreadsheetBackupName = driveRes.spreadsheetBackupName;
        if (driveRes.spreadsheetUrl) spreadsheetUrl = driveRes.spreadsheetUrl;
        if (driveRes.spreadsheetName) spreadsheetName = driveRes.spreadsheetName;
        if (driveRes.data && typeof driveRes.data === "object") {
          Object.assign(zeroedDb, {
            ...driveRes.data,
            skipStarterSeeds: true,
            systemResetZero: true,
            resetAt: driveRes.data.resetAt || resetIso,
          });
        }
      } finally {
        this.isPushing = false;
        this.status.syncing = false;
      }
    }

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("salead_agenda_cleared_by_user", "1");
        legacyPurged = false;
        purgeLegacyBusinessLocalStorage();
      } catch {}
      await fetch("/api/system/reset", { method: "POST" }).catch(() => {});
      await fetch("/api/drive/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: { ...zeroedDb, _replaceMode: true } }),
      }).catch(() => {});
    }

    this.db = zeroedDb;
    saveLocalDatabaseRoot(this.db);
    this.status.pendingWrite = false;
    this.status.loadedFromCloud = true;
    this.status.lastPushTimestamp = Date.now();
    this.status.lastSyncTimestamp = Date.now();
    this.status.dirtyRevision += 1;
    if (spreadsheetUrl) this.status.spreadsheetUrl = spreadsheetUrl;
    if (spreadsheetName) this.status.spreadsheetName = spreadsheetName;
    this.emit(true);

    return {
      checkpointFileName,
      spreadsheetBackupName,
      spreadsheetUrl,
      spreadsheetName,
      db: this.db,
    };
  }

  startRealtimeEngine(): void {
    if (typeof window === "undefined" || this.realtimeStarted) return;
    this.realtimeStarted = true;

    try {
      this.bcChannel = new BroadcastChannel("comet_realtime_sync");
      this.bcChannel.onmessage = (ev) => {
        if (ev?.data?.type === "CLOUD_INVALIDATE" && !this.status.pendingWrite) {
          this.pullNow(false).catch(() => {});
        } else {
          this.emit(false);
        }
      };
    } catch {}

    this.bootstrap().catch(() => {});

    this.pollInterval = setInterval(() => {
      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        this.pullNow(false).catch(() => {});
      }
    }, 12000);

    window.addEventListener("focus", () => {
      this.pullNow(false).catch(() => {});
    });

    window.addEventListener("online", () => {
      if (this.status.pendingWrite) {
        this.pushNow().catch(() => {});
      } else {
        this.pullNow(false).catch(() => {});
      }
    });

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          this.pullNow(false).catch(() => {});
        }
      });
    }

    window.addEventListener("salead_drive_config_updated", () => {
      const cfg = getDriveConfig();
      this.status.webappUrl = cfg.webappUrl;
      this.status.connected = !!cfg.webappUrl;
      this.status.spreadsheetUrl = cfg.spreadsheetUrl;
      this.status.spreadsheetName = cfg.spreadsheetName;
      this.pullNow(false).catch(() => {});
    });
  }

  /**
   * Salva 1 única Landing Page de forma ultrarrápida (RAM + /api/pages/preview + SAVE_LANDING_PAGE no Sheets)
   * sem disparar reescrita completa das 8 abas da planilha a cada clique/digitação.
   */
  async saveLandingPageOnly(
    rawLp: any,
    options: { immediate?: boolean } = {}
  ): Promise<{ page: LandingPage; synced: boolean }> {
    const heroModel =
      rawLp?.hero?.model || rawLp?.heroModel || rawLp?.hero_model || "split_image";
    const nowIso = new Date().toISOString();
    const normalized: LandingPage = {
      ...rawLp,
      heroModel,
      hero: rawLp?.hero ? { ...rawLp.hero, model: heroModel } : { model: heroModel },
      updatedAt: nowIso,
      updated_at: nowIso,
    };

    // 1. Atualiza RAM imediatamente
    const list = Array.isArray(this.db.landingPages) ? this.db.landingPages : [];
    const exists = list.some(
      (p: any) =>
        p &&
        (p.id === normalized.id ||
          (normalized.slug && p.slug === normalized.slug))
    );
    const updatedList = exists
      ? list.map((p: any) =>
          p &&
          (p.id === normalized.id ||
            (normalized.slug && p.slug === normalized.slug))
            ? normalized
            : p
        )
      : [normalized, ...list];
    this.db = {
      ...this.db,
      landingPages: updatedList,
      activePreviewPage: normalized,
      lpAnalytics: mirrorFullLpsToAnalytics(
        this.db.lpAnalytics,
        updatedList,
        new Set((this.db.deletedLpIds || []).map(String))
      ),
    };

    this.status.dirtyRevision += 1;
    this.status.pendingWrite = true;
    const capturedDirty = this.status.dirtyRevision;
    this.emit(true);

    // 2. Persiste instantaneamente no cache de preview do servidor e endpoint REST da LP
    // (_skipGasSync evita 3 POSTs simultâneos competindo pelo LockService do Google Apps Script!)
    const serverBody = JSON.stringify({ ...normalized, _skipGasSync: true });
    const serverPreviewSyncPromise =
      typeof window !== "undefined"
        ? Promise.allSettled([
            fetch("/api/pages/preview", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: serverBody,
            }),
            normalized.id
              ? fetch(`/api/landing-pages/${encodeURIComponent(normalized.id)}`, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: serverBody,
                })
              : Promise.resolve(),
          ])
        : Promise.resolve([]);

    const executeSingleSave = async (): Promise<boolean> => {
      try {
        await initializeSharedDriveConfig().catch(() => {});
        this.status.syncing = true;
        this.emit(false);

        const [driveRes] = await Promise.all([
          saveLandingPageToDrive(normalized),
          serverPreviewSyncPromise,
        ]);
        if (driveRes.supported) {
          this.status.lastPushTimestamp = Date.now();
          this.status.lastSyncTimestamp = Date.now();
          this.status.loadedFromCloud = true;
          this.status.connected = true;
          this.status.lastError = null;
          if (this.status.dirtyRevision === capturedDirty) {
            this.status.pendingWrite = false;
          }
          this.emit(true);
          return true;
        }

        if (driveRes.queuedOffline) {
          this.status.lastError = "LP salva na fila offline (IndexedDB) e será enviada ao Inbox/Sheets automaticamente.";
          this.emit(false);
          return false;
        }

        // Fallback caso o Code.gs do usuário ainda seja antigo (< v3.2):
        // Se o banco ainda não foi hidratado da nuvem, hidrata antes de enviar pushNow para não perder outras entidades
        if (!this.status.loadedFromCloud) {
          await this.bootstrap().catch(() => {});
          // Garante que a LP editada continua intacta na RAM após o bootstrap
          const curList = Array.isArray(this.db.landingPages) ? this.db.landingPages : [];
          this.db = {
            ...this.db,
            landingPages: curList.some(
              (p: any) => p && (p.id === normalized.id || (normalized.slug && p.slug === normalized.slug))
            )
              ? curList.map((p: any) =>
                  p && (p.id === normalized.id || (normalized.slug && p.slug === normalized.slug))
                    ? normalized
                    : p
                )
              : [normalized, ...curList],
            activePreviewPage: normalized,
          };
        }
        const pushed = await this.pushNow();
        return pushed;
      } catch (err: any) {
        this.status.lastError = err?.message || "Erro ao salvar Landing Page na nuvem.";
        return false;
      } finally {
        this.status.syncing = false;
        this.emit(false);
      }
    };

    if (options.immediate) {
      if (this.lpSaveTimer) {
        clearTimeout(this.lpSaveTimer);
        this.lpSaveTimer = null;
      }
      const synced = await executeSingleSave();
      return { page: normalized, synced };
    }

    if (this.lpSaveTimer) clearTimeout(this.lpSaveTimer);
    this.lpSaveTimer = setTimeout(() => {
      this.lpSaveTimer = null;
      executeSingleSave().catch(() => {});
    }, 350);

    return { page: normalized, synced: false };
  }

  async fetchPublicLP(
    idOrSlug: string,
    options: { preferSheets?: boolean; bypassCache?: boolean } = {}
  ): Promise<LandingPage | null> {
    if (!idOrSlug) return null;
    const rawTarget = decodeURIComponent(idOrSlug).trim();
    const cleanTarget = rawTarget.toLowerCase();
    const parsedTarget = parseShortLpToken(rawTarget);
    const orderedCandidates = Array.from(
      new Set(
        [
          cleanTarget,
          parsedTarget.isActionSuffix ? parsedTarget.baseTokenWithoutAction.toLowerCase() : "",
          parsedTarget.strippedSlug ? parsedTarget.strippedSlug.toLowerCase() : "",
        ].filter(Boolean)
      )
    );

    const findBestInList = (list: any[]) => {
      for (const cand of orderedCandidates) {
        const matches = (list || []).filter(
          (p) =>
            p &&
            !isCorruptedLeadAsLp(p) &&
            (String(p.id || "").toLowerCase() === cand ||
              String(p.originalId || "").toLowerCase() === cand ||
              String(p.previewToken || "").toLowerCase() === cand ||
              String(p.slug || "").toLowerCase() === cand)
        );
        if (matches.length > 0) {
          matches.sort((a, b) => {
            const aFull = hasFullLpContentCloud(a) ? 1 : 0;
            const bFull = hasFullLpContentCloud(b) ? 1 : 0;
            if (bFull !== aFull) return bFull - aFull;
            return getLpTimestampMs(b) - getLpTimestampMs(a);
          });
          return matches[0];
        }
      }
      return null;
    };

    const fromPreviewRam =
      this.db.activePreviewPage && findBestInList([this.db.activePreviewPage])
        ? this.db.activePreviewPage
        : null;
    const fromListRam = findBestInList(this.db.landingPages);
    const ramCandidates = [fromPreviewRam, fromListRam].filter(Boolean);
    ramCandidates.sort((a, b) => {
      const aFull = hasFullLpContentCloud(a) ? 1 : 0;
      const bFull = hasFullLpContentCloud(b) ? 1 : 0;
      if (bFull !== aFull) return bFull - aFull;
      return getLpTimestampMs(b) - getLpTimestampMs(a);
    });
    const fromRam = ramCandidates[0] || null;

    // Se houver escrita local pendente neste navegador, prioriza RAM imediata (se tiver hero completo)
    if (fromRam && this.status.pendingWrite && hasFullLpContentCloud(fromRam)) {
      return fromRam;
    }

    if (
      fromRam &&
      this.status.loadedFromCloud &&
      hasFullLpContentCloud(fromRam) &&
      !options.preferSheets &&
      !options.bypassCache
    ) {
      return fromRam;
    }

    // Deduplicação de requisições simultâneas para a mesma LP
    const inflightKey = `${cleanTarget}:${options.preferSheets ? "s" : "c"}:${options.bypassCache ? "nc" : "ca"}`;
    const existingPromise = this.publicLpInflight.get(inflightKey);
    if (existingPromise) return existingPromise;

    const run = (async (): Promise<LandingPage | null> => {
      const fetchServerApi = async (): Promise<LandingPage | null> => {
        if (typeof window === "undefined") return null;
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), options.preferSheets ? 8000 : 3800);
          const qs = options.preferSheets
            ? `?forceSheets=1&t=${Date.now()}`
            : options.bypassCache
              ? `?nocache=1&t=${Date.now()}`
              : "";
          const res = await fetch(`/api/public/lp/${encodeURIComponent(idOrSlug)}${qs}`, {
            cache: options.bypassCache || options.preferSheets ? "no-store" : "default",
            signal: controller.signal,
          });
          clearTimeout(t);
          if (res.ok) {
            const json = await res.json();
            const found = json?.landingPage || json?.page || json;
            if (found && (found.id || found.title || found.hero)) {
              const m = found.hero?.model || found.heroModel || found.hero_model;
              return {
                ...found,
                ...(m ? { heroModel: m, hero_model: m } : {}),
                ...(found.hero ? { hero: { ...found.hero, ...(m ? { model: m } : {}) } } : {}),
                ...(json?.survey ? { _embeddedSurvey: json.survey } : {}),
              };
            }
          }
        } catch {}
        return null;
      };

      const fetchDirectDrive = async (): Promise<LandingPage | null> => {
        await initializeSharedDriveConfig().catch(() => {});
        return fetchPublicLpFromDrive(idOrSlug, {
          directSheets: options.preferSheets === true,
          nocache: options.preferSheets === true,
        });
      };

      const mergeAndStore = (winner: LandingPage | null): LandingPage | null => {
        if (!winner) return fromRam || null;
        const ramFull = hasFullLpContentCloud(fromRam) ? 1 : 0;
        const chosenFull = hasFullLpContentCloud(winner) ? 1 : 0;
        const ramTime = getLpTimestampMs(fromRam);
        const chosenTime = getLpTimestampMs(winner);
        const ramModel = (fromRam as any)?.hero?.model || (fromRam as any)?.heroModel || "split_image";
        const chosenModel = (winner as any).hero?.model || (winner as any).heroModel || "split_image";

        if (
          !fromRam ||
          chosenFull > ramFull ||
          (chosenFull === ramFull &&
            (!this.status.loadedFromCloud ||
              chosenTime > ramTime ||
              (chosenTime === ramTime && (chosenModel !== "split_image" || ramModel === chosenModel))))
        ) {
          this.db.landingPages = [
            winner,
            ...this.db.landingPages.filter((p) => p.id !== winner.id),
          ];
          this.emit(false);
          return winner;
        }
        return fromRam;
      };

      // Caminho ultra-rápido: se /api/public/lp responder completo (< 50ms warm, < 2.6s cold), retorna imediatamente!
      if (!options.preferSheets) {
        const apiLp = await fetchServerApi();
        if (apiLp && hasFullLpContentCloud(apiLp)) {
          return mergeAndStore(apiLp);
        }
        // Se já temos registro parcial (ex: título/slug/heroModel) da API ou RAM, salva imediatamente na RAM e limita espera no Drive
        if (apiLp) {
          mergeAndStore(apiLp);
        }
        const drivePromise = fetchDirectDrive().catch(() => null);
        if (apiLp || fromRam) {
          const driveLp = await Promise.race([
            drivePromise,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
          ]);
          if (driveLp && hasFullLpContentCloud(driveLp)) {
            return mergeAndStore(driveLp);
          }
          drivePromise.then((lateDriveLp) => {
            if (lateDriveLp && hasFullLpContentCloud(lateDriveLp)) {
              mergeAndStore(lateDriveLp);
            }
          });
          return mergeAndStore(driveLp || apiLp || fromRam);
        }
        const driveLp = await Promise.race([
          drivePromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2600)),
        ]);
        return mergeAndStore(driveLp || apiLp);
      }

      // Modo explicitamente forceSheets (admin/refresh): corre ambos e pega o mais completo/novo
      const [driveSettled, apiSettled] = await Promise.allSettled([
        fetchDirectDrive(),
        fetchServerApi(),
      ]);

      const cloudLp = driveSettled.status === "fulfilled" ? driveSettled.value : null;
      const apiLp = apiSettled.status === "fulfilled" ? apiSettled.value : null;

      let chosen: LandingPage | null = null;
      if (cloudLp && apiLp) {
        const cFull = hasFullLpContentCloud(cloudLp) ? 1 : 0;
        const aFull = hasFullLpContentCloud(apiLp) ? 1 : 0;
        const cTs = getLpTimestampMs(cloudLp);
        const aTs = getLpTimestampMs(apiLp);
        const cModel = (cloudLp as any).hero?.model || (cloudLp as any).heroModel || "split_image";
        const aModel = (apiLp as any).hero?.model || (apiLp as any).heroModel || "split_image";
        if (
          aFull > cFull ||
          (aFull === cFull && (aTs > cTs || (aTs === cTs && aModel !== "split_image" && cModel === "split_image")))
        ) {
          chosen = apiLp;
        } else {
          chosen = cloudLp;
        }
      } else {
        chosen = cloudLp || apiLp;
      }

      return mergeAndStore(chosen);
    })().finally(() => {
      this.publicLpInflight.delete(inflightKey);
    });

    this.publicLpInflight.set(inflightKey, run);
    return run;
  }

  async fetchPublicSurvey(idOrSlug: string): Promise<Survey | null> {
    if (!idOrSlug) return null;
    const cleanTarget = decodeURIComponent(idOrSlug).trim().toLowerCase();

    const fromRam = this.db.surveys.find(
      (s) => s && String(s.id || "").toLowerCase() === cleanTarget
    );
    if (fromRam) return fromRam;

    await initializeSharedDriveConfig().catch(() => {});
    const cloudSurvey = await fetchPublicSurveyFromDrive(idOrSlug);
    if (cloudSurvey) {
      this.db.surveys = [
        cloudSurvey,
        ...this.db.surveys.filter((s) => s.id !== cloudSurvey.id),
      ];
      this.emit(false);
      return cloudSurvey;
    }

    try {
      const res = await fetch(`/api/surveys/${encodeURIComponent(idOrSlug)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json && json.id) return json;
      }
    } catch {}

    return null;
  }
}

export const cloudStore = new CloudStorageService();
