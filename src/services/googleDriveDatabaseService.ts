// =========================================================================
// GOOGLE DRIVE + GOOGLE SHEETS DATABASE CLIENT SERVICE (ZERO-LOCALSTORAGE)
// Transporte puro com Google Apps Script (Code.gs v3.0) via /api/drive-proxy
// ou chamada direta, sem armazenamento de dados de negócio em localStorage.
// =========================================================================

import {
  getGlobalGasConfig,
  normalizeGasUrl,
  setGlobalGasConfig,
} from "@/config/gasConfig";
import { parseShortLpToken } from "@/lib/lp-short-links";
import {
  enqueueOfflineRequest,
  flushOfflineQueue,
  generateRequestId,
  initOfflineQueueAutoFlush,
  type FlushResult,
} from "./offlineSyncQueue";

export interface DriveConfig {
  webappUrl: string;
  apiToken?: string;
  autoSync: boolean;
  folderName: string;
  connected?: boolean;
  folderId?: string;
  lastSyncTimestamp?: number;
  syncStatus?: "synced" | "syncing" | "error" | "offline";
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  spreadsheetId?: string;
  lastSyncMessage?: string;
}

export interface DriveFileInfo {
  id: string;
  name: string;
  isRoot: boolean;
  size: number;
  lastUpdated: number;
  url?: string;
}

export interface DriveDataSummary {
  leads: number;
  landingPages: number;
  surveys: number;
  products: number;
  tasks: number;
  agendaEvents: number;
  agendaBookings: number;
  playbooks: number;
  totalRecords: number;
}

export interface DriveTestResult {
  success: boolean;
  message: string;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  spreadsheetId?: string;
  folder?: string;
  hasExistingData?: boolean;
  dataSummary?: DriveDataSummary;
}

export interface SystemCheckpoint {
  id: string;
  name: string;
  timestamp: string;
  leadsCount: number;
  data: any;
  driveFileName?: string;
}

// Estado em memória RAM (Zero-LocalStorage)
let inMemoryDriveConfig: DriveConfig | null = null;
let inMemoryDatabaseRoot: any = null;
let inMemoryCheckpoints: SystemCheckpoint[] = [];
let detectedGasVersion: string | null = null;

export const getDetectedGasVersion = (): string | null => detectedGasVersion;
export const isGasDeploymentOutdated = (): boolean =>
  Boolean(detectedGasVersion !== null && !detectedGasVersion.startsWith("4."));

const GET_ACTIONS = new Set([
  "ping",
  "test",
  "CHECK_DRIVE_STATE",
  "INBOX_STATUS",
  "get",
  "GET_DATABASE",
  "LOAD_DATABASE",
  "GET_PUBLIC_LP",
  "GET_LP_BY_SLUG",
  "GET_PUBLIC_SURVEY",
  "RECORD_LP_VISIT",
  "INCREMENT_LP_VISIT",
  "lp_visit",
  "list_files",
  "get_file",
]);

export const cleanWebAppUrl = (rawUrl: string): string => {
  return normalizeGasUrl(rawUrl);
};

export const getDriveConfig = (): DriveConfig => {
  const globalCfg = getGlobalGasConfig();
  const baseUrl = normalizeGasUrl(globalCfg.WEBAPP_URL);

  if (typeof window !== "undefined") {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const driveParam = urlParams.get("drive_url") || urlParams.get("sync_drive");
      if (driveParam) {
        const cleanParam = cleanWebAppUrl(decodeURIComponent(driveParam));
        if (cleanParam) {
          setGlobalGasConfig({ WEBAPP_URL: cleanParam });
          inMemoryDriveConfig = {
            ...(inMemoryDriveConfig || {}),
            webappUrl: cleanParam,
            apiToken: inMemoryDriveConfig?.apiToken || globalCfg.API_TOKEN,
            autoSync: true,
            folderName: "SALEAD/AppDatabase_Data",
            syncStatus: "synced",
            lastSyncTimestamp: Date.now(),
            connected: true,
            spreadsheetUrl:
              inMemoryDriveConfig?.spreadsheetUrl || globalCfg.SPREADSHEET_URL,
            spreadsheetId:
              inMemoryDriveConfig?.spreadsheetId || globalCfg.SPREADSHEET_ID,
            spreadsheetName:
              inMemoryDriveConfig?.spreadsheetName || globalCfg.SPREADSHEET_NAME,
          };
          return { ...inMemoryDriveConfig };
        }
      }
    } catch {}
  }

  if (!inMemoryDriveConfig) {
    inMemoryDriveConfig = {
      webappUrl: baseUrl,
      apiToken: globalCfg.API_TOKEN || "",
      autoSync: true,
      folderName: "SALEAD/AppDatabase_Data",
      connected: !!baseUrl,
      syncStatus: baseUrl ? "synced" : "offline",
      spreadsheetUrl: globalCfg.SPREADSHEET_URL,
      spreadsheetId: globalCfg.SPREADSHEET_ID,
      spreadsheetName: globalCfg.SPREADSHEET_NAME,
    };
  }

  return { ...inMemoryDriveConfig };
};

export const saveDriveConfig = (
  config: Partial<DriveConfig>,
  persistServer = true
): DriveConfig => {
  const current = getDriveConfig();
  const nextUrl =
    config.webappUrl !== undefined
      ? cleanWebAppUrl(config.webappUrl)
      : current.webappUrl;

  const updated: DriveConfig = {
    ...current,
    ...config,
    webappUrl: nextUrl,
    connected: !!(nextUrl && nextUrl.trim().length > 0),
  };

  setGlobalGasConfig({
    WEBAPP_URL: updated.webappUrl,
    ...(config.apiToken !== undefined ? { API_TOKEN: config.apiToken } : {}),
    ...(config.spreadsheetUrl !== undefined
      ? { SPREADSHEET_URL: config.spreadsheetUrl }
      : {}),
    ...(config.spreadsheetId !== undefined
      ? { SPREADSHEET_ID: config.spreadsheetId }
      : {}),
    ...(config.spreadsheetName !== undefined
      ? { SPREADSHEET_NAME: config.spreadsheetName }
      : {}),
  });

  const changed = JSON.stringify(current) !== JSON.stringify(updated);
  inMemoryDriveConfig = updated;

  if (typeof window !== "undefined" && changed) {
    window.dispatchEvent(
      new CustomEvent("salead_drive_config_updated", { detail: updated })
    );

    if (persistServer && config.webappUrl !== undefined) {
      fetch("/api/server-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webappUrl: updated.webappUrl,
          apiToken: updated.apiToken,
          autoSync: updated.autoSync,
          folderName: updated.folderName,
          spreadsheetUrl: updated.spreadsheetUrl,
          spreadsheetId: updated.spreadsheetId,
          spreadsheetName: updated.spreadsheetName,
        }),
      }).catch(() => {});

      fetch("/api/system/drive-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      }).catch(() => {});
    }
  }

  return { ...updated };
};

export const initializeSharedDriveConfig = async (): Promise<DriveConfig> => {
  if (typeof window === "undefined") return getDriveConfig();

  const tryEndpoints = ["/api/runtime-config", "/api/system/drive-config"];
  for (const endpoint of tryEndpoints) {
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      if (!res.ok) continue;
      const serverConfig = await res.json();
      if (serverConfig && serverConfig.webappUrl) {
        const clean = cleanWebAppUrl(serverConfig.webappUrl);
        if (clean) {
          return saveDriveConfig(
            {
              webappUrl: clean,
              ...(serverConfig.apiToken
                ? { apiToken: serverConfig.apiToken }
                : {}),
              autoSync: serverConfig.autoSync !== false,
              folderName:
                serverConfig.folderName || "SALEAD/AppDatabase_Data",
              spreadsheetUrl:
                serverConfig.spreadsheetUrl || getDriveConfig().spreadsheetUrl,
              spreadsheetId:
                serverConfig.spreadsheetId || getDriveConfig().spreadsheetId,
              spreadsheetName:
                serverConfig.spreadsheetName || getDriveConfig().spreadsheetName,
              connected: true,
            },
            false
          );
        }
      }
    } catch {}
  }

  return getDriveConfig();
};

export const getLocalDatabaseRoot = <T>(): T | null => {
  return (inMemoryDatabaseRoot as T) || null;
};

export const saveLocalDatabaseRoot = <T>(data: T): void => {
  inMemoryDatabaseRoot = data;
};

// =========================================================================
// HELPER CENTRAL DE REQUISIÇÃO VIA PROXY (SEM CORS / ZERO-LOCALSTORAGE)
// =========================================================================
export const executeDriveRequest = async (
  payload: any,
  retryCount = 0
): Promise<any> => {
  const maxRetries = 4;
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(payload.targetUrl || cfg.webappUrl || "");

  if (
    cleanUrl &&
    (cleanUrl.includes("script.google.com/d/") || cleanUrl.includes("/edit"))
  ) {
    throw new Error(
      "Você inseriu a URL de edição do projeto (script.google.com/d/...). Clique em 'Implantar' > 'Gerenciar implantações' / 'Nova implantação' > tipo 'App da Web' e copie a URL terminada em /exec."
    );
  }

  const effectiveToken = payload.apiToken ?? cfg.apiToken ?? "";

  let proxyRes: Response | null = null;
  let data: any = null;

  const heavyActions = new Set([
    "FORCE_READ_SHEETS",
    "RECOVER_FROM_SHEETS",
    "force_read",
    "RESET_SYSTEM",
    "create_checkpoint",
    "set_as_root",
    "save",
    "SYNC_ALL",
  ]);
  const defaultActionTimeout = heavyActions.has(String(payload.action || "")) ? 50000 : 15000;
  const reqTimeoutMs = Number(payload.timeoutMs) > 0 ? Number(payload.timeoutMs) : defaultActionTimeout;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), reqTimeoutMs);
    proxyRes = await fetch("/api/drive-proxy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(effectiveToken
          ? {
              Authorization: `Bearer ${effectiveToken}`,
              "x-api-token": effectiveToken,
            }
          : {}),
      },
      body: JSON.stringify({
        ...payload,
        ...(cleanUrl ? { targetUrl: cleanUrl } : {}),
        ...(effectiveToken ? { apiToken: effectiveToken } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    data = await proxyRes.json().catch(() => null);
  } catch {}

  // Retry automático para LockService ocupado (HTTP 429 ou status busy)
  if (
    (data?.status === "busy" ||
      data?.message?.includes("ocupado") ||
      proxyRes?.status === 429) &&
    retryCount < maxRetries
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, 1800 * (retryCount + 1))
    );
    return executeDriveRequest(payload, retryCount + 1);
  }

  if (data && data.status === "busy") {
    const busyErr: any = new Error(
      data.message ||
        "O Google Apps Script está temporariamente ocupado. Nova tentativa agendada."
    );
    busyErr.isBusy = true;
    throw busyErr;
  }

  // Fallback direto no navegador sempre que /api/drive-proxy falhar (404, 500, offline ou resposta vazia)
  const shouldFallbackDirect =
    (!proxyRes || !proxyRes.ok || data === null) &&
    Boolean(cleanUrl) &&
    typeof window !== "undefined";

  if (shouldFallbackDirect) {
    try {
      const action = String(payload.action || "").trim();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), reqTimeoutMs);
      if (GET_ACTIONS.has(action)) {
        const directUrl = new URL(cleanUrl);
        directUrl.searchParams.set("action", action);
        if (payload.fileName) directUrl.searchParams.set("fileName", payload.fileName);
        if (payload.id) directUrl.searchParams.set("id", String(payload.id));
        if (payload.lpId) directUrl.searchParams.set("lpId", String(payload.lpId));
        if (payload.slug) directUrl.searchParams.set("slug", String(payload.slug));
        if (payload.title) directUrl.searchParams.set("title", String(payload.title));
        if (payload.surveyId) directUrl.searchParams.set("surveyId", String(payload.surveyId));
        if (payload.nocache) directUrl.searchParams.set("nocache", String(payload.nocache));
        if (payload.source) directUrl.searchParams.set("source", String(payload.source));
        if (payload.spreadsheetId) directUrl.searchParams.set("spreadsheetId", String(payload.spreadsheetId));
        if (effectiveToken) directUrl.searchParams.set("token", effectiveToken);
        directUrl.searchParams.set("t", Date.now().toString());

        const directRes = await fetch(directUrl.toString(), {
          method: "GET",
          headers: {
            Accept: "application/json, text/plain, */*",
          },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        return await directRes.json();
      } else {
        const directRes = await fetch(cleanUrl, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8",
          },
          body: JSON.stringify({ ...payload, token: effectiveToken }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        return await directRes.json();
      }
    } catch (directErr: any) {
      throw new Error(
        `Conexão com o Google Apps Script indisponível. Verifique a URL e as permissões do Web App. (${
          directErr.message || "Offline"
        })`
      );
    }
  }

  if (data && data.status === "error") {
    throw new Error(data.message || "Erro retornado pelo Google Apps Script.");
  }

  if (data && data.status === "unauthorized") {
    throw new Error(
      data.message || "Acesso não autorizado: Token de segurança inválido."
    );
  }

  if (!proxyRes || !proxyRes.ok) {
    const errorMsg =
      data?.message ||
      `Erro de conexão com o proxy (HTTP ${proxyRes ? proxyRes.status : "Offline"})`;
    throw new Error(errorMsg);
  }

  if (!data) {
    throw new Error("Resposta vazia recebida do servidor.");
  }

  return data;
};

// PING / TESTE DE CONEXÃO
export const testDriveConnection = async (
  rawUrl?: string,
  token?: string
): Promise<DriveTestResult> => {
  const cleanUrl = cleanWebAppUrl(rawUrl || getDriveConfig().webappUrl);
  if (!cleanUrl) {
    return {
      success: false,
      message: "Insira a URL do Web App do Google Apps Script.",
    };
  }

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "ping",
      apiToken: token,
    });

    if (res.status === "success" || res.success) {
      detectedGasVersion = String(res.version || "legacy");
      saveDriveConfig({
        webappUrl: cleanUrl,
        apiToken: token !== undefined ? token : getDriveConfig().apiToken,
        syncStatus: "synced",
        lastSyncTimestamp: Date.now(),
        spreadsheetUrl: res.spreadsheetUrl || getDriveConfig().spreadsheetUrl,
        spreadsheetName: res.spreadsheetName || getDriveConfig().spreadsheetName,
        spreadsheetId: res.spreadsheetId || getDriveConfig().spreadsheetId,
        lastSyncMessage: res.message,
      });
      return {
        success: true,
        message:
          res.message ||
          "Conexão com Google Drive e Planilha estabelecida com sucesso!",
        spreadsheetUrl: res.spreadsheetUrl,
        spreadsheetName: res.spreadsheetName,
        spreadsheetId: res.spreadsheetId,
        folder: res.folder,
        hasExistingData: Boolean(res.hasExistingData),
        dataSummary: res.dataSummary,
      };
    }

    return {
      success: false,
      message: res.message || "Falha na resposta do script.",
    };
  } catch (err: any) {
    return {
      success: false,
      message:
        err.message ||
        "Não foi possível conectar ao Google Apps Script. Verifique se a implantação está como 'Qualquer pessoa' (Anyone) e tipo 'App da Web'.",
    };
  }
};

export const setScriptSecuritySecret = async (
  secret: string,
  customUrl?: string
): Promise<{ success: boolean; message: string }> => {
  const cleanUrl = cleanWebAppUrl(customUrl || getDriveConfig().webappUrl);
  if (!cleanUrl) throw new Error("URL do Google Apps Script não configurada.");

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "SET_API_SECRET",
    data: { newSecret: secret },
    apiToken: getDriveConfig().apiToken,
  });

  if (res.status === "success" || res.success) {
    saveDriveConfig({ apiToken: secret });
    return {
      success: true,
      message: res.message || "Chave de segurança atualizada com sucesso!",
    };
  }
  throw new Error(res.message || "Erro ao configurar chave de segurança.");
};

// PUSH (Enviar / Salvar banco de dados completo na nuvem)
export async function pushToGoogleDrive<T>(
  dataOrUrl: string | T,
  optionalData?: T
): Promise<any> {
  let targetUrl: string;
  let data: T;

  if (typeof dataOrUrl === "string" && optionalData !== undefined) {
    targetUrl = dataOrUrl;
    data = optionalData;
  } else {
    targetUrl = getDriveConfig().webappUrl;
    data = dataOrUrl as T;
  }

  const cleanUrl = cleanWebAppUrl(targetUrl || getGlobalGasConfig().WEBAPP_URL);
  saveLocalDatabaseRoot(data);

  if (!cleanUrl) return null;

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "save",
      data,
    });

    if (res.status === "error") throw new Error(res.message);

    saveDriveConfig(
      {
        lastSyncTimestamp: Date.now(),
        syncStatus: "synced",
        spreadsheetUrl: res.spreadsheetUrl || getDriveConfig().spreadsheetUrl,
        spreadsheetName: res.spreadsheetName || getDriveConfig().spreadsheetName,
        spreadsheetId: res.spreadsheetId || getDriveConfig().spreadsheetId,
        lastSyncMessage: res.message,
      },
      false
    );

    return res;
  } catch (err: any) {
    saveDriveConfig(
      {
        syncStatus: err?.isBusy ? "syncing" : "error",
        lastSyncMessage: err.message,
      },
      false
    );
    throw err;
  }
}

// PULL (Leitura rápida via CacheService chunked + database_root.json)
export async function fetchFromGoogleDrive<T>(
  optionalUrl?: string,
  nocache = false
): Promise<T | null> {
  const targetUrl =
    optionalUrl || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL;
  const cleanUrl = cleanWebAppUrl(targetUrl);
  if (!cleanUrl) return null;

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "get",
      ...(nocache ? { nocache: "1" } : {}),
    });

    if (res?.status === "empty") return null;
    if (res?.status === "error") throw new Error(res.message);

    const payload = res?.data && typeof res.data === "object" && !Array.isArray(res.leads)
      ? res.data
      : res;

    saveLocalDatabaseRoot(payload);
    saveDriveConfig(
      { lastSyncTimestamp: Date.now(), syncStatus: "synced" },
      false
    );

    return payload as T;
  } catch {
    saveDriveConfig({ syncStatus: "offline" }, false);
    return null;
  }
}

// SALVAMENTO ATÔMICO INDIVIDUAL DE 1 LANDING PAGE NO DRIVE + INBOX -> SHEETS (COM FILA INDEXEDDB)
export const saveLandingPageToDrive = async (
  landingPage: any
): Promise<{
  supported: boolean;
  queuedOffline?: boolean;
  queuedInInbox?: boolean;
  requestId?: string;
  landingPage?: any;
}> => {
  if (!landingPage || typeof landingPage !== "object") {
    return { supported: false };
  }
  const reqId = generateRequestId("lp");
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  const activeModel =
    landingPage.hero?.model ||
    landingPage.heroModel ||
    landingPage.hero_model ||
    "split_image";
  const ts =
    landingPage.updatedAt || landingPage.updated_at || new Date().toISOString();

  const normalizedLp = {
    ...landingPage,
    heroModel: activeModel,
    hero_model: activeModel,
    hero: landingPage.hero
      ? { ...landingPage.hero, model: activeModel }
      : { model: activeModel },
    updatedAt: ts,
    updated_at: ts,
  };

  const reqPayload = {
    action: "SAVE_LANDING_PAGE",
    requestId: reqId,
    fastIngest: true,
    landingPage: normalizedLp,
  };

  const queueLpOffline = async (reason: string) => {
    await enqueueOfflineRequest({
      action: "SAVE_LANDING_PAGE",
      label: `LP: ${normalizedLp.title || normalizedLp.name || normalizedLp.slug || normalizedLp.id || "Landing Page"}`,
      payload: reqPayload,
      requestId: reqId,
      targetUrl: cleanUrl || undefined,
      apiToken: cfg.apiToken || undefined,
      lastError: reason,
    });
  };

  if (!cleanUrl) {
    await queueLpOffline("URL do Apps Script ainda não configurada.");
    return { supported: false, queuedOffline: true, requestId: reqId };
  }

  // Se já sabemos nesta sessão que o GAS implantado é legado (< v3.2), não envia SAVE_LANDING_PAGE
  // pois scripts antigos caem no branch "save" padrão e gravam chaves soltas na raiz do JSON.
  if (detectedGasVersion === "legacy") {
    return { supported: false };
  }

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      apiToken: cfg.apiToken || undefined,
      ...reqPayload,
    });

    const returnedLp = res?.landingPage || res?.lp || res?.page;
    const isMatchReturned =
      returnedLp &&
      ((normalizedLp.id && returnedLp.id === normalizedLp.id) ||
        (normalizedLp.slug && returnedLp.slug === normalizedLp.slug));

    if (res && (res.status === "success" || res.success) && (isMatchReturned || res.queued === true)) {
      detectedGasVersion = res.mode === "inbox_lock_free" ? "4.1-InboxLP" : "3.2-FastSheets";
      saveDriveConfig(
        { lastSyncTimestamp: Date.now(), syncStatus: "synced" },
        false
      );
      return {
        supported: true,
        queuedInInbox: Boolean(res.queued),
        requestId: reqId,
        landingPage: returnedLp || normalizedLp,
      };
    }

    if (res?.status === "busy") {
      await queueLpOffline("Servidor Google Apps Script ocupado (429).");
      return { supported: false, queuedOffline: true, requestId: reqId };
    }

    // Old Code.gs without SAVE_LANDING_PAGE returns dump/save ack without matching landingPage
    detectedGasVersion = "legacy";
    return { supported: false };
  } catch (err: any) {
    await queueLpOffline(String(err?.message || "Falha de conexão ao salvar LP."));
    if (err?.isBusy) {
      return { supported: false, queuedOffline: true, requestId: reqId };
    }
    return { supported: false, queuedOffline: true, requestId: reqId };
  }
};

function parseMultiColumnConfigJsonDrive(raw: any): any {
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

function normalizeSlugDrive(str: string): string {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function lpMatchesTargetDrive(p: any, idOrSlug: string): boolean {
  if (!p || typeof p !== "object") return false;
  const targetLow = decodeURIComponent(idOrSlug).trim().toLowerCase();
  const targetNorm = normalizeSlugDrive(targetLow);
  if (
    String(p.id || "").toLowerCase() === targetLow ||
    String(p.originalId || "").toLowerCase() === targetLow ||
    String(p.previewToken || "").toLowerCase() === targetLow ||
    String(p.slug || "").toLowerCase() === targetLow
  ) {
    return true;
  }
  if (targetNorm) {
    if (p.slug && normalizeSlugDrive(p.slug) === targetNorm) return true;
    if (p.name && normalizeSlugDrive(p.name) === targetNorm) return true;
    if (p.title && normalizeSlugDrive(p.title) === targetNorm) return true;
  }
  return false;
}

function getLpTsDrive(p: any): number {
  if (!p || typeof p !== "object") return 0;
  const t1 = p.updatedAt ? new Date(p.updatedAt).getTime() : 0;
  const t2 = p.updated_at ? new Date(p.updated_at).getTime() : 0;
  const t3 =
    !t1 && !t2 && (p.createdAt || p.created_at)
      ? new Date(p.createdAt || p.created_at).getTime()
      : 0;
  return Math.max(
    Number.isFinite(t1) ? t1 : 0,
    Number.isFinite(t2) ? t2 : 0,
    Number.isFinite(t3) ? t3 : 0
  );
}

function hasFullLpContentDrive(p: any): boolean {
  if (!p || typeof p !== "object") return false;
  if (p.externalUrl || p.external_url || p.type === "URL Externa" || p.template === "External" || p.isExternal) {
    return true;
  }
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

// LEITURA DIRETA DE LANDING PAGE PÚBLICA DIRETO DO GOOGLE SHEETS / DRIVE (Zero-LocalStorage)
export const fetchPublicLpFromDrive = async (
  idOrSlug: string,
  options: { directSheets?: boolean; nocache?: boolean } = {}
): Promise<any | null> => {
  if (!idOrSlug) return null;
  const cleanUrl = cleanWebAppUrl(
    getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;

  const normalizeFetchedLp = (raw: any) => {
    if (!raw || typeof raw !== "object") return raw;
    const parsedConfig = parseMultiColumnConfigJsonDrive(raw);
    const merged = { ...parsedConfig, ...raw };
    const rawHeroHasContent =
      raw.hero &&
      typeof raw.hero === "object" &&
      Boolean(raw.hero.headline || raw.hero.subheadline || raw.hero.ctaText || raw.hero.imageUrl || raw.hero.videoUrl);
    const parsedHeroHasContent =
      parsedConfig.hero &&
      typeof parsedConfig.hero === "object" &&
      Boolean(parsedConfig.hero.headline || parsedConfig.hero.subheadline || parsedConfig.hero.ctaText || parsedConfig.hero.imageUrl || parsedConfig.hero.videoUrl);
    const mergedHero =
      parsedHeroHasContent || rawHeroHasContent
        ? { ...(parsedConfig.hero || {}), ...(rawHeroHasContent ? raw.hero : {}) }
        : (parsedConfig.hero || raw.hero ? { ...(parsedConfig.hero || {}), ...(raw.hero || {}) } : undefined);
    const explicitModel =
      (rawHeroHasContent ? raw.hero?.model : undefined) ||
      (parsedHeroHasContent ? parsedConfig.hero?.model : undefined) ||
      merged.heroModel ||
      merged.hero_model ||
      mergedHero?.model ||
      parsedConfig.heroModel;
    const ts = merged.updatedAt || merged.updated_at || "";
    return {
      ...merged,
      ...(explicitModel ? { heroModel: explicitModel, hero_model: explicitModel } : {}),
      ...(mergedHero ? { hero: { ...mergedHero, ...(explicitModel ? { model: explicitModel } : {}) } } : {}),
      ...(ts ? { updatedAt: ts, updated_at: ts } : {}),
    };
  };

  const parsed = parseShortLpToken(idOrSlug);
  const lookupCandidates = Array.from(
    new Set(
      [
        idOrSlug.trim(),
        parsed.isActionSuffix ? parsed.baseTokenWithoutAction : "",
        parsed.strippedSlug || "",
      ].filter(Boolean)
    )
  );

  const extractBestFromPayload = (db: any): any | null => {
    if (!db || typeof db !== "object") return null;
    const sourceObj = db?.data && typeof db.data === "object" ? db.data : db;
    const pool: any[] = [];

    if (db.landingPage) pool.push(db.landingPage);
    if (db.lp) pool.push(db.lp);
    if (db.page) pool.push(db.page);
    if (sourceObj !== db && sourceObj.landingPage) pool.push(sourceObj.landingPage);
    if (sourceObj.activePreviewPage) pool.push(sourceObj.activePreviewPage);
    if (sourceObj.lpConfigs && typeof sourceObj.lpConfigs === "object") {
      pool.push(...Object.values(sourceObj.lpConfigs));
    }
    if (sourceObj.lpAnalytics?.configsById && typeof sourceObj.lpAnalytics.configsById === "object") {
      pool.push(...Object.values(sourceObj.lpAnalytics.configsById));
    }
    if (Array.isArray(sourceObj.landingPages)) pool.push(...sourceObj.landingPages);
    if (Array.isArray(sourceObj.landing_pages)) pool.push(...sourceObj.landing_pages);

    let matching: any[] = [];
    for (const candidate of lookupCandidates) {
      const hit = pool.filter((p) => lpMatchesTargetDrive(p, candidate)).map(normalizeFetchedLp);
      if (hit.length > 0) {
        matching = hit;
        break;
      }
    }

    if (matching.length === 0) return null;

    matching.sort((a, b) => {
      const aFull = hasFullLpContentDrive(a) ? 1 : 0;
      const bFull = hasFullLpContentDrive(b) ? 1 : 0;
      if (bFull !== aFull) return bFull - aFull;
      const diff = getLpTsDrive(b) - getLpTsDrive(a);
      if (diff !== 0) return diff;
      const aModel = a.hero?.model || a.heroModel || "split_image";
      const bModel = b.hero?.model || b.heroModel || "split_image";
      if (bModel !== "split_image" && aModel === "split_image") return 1;
      if (aModel !== "split_image" && bModel === "split_image") return -1;
      return 0;
    });

    const winner = matching[0];
    const maxVisits = Math.max(...matching.map((m) => Number(m.visits || m.viewsCount || 0)));
    const maxLeads = Math.max(...matching.map((m) => Number(m.leads || m.leads_count || 0)));
    return {
      ...winner,
      ...(maxVisits > Number(winner.visits || 0) ? { visits: maxVisits, viewsCount: maxVisits } : {}),
      ...(maxLeads > Number(winner.leads || 0) ? { leads: maxLeads, leads_count: maxLeads } : {}),
    };
  };

  let gotLegacyDump = false;
  let gasConfirmedNotFound = false;

  const tryDirectGasCandidate = async (candidate: string) => {
    try {
      const useNoCache = options.nocache === true;
      const res = await executeDriveRequest({
        targetUrl: cleanUrl,
        action: "GET_PUBLIC_LP",
        id: candidate,
        slug: candidate,
        lpId: candidate,
        timeoutMs: options.directSheets ? 7500 : 3200,
        ...(options.directSheets ? { source: "sheets" } : {}),
        ...(useNoCache ? { nocache: "1" } : {}),
      });

      const dumpObj = res?.data && typeof res.data === "object" ? res.data : res;
      if (dumpObj && (Array.isArray(dumpObj.landingPages) || Array.isArray(dumpObj.landing_pages))) {
        detectedGasVersion = detectedGasVersion || "legacy";
        gotLegacyDump = true;
        saveLocalDatabaseRoot(dumpObj);
      }

      const bestFromRes = extractBestFromPayload(res);
      if (bestFromRes) {
        if (res?.survey && typeof res.survey === "object") {
          (bestFromRes as any)._embeddedSurvey = res.survey;
        }
        if (res?.company && typeof res.company === "object") {
          (bestFromRes as any)._embeddedCompany = res.company;
        }
        return bestFromRes;
      }

      if (res && (res.statusCode === 404 || res.notFound === true)) {
        gasConfirmedNotFound = true;
      }
    } catch (err: any) {
      if (String(err?.message || "").includes("não encontrada")) {
        gasConfirmedNotFound = true;
      }
    }
    return null;
  };

  const gasBatch = await Promise.all(lookupCandidates.slice(0, 3).map(tryDirectGasCandidate));
  const bestBatch = gasBatch.find(Boolean);
  if (bestBatch) return bestBatch;

  if (gasConfirmedNotFound && !options.directSheets) {
    return null;
  }

  if (!gotLegacyDump && !gasConfirmedNotFound) {
    try {
      const db: any = await fetchFromGoogleDrive(cleanUrl, options.nocache === true);
      const fromCachedDb = extractBestFromPayload(db);
      if (fromCachedDb) return fromCachedDb;
    } catch {}
  }

  if (options.directSheets && !gasConfirmedNotFound) {
    try {
      const forcedDb: any = await forceReadSpreadsheetFromDrive(cleanUrl);
      const fromSheet = extractBestFromPayload(forcedDb);
      if (fromSheet) return fromSheet;
    } catch {}
  }

  return null;
};

// LEITURA DIRETA DE PESQUISA PÚBLICA (Zero-LocalStorage)
export const fetchPublicSurveyFromDrive = async (
  idOrSlug: string
): Promise<any | null> => {
  if (!idOrSlug) return null;
  const cleanUrl = cleanWebAppUrl(
    getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "GET_PUBLIC_SURVEY",
      id: idOrSlug,
      surveyId: idOrSlug,
    });
    if (res && (res.status === "success" || res.success) && res.survey) {
      return res.survey;
    }
  } catch {}

  try {
    const db: any = await fetchFromGoogleDrive(cleanUrl, true);
    const list = Array.isArray(db?.surveys) ? db.surveys : [];
    const targetLow = idOrSlug.trim().toLowerCase();
    return (
      list.find(
        (s: any) =>
          s &&
          (String(s.id || "").toLowerCase() === targetLow ||
            String(s.slug || "").toLowerCase() === targetLow)
      ) || null
    );
  } catch {
    return null;
  }
};

// FORÇAR LEITURA COMPLETA DAS ABAS DO GOOGLE SHEETS
export const forceReadSpreadsheetFromDrive = async <T>(
  url?: string
): Promise<T | null> => {
  const cleanUrl = cleanWebAppUrl(
    url || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "FORCE_READ_SHEETS",
    authoritative: true,
    clearDeletedTombstones: true,
    timeoutMs: 50000,
  });

  if (res?.status === "error") {
    throw new Error(res.message || "Falha ao ler todas as abas do Google Sheets.");
  }

  const db =
    res && (res.data || res.content) ? res.data || res.content : res;

  if (
    !db ||
    typeof db !== "object" ||
    (!Array.isArray(db.leads) && !Array.isArray(db.landingPages))
  ) {
    throw new Error(
      "Resposta incompleta do Google Apps Script ao ler a planilha. Verifique se o Código.gs v3.5 foi publicado como Nova versão."
    );
  }

  if (res?.version) {
    detectedGasVersion = String(res.version);
  }

  saveLocalDatabaseRoot(db);
  saveDriveConfig(
    { lastSyncTimestamp: Date.now(), syncStatus: "synced" },
    false
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("salead_drive_synced", { detail: db }));
  }

  return db as T;
};

let syncIntervalId: any = null;
let isSyncingNow = false;

export const triggerInstantCloudSync = async (
  forceReadSheets = false
): Promise<any> => {
  if (typeof window === "undefined" || isSyncingNow) return null;
  const cfg = getDriveConfig();
  const url = cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL;
  if (!url) return null;

  try {
    isSyncingNow = true;
    const data = forceReadSheets
      ? await forceReadSpreadsheetFromDrive(url)
      : await fetchFromGoogleDrive(url);
    if (data && typeof data === "object") {
      window.dispatchEvent(new CustomEvent("salead_drive_synced", { detail: data }));
      window.dispatchEvent(new CustomEvent("lp_visit_incremented"));
    }
    return data;
  } catch (err) {
    console.warn("Auto-sync background error:", err);
    return null;
  } finally {
    isSyncingNow = false;
  }
};

export const startRealtimeCloudSyncEngine = () => {
  if (typeof window === "undefined" || syncIntervalId) return;

  initializeSharedDriveConfig()
    .then((cfg) => {
      if (cfg && cfg.webappUrl) {
        triggerInstantCloudSync(false).catch(() => {});
      }
    })
    .catch(() => {});

  syncIntervalId = setInterval(() => {
    const cfg = getDriveConfig();
    if (
      cfg.webappUrl &&
      cfg.autoSync !== false &&
      (typeof document === "undefined" || document.visibilityState === "visible")
    ) {
      triggerInstantCloudSync(false).catch(() => {});
    }
  }, 15000);
};

// REGISTRAR VISITA DE LANDING PAGE NO DRIVE E SHEETS (TEMPO REAL)
export const recordLpVisitToDrive = async (params: {
  lpId?: string;
  id?: string;
  slug?: string;
  pageTitle?: string;
  title?: string;
}): Promise<{ success: boolean; visits?: number; conv?: number }> => {
  const config = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return { success: false };

  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "RECORD_LP_VISIT",
      id: params.lpId || params.id,
      lpId: params.lpId || params.id,
      slug: params.slug,
      title: params.pageTitle || params.title,
      data: {
        lpId: params.lpId || params.id,
        slug: params.slug,
        title: params.pageTitle || params.title,
      },
    });

    if (res && (res.status === "success" || res.success)) {
      return { success: true, visits: res.visits, conv: res.conv };
    }
  } catch {}

  return { success: false };
};

// CRIAR / LISTAR / RESTAURAR CHECKPOINTS (100% Nuvem + RAM)
export const createCheckpoint = async <T>(
  url: string,
  data: T
): Promise<string> => {
  const cleanUrl = cleanWebAppUrl(
    url || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) throw new Error("URL do Google Apps Script não configurada.");

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "create_checkpoint",
    data,
    timeoutMs: 50000,
  });

  if (res.status === "error") throw new Error(res.message);
  return res.fileName;
};

export const listCheckpoints = async (
  url?: string
): Promise<DriveFileInfo[]> => {
  const cleanUrl = cleanWebAppUrl(
    url || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return [];

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "list_files",
  });

  if (res.status === "error") throw new Error(res.message);
  return res.files || [];
};

export const restoreCheckpoint = async <T>(
  url: string,
  fileName: string
): Promise<T> => {
  const cleanUrl = cleanWebAppUrl(
    url || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) throw new Error("URL do Google Apps Script não configurada.");

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "set_as_root",
    fileName,
    timeoutMs: 50000,
  });

  if (res.status === "error") throw new Error(res.message);

  if (res.content) {
    saveLocalDatabaseRoot(res.content);
  }
  return res.content as T;
};

export const formatCheckpointName = (d: Date = new Date()): string => {
  const pad = (n: number) => (n < 10 ? "0" + n : n);
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `Checkpoint-${day}-${month}-${year}-${hours}:${minutes}`;
};

export const getStoredSystemCheckpoints = (): SystemCheckpoint[] => {
  return [...inMemoryCheckpoints];
};

export const saveSystemCheckpoint = (checkpoint: SystemCheckpoint): void => {
  inMemoryCheckpoints = [
    checkpoint,
    ...inMemoryCheckpoints.filter((c) => c.id !== checkpoint.id),
  ].slice(0, 15);
};

export const deleteSystemCheckpoint = (id: string): void => {
  inMemoryCheckpoints = inMemoryCheckpoints.filter((c) => c.id !== id);
};

// UPLOAD DE MÍDIA / IMAGEM (BASE64) PARA SALEAD/Midia/<categoria>
export const uploadMediaToDrive = async (
  url: string,
  base64Data: string,
  fileName: string,
  category: string = "Geral",
  mimeType: string = "image/jpeg"
): Promise<{ fileId: string; url: string; folderPath?: string; driveUrl?: string }> => {
  const cleanUrl = cleanWebAppUrl(
    url || getDriveConfig().webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) throw new Error("URL do Google Apps Script não configurada.");

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "UPLOAD_MEDIA",
    base64Data,
    fileName,
    folderCategory: category,
    mimeType,
  });

  if (res.status === "error") throw new Error(res.message);
  return {
    fileId: res.fileId,
    url: res.url,
    folderPath: res.folderPath,
    driveUrl: res.driveUrl,
  };
};

// Upload inteligente: grava em SALEAD/Midia/<categoria> quando conectado ao Drive e
// devolve link leve público; caso desconectado/offline, mantém DataURL sem quebrar o fluxo.
export const uploadImageWithDriveFallback = async (
  dataUrl: string,
  fileName: string,
  category: string = "Geral",
  mimeType?: string
): Promise<{ url: string; storedInDrive: boolean; folderPath?: string }> => {
  if (!dataUrl || !dataUrl.startsWith("data:")) {
    return { url: dataUrl, storedInDrive: false };
  }
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL);
  if (!cleanUrl) {
    return { url: dataUrl, storedInDrive: false };
  }
  try {
    const detectedMime =
      mimeType ||
      (dataUrl.match(/^data:([^;,]+)/)?.[1] || "image/jpeg");
    const safeFileName = (fileName || `img_${Date.now()}.jpg`).replace(
      /[^a-zA-Z0-9À-ÿ._-]/g,
      "_"
    );
    const res = await uploadMediaToDrive(
      cleanUrl,
      dataUrl,
      safeFileName,
      category,
      detectedMime
    );
    if (res?.url) {
      return {
        url: res.url,
        storedInDrive: true,
        folderPath: res.folderPath || `SALEAD/Midia/${category}`,
      };
    }
  } catch {}
  return { url: dataUrl, storedInDrive: false };
};

export interface ArchiveSheetInfo {
  name: string;
  label: string;
  rows: number;
  threshold: number;
  nearLimit: boolean;
}

export interface ArchiveStatusResult {
  status: string;
  threshold: number;
  mediaFolderUrl: string;
  archiveFolderUrl: string;
  sheets: ArchiveSheetInfo[];
}

export const getArchiveStatus = async (override?: {
  targetUrl?: string;
  apiToken?: string;
}): Promise<ArchiveStatusResult | null> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    override?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;
  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      apiToken: override?.apiToken ?? cfg.apiToken,
      action: "ARCHIVE_STATUS",
    });
    if (!res || res.status === "error" || !Array.isArray(res.sheets)) return null;
    return {
      status: res.status || "success",
      threshold: Number(res.threshold) || 50000,
      mediaFolderUrl: res.mediaFolderUrl || "",
      archiveFolderUrl: res.archiveFolderUrl || "",
      sheets: res.sheets,
    };
  } catch {
    return null;
  }
};

export const rotateHeavySheetsNow = async (options?: {
  threshold?: number;
  force?: boolean;
  targetUrl?: string;
  apiToken?: string;
}): Promise<any> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    options?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) {
    throw new Error("Configure a URL do Google Apps Script antes de arquivar abas.");
  }
  return await executeDriveRequest({
    targetUrl: cleanUrl,
    apiToken: options?.apiToken ?? cfg.apiToken,
    action: "ROTATE_HEAVY_SHEETS",
    threshold: options?.threshold || 50000,
    force: Boolean(options?.force),
    timeoutMs: 55000,
  });
};

export const getSpreadsheetExportUrl = (
  config?: DriveConfig,
  format: "xlsx" | "pdf" | "csv" = "xlsx"
): string | null => {
  const currentConfig = config || getDriveConfig();
  if (currentConfig.spreadsheetId) {
    return `https://docs.google.com/spreadsheets/d/${currentConfig.spreadsheetId}/export?format=${format}`;
  }
  if (currentConfig.spreadsheetUrl) {
    const match = currentConfig.spreadsheetUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=${format}`;
    }
    return currentConfig.spreadsheetUrl.replace(/\/edit.*$/, `/export?format=${format}`);
  }
  return null;
};

export const downloadSpreadsheetAsXlsx = (config?: DriveConfig): boolean => {
  const exportUrl = getSpreadsheetExportUrl(config, "xlsx");
  if (!exportUrl) return false;

  const a = document.createElement("a");
  a.href = exportUrl;
  a.target = "_blank";
  a.rel = "noreferrer noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
};

export const downloadJsonBackup = (
  data: any,
  fileNamePrefix = "salead_crm_backup"
): void => {
  if (typeof window === "undefined") return;
  const dateStr = new Date().toISOString().slice(0, 10);
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileNamePrefix}_${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// =========================================================================
// DISPARADORES ESPECÍFICOS PARA LANDING PAGES & RESPOSTAS DE PESQUISAS (GAS)
// =========================================================================

export const submitLpLeadToDrive = async (leadData: {
  id?: string;
  landingPageId?: string;
  landingPageTitle?: string;
  pageId?: string;
  pageTitle?: string;
  name: string;
  email?: string;
  whatsapp?: string;
  company?: string;
  source?: string;
  pipelineId?: string;
  stage?: string;
  owner?: string;
  temperature?: string;
  classification?: string;
  value?: number;
  tags?: string[];
  utm?: any;
  utms?: any;
  answers?: any;
  quizAnswers?: any;
  customFields?: any;
  submittedAt?: string;
  isTest?: boolean;
  requestId?: string;
}): Promise<any> => {
  const reqId = leadData.requestId || generateRequestId("lp");
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  const reqPayload = {
    action: "SUBMIT_LP_LEAD",
    fastIngest: false,
    requestId: reqId,
    lead: {
      ...leadData,
      isTest: leadData.isTest || false,
    },
    data: {
      requestId: reqId,
      lead: {
        ...leadData,
        isTest: leadData.isTest || false,
      },
      isTest: leadData.isTest || false,
      timestamp: new Date().toISOString(),
    },
    isTest: leadData.isTest || false,
  };
  if (!cleanUrl) {
    await enqueueOfflineRequest({
      action: "SUBMIT_LP_LEAD",
      label: `Lead LP: ${leadData.name || "Sem nome"}`,
      payload: reqPayload,
      requestId: reqId,
      lastError: "URL do Apps Script ainda não configurada.",
    });
    return { queuedOffline: true, requestId: reqId };
  }

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      ...reqPayload,
    });
  } catch (err: any) {
    console.warn("Lead salvo na fila offline (IndexedDB) para reenvio automático:", err);
    await enqueueOfflineRequest({
      action: "SUBMIT_LP_LEAD",
      label: `Lead LP: ${leadData.name || "Sem nome"}`,
      payload: reqPayload,
      requestId: reqId,
      targetUrl: cleanUrl,
      apiToken: config.apiToken,
      lastError: String(err?.message || "Falha de conexão"),
    });
    return { queuedOffline: true, requestId: reqId };
  }
};

export const submitSurveyResponseToDrive = async (surveyData: {
  surveyId: string;
  surveyName: string;
  leadName?: string;
  leadWhatsapp?: string;
  leadEmail?: string;
  leadCompany?: string;
  score?: number;
  temperature?: string;
  answers: Record<string, any>;
  questions?: Array<{ id: string; question: string }>;
  requestId?: string;
}): Promise<any> => {
  const reqId = surveyData.requestId || generateRequestId("srv");
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  const reqPayload = {
    action: "SUBMIT_SURVEY_RESPONSE",
    fastIngest: false,
    requestId: reqId,
    surveyResponse: surveyData,
    data: {
      requestId: reqId,
      surveyResponse: surveyData,
      timestamp: new Date().toISOString(),
    },
  };
  if (!cleanUrl) {
    await enqueueOfflineRequest({
      action: "SUBMIT_SURVEY_RESPONSE",
      label: `Pesquisa: ${surveyData.surveyName || "Sem nome"}`,
      payload: reqPayload,
      requestId: reqId,
      lastError: "URL do Apps Script ainda não configurada.",
    });
    return { queuedOffline: true, requestId: reqId };
  }

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      ...reqPayload,
    });
  } catch (err: any) {
    console.warn("Pesquisa salva na fila offline (IndexedDB) para reenvio automático:", err);
    await enqueueOfflineRequest({
      action: "SUBMIT_SURVEY_RESPONSE",
      label: `Pesquisa: ${surveyData.surveyName || "Sem nome"}`,
      payload: reqPayload,
      requestId: reqId,
      targetUrl: cleanUrl,
      apiToken: config.apiToken,
      lastError: String(err?.message || "Falha de conexão"),
    });
    return { queuedOffline: true, requestId: reqId };
  }
};

export const clearLpTestDataInDrive = async (
  lpId: string,
  lpTitle?: string
): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "CLEAR_LP_TEST_DATA",
      landingPageId: lpId,
      landingPageTitle: lpTitle || "",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao limpar dados de teste da LP no Google Drive:", err);
    return null;
  }
};

// =========================================================================
// DELEÇÕES DIRETAS NO GOOGLE DRIVE E GOOGLE SHEETS
// =========================================================================

export const deleteLandingPageFromDrive = async (
  ids: string | string[],
  slug?: string,
  title?: string
): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const idArray = Array.isArray(ids) ? ids : [ids];
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  if (inMemoryDatabaseRoot) {
    const idSet = new Set(idArray);
    if (Array.isArray(inMemoryDatabaseRoot.landingPages)) {
      inMemoryDatabaseRoot.landingPages = inMemoryDatabaseRoot.landingPages.filter(
        (p: any) => {
          if (!p) return false;
          if (p.id && idSet.has(p.id)) return false;
          if (p.slug && idSet.has(p.slug)) return false;
          if (slug && p.slug && p.slug.toLowerCase() === slug.toLowerCase())
            return false;
          if (
            title &&
            (p.title || p.name) &&
            (p.title || p.name).toLowerCase() === title.toLowerCase()
          )
            return false;
          return true;
        }
      );
    }
    if (
      inMemoryDatabaseRoot.activePreviewPage &&
      (idSet.has(inMemoryDatabaseRoot.activePreviewPage.id) ||
        (slug &&
          inMemoryDatabaseRoot.activePreviewPage.slug?.toLowerCase() ===
            slug.toLowerCase()))
    ) {
      inMemoryDatabaseRoot.activePreviewPage = null;
    }
  }

  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "DELETE_LANDING_PAGE",
      ids: idArray,
      slug: slug || "",
      landingPageTitle: title || "",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao deletar Landing Page do Google Drive/Sheets:", err);
    return null;
  }
};

export const deleteLeadFromDrive = async (
  ids: string | string[],
  email?: string,
  whatsapp?: string
): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const idArray = Array.isArray(ids) ? ids : [ids];
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  if (inMemoryDatabaseRoot) {
    const idSet = new Set(idArray);
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (whatsapp || "").replace(/\D/g, "");
    const keepLead = (l: any) => {
      if (!l) return false;
      const lId = l.id || l["ID Lead"];
      const lEmail = l.email || l["E-mail"] || l.Email || "";
      const lWhats = l.whatsapp || l["WhatsApp"] || "";
      if (lId && idSet.has(lId)) return false;
      if (cleanEmail && lEmail && lEmail.trim().toLowerCase() === cleanEmail)
        return false;
      if (
        cleanPhone &&
        cleanPhone.length >= 8 &&
        lWhats &&
        lWhats.replace(/\D/g, "") === cleanPhone
      )
        return false;
      return true;
    };
    if (Array.isArray(inMemoryDatabaseRoot.leads)) {
      inMemoryDatabaseRoot.leads = inMemoryDatabaseRoot.leads.filter(keepLead);
    }
    if (Array.isArray(inMemoryDatabaseRoot.leads_landing_pages)) {
      inMemoryDatabaseRoot.leads_landing_pages =
        inMemoryDatabaseRoot.leads_landing_pages.filter(keepLead);
    }
  }

  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "DELETE_LEAD",
      ids: idArray,
      email: email || "",
      whatsapp: whatsapp || "",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao deletar lead do Google Drive/Sheets:", err);
    return null;
  }
};

export const deleteProductFromDrive = async (id: string): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  if (inMemoryDatabaseRoot && Array.isArray(inMemoryDatabaseRoot.products)) {
    inMemoryDatabaseRoot.products = inMemoryDatabaseRoot.products.filter(
      (p: any) => p && p.id !== id
    );
  }

  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "DELETE_PRODUCT",
      productId: id,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao deletar produto do Google Drive:", err);
    return null;
  }
};

export const deleteTaskFromDrive = async (id: string): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  if (inMemoryDatabaseRoot && Array.isArray(inMemoryDatabaseRoot.tasks)) {
    inMemoryDatabaseRoot.tasks = inMemoryDatabaseRoot.tasks.filter(
      (t: any) => t && t.id !== id
    );
  }

  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "DELETE_TASK",
      taskId: id,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao deletar tarefa do Google Drive:", err);
    return null;
  }
};

export const deleteSurveyFromDrive = async (
  id: string,
  name?: string
): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );

  if (inMemoryDatabaseRoot && Array.isArray(inMemoryDatabaseRoot.surveys)) {
    inMemoryDatabaseRoot.surveys = inMemoryDatabaseRoot.surveys.filter(
      (s: any) =>
        s &&
        s.id !== id &&
        (!name || (s.name && s.name.toLowerCase() !== name.toLowerCase()))
    );
  }

  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "DELETE_SURVEY",
      surveyId: id,
      surveyName: name || "",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao deletar pesquisa do Google Drive:", err);
    return null;
  }
};

export const cleanDatabaseKeepOneInDrive = async (
  keepId: string
): Promise<any> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;

  try {
    return await executeDriveRequest({
      targetUrl: cleanUrl,
      action: "CLEAN_DATABASE_KEEP_ONE",
      keepId,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Aviso ao limpar banco no Google Drive:", err);
    return null;
  }
};

export interface ResetSystemDriveResult {
  checkpointFileName?: string;
  spreadsheetBackupName?: string;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  data?: any;
  version?: string;
}

export const resetSystemInDrive = async (
  clientBackup?: any,
  customUrl?: string
): Promise<ResetSystemDriveResult> => {
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    customUrl || config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) {
    throw new Error("URL do Google Apps Script não configurada.");
  }

  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    action: "RESET_SYSTEM",
    clientBackup: clientBackup || inMemoryDatabaseRoot || {},
    timestamp: new Date().toISOString(),
    timeoutMs: 50000,
  });

  if (!res || res.status === "error") {
    throw new Error(
      res?.message || "Falha ao executar RESET_SYSTEM no Google Apps Script."
    );
  }

  if (res.version) {
    detectedGasVersion = String(res.version);
  }

  if (res.data && typeof res.data === "object") {
    saveLocalDatabaseRoot(res.data);
    saveDriveConfig(
      {
        lastSyncTimestamp: Date.now(),
        syncStatus: "synced",
        ...(res.spreadsheetUrl ? { spreadsheetUrl: res.spreadsheetUrl } : {}),
        ...(res.spreadsheetName ? { spreadsheetName: res.spreadsheetName } : {}),
      },
      false
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("salead_drive_synced", { detail: res.data })
      );
    }
  }

  return {
    checkpointFileName: res.checkpointFileName,
    spreadsheetBackupName: res.spreadsheetBackupName,
    spreadsheetUrl: res.spreadsheetUrl,
    spreadsheetName: res.spreadsheetName,
    data: res.data,
    version: res.version,
  };
};

// =========================================================================
// MOTOR INBOX v4.0 + FILA PERSISTENTE INDEXEDDB + CONSOLIDADOR EM LOTE
// =========================================================================

export interface InboxQueueStatusResult {
  status: string;
  pending: number;
  processed: number;
  errors: number;
  triggerActive: boolean;
  checkedAt?: string;
}

export const submitBookingToInboxDrive = async (
  booking: Record<string, any>,
  requestId?: string
): Promise<any> => {
  const reqId = requestId || generateRequestId("bk");
  let config = getDriveConfig();
  if (!config.webappUrl) {
    config = await initializeSharedDriveConfig();
  }
  const cleanUrl = cleanWebAppUrl(
    config.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  const reqPayload = {
    action: "BOOKING_CREATE",
    requestId: reqId,
    booking,
    data: { requestId: reqId, booking },
  };
  if (!cleanUrl) {
    await enqueueOfflineRequest({
      action: "BOOKING_CREATE",
      label: `Agendamento: ${booking.evento_nome || booking.protocolo || "Novo"}`,
      payload: reqPayload,
      requestId: reqId,
      lastError: "URL do Apps Script ainda não configurada.",
    });
    return { queuedOffline: true, requestId: reqId };
  }
  try {
    return await executeDriveRequest({ targetUrl: cleanUrl, ...reqPayload });
  } catch (err: any) {
    await enqueueOfflineRequest({
      action: "BOOKING_CREATE",
      label: `Agendamento: ${booking.evento_nome || booking.protocolo || "Novo"}`,
      payload: reqPayload,
      requestId: reqId,
      targetUrl: cleanUrl,
      apiToken: config.apiToken,
      lastError: String(err?.message || "Falha de conexão"),
    });
    return { queuedOffline: true, requestId: reqId };
  }
};

export const getInboxStatus = async (override?: {
  targetUrl?: string;
  apiToken?: string;
}): Promise<InboxQueueStatusResult | null> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    override?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return null;
  try {
    const res = await executeDriveRequest({
      targetUrl: cleanUrl,
      apiToken: override?.apiToken ?? cfg.apiToken,
      action: "INBOX_STATUS",
    });
    if (!res || res.status === "error") return null;
    return {
      status: res.status || "success",
      pending: Number(res.pending) || 0,
      processed: Number(res.processed) || 0,
      errors: Number(res.errors) || 0,
      triggerActive: Boolean(res.triggerActive),
      checkedAt: res.checkedAt,
    };
  } catch {
    return null;
  }
};

export const processInboxNow = async (
  maxItems = 100,
  override?: { targetUrl?: string; apiToken?: string }
): Promise<any> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    override?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) {
    throw new Error("Configure a URL do Google Apps Script antes de consolidar o Inbox.");
  }
  return await executeDriveRequest({
    targetUrl: cleanUrl,
    apiToken: override?.apiToken ?? cfg.apiToken,
    action: "PROCESS_INBOX_NOW",
    maxItems,
    timeoutMs: 55000,
  });
};

export const setupInboxTrigger = async (override?: {
  targetUrl?: string;
  apiToken?: string;
}): Promise<any> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    override?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) {
    throw new Error("Configure a URL do Google Apps Script antes de ativar o gatilho.");
  }
  return await executeDriveRequest({
    targetUrl: cleanUrl,
    apiToken: override?.apiToken ?? cfg.apiToken,
    action: "SETUP_INBOX_TRIGGER",
  });
};

export const setupSlaAutomationTrigger = async (override?: {
  targetUrl?: string;
  apiToken?: string;
}): Promise<any> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    override?.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) {
    throw new Error("Configure a URL do Google Apps Script antes de ativar o monitor de SLA.");
  }
  return await executeDriveRequest({
    targetUrl: cleanUrl,
    apiToken: override?.apiToken ?? cfg.apiToken,
    action: "SETUP_SLA_AUTOMATION_TRIGGER",
  });
};

const sendQueuedOfflineItem = async (item: {
  id: string;
  payload: Record<string, any>;
  targetUrl?: string;
  apiToken?: string;
}): Promise<boolean> => {
  const cfg = getDriveConfig();
  const cleanUrl = cleanWebAppUrl(
    item.targetUrl || cfg.webappUrl || getGlobalGasConfig().WEBAPP_URL
  );
  if (!cleanUrl) return false;
  const res = await executeDriveRequest({
    targetUrl: cleanUrl,
    apiToken: item.apiToken ?? cfg.apiToken,
    ...item.payload,
  });
  return Boolean(res && res.status !== "error" && res.status !== "busy");
};

export const flushOfflineDriveQueue = async (): Promise<FlushResult> => {
  return await flushOfflineQueue(sendQueuedOfflineItem);
};

if (typeof window !== "undefined") {
  initOfflineQueueAutoFlush(sendQueuedOfflineItem);
}


