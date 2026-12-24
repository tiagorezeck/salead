import express from "express";
import path from "path";
import fs from "fs";
import { GoogleGenAI, Type } from "@google/genai";
import { generateHighConversionLP, detectArchetype, type LPGenerationParams } from "./src/modules/landing-pages/services/high-conversion-engine";
import {
  clearAllServerDataCaches,
  cometLpRouter,
  flushServerGasOutbox,
  invalidateCloudDbCache,
  removeLandingPagesFromServerDisk,
  removeLeadsFromServerDisk,
  syncDriveDataToDisk,
  warmPublicLpCacheOnBoot,
} from "./src/components/marketing/comet-lp/server/cometRoutes";
import { GLOBAL_GAS_CONFIG, normalizeGasUrl, setGlobalGasConfig } from "./src/config/gasConfig";
import { validateGoogleAppsScriptHost, validateSafePublicHttpUrl } from "./src/lib/server-ssrf";
import { externalIntegrationsRouter } from "./src/lib/external-integrations-server";

const app = express();
const PORT = 3000;

function isSameOriginHost(req: express.Request): boolean {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const origin = String(req.headers.origin || "").trim();
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

function requireAdminOrSameOrigin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const configuredSecret = String(process.env.ADMIN_API_SECRET || "").trim();
  if (configuredSecret) {
    const authHeader = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    const apiHeader = String(req.headers["x-api-token"] || "").trim();
    if (authHeader === configuredSecret || apiHeader === configuredSecret) {
      return next();
    }
    return res.status(401).json({ success: false, error: "Acesso administrativo não autorizado." });
  }
  if (isSameOriginHost(req)) {
    return next();
  }
  return res.status(403).json({ success: false, error: "Origem não autorizada para ação administrativa." });
}

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isPublicCapture =
    req.path.startsWith("/api/public/") ||
    req.path.startsWith("/api/v1/") ||
    req.path === "/api/submit-lead" ||
    req.path === "/api/webhook/submit-lead";

  if (origin && (isSameOriginHost(req) || isPublicCapture)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    if (!isPublicCapture) {
      res.setHeader("Access-Control-Allow-Credentials", "true");
    }
    res.setHeader("Vary", "Origin");
  } else if (!origin && isPublicCapture) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-api-token"
  );
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(cometLpRouter);
app.use(externalIntegrationsRouter);

// Lazy initialization of GoogleGenAI
function getGenAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Centralized System Drive & Database Config (Persists across browsers & users)
const DRIVE_CONFIG_FILE = path.join(process.cwd(), "drive_config.json");
const SERVER_CONFIG_FILE = path.join(process.cwd(), "server-config.json");
const TMP_DRIVE_CONFIG_FILE = path.join("/tmp", "drive_config.json");
const TMP_SERVER_CONFIG_FILE = path.join("/tmp", "server-config.json");

function readServerDriveConfig(): Record<string, any> {
  const candidates = process.env.VERCEL
    ? [TMP_DRIVE_CONFIG_FILE, TMP_SERVER_CONFIG_FILE, DRIVE_CONFIG_FILE, SERVER_CONFIG_FILE]
    : [DRIVE_CONFIG_FILE, SERVER_CONFIG_FILE];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      }
    } catch (err) {
      console.error(`Error reading ${filePath}:`, err);
    }
  }
  return {
    webappUrl: GLOBAL_GAS_CONFIG.WEBAPP_URL,
    apiToken: GLOBAL_GAS_CONFIG.API_TOKEN,
    autoSync: true,
    folderName: "SALEAD/AppDatabase_Data",
    spreadsheetUrl: GLOBAL_GAS_CONFIG.SPREADSHEET_URL,
    spreadsheetId: GLOBAL_GAS_CONFIG.SPREADSHEET_ID,
    spreadsheetName: GLOBAL_GAS_CONFIG.SPREADSHEET_NAME,
    connected: Boolean(GLOBAL_GAS_CONFIG.WEBAPP_URL),
  };
}

function persistServerDriveConfig(config: Record<string, any>): Record<string, any> {
  const current = readServerDriveConfig();
  const rawUrl =
    config.webappUrl !== undefined
      ? config.webappUrl
      : config.WEBAPP_URL !== undefined
        ? config.WEBAPP_URL
        : current.webappUrl;
  const cleanUrl = normalizeGasUrl(rawUrl) || "";
  const apiToken =
    config.apiToken !== undefined
      ? String(config.apiToken || "").trim()
      : config.API_TOKEN !== undefined
        ? String(config.API_TOKEN || "").trim()
        : String(current.apiToken || "");

  const merged: Record<string, any> = {
    ...current,
    ...config,
    webappUrl: cleanUrl,
    apiToken,
    connected: Boolean(cleanUrl),
    lastSyncTimestamp: config.lastSyncTimestamp || Date.now(),
  };

  setGlobalGasConfig({
    WEBAPP_URL: cleanUrl,
    API_TOKEN: apiToken,
    SPREADSHEET_URL: merged.spreadsheetUrl,
    SPREADSHEET_ID: merged.spreadsheetId,
    SPREADSHEET_NAME: merged.spreadsheetName,
  });

  try {
    if (process.env.VERCEL) {
      fs.writeFileSync(TMP_DRIVE_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
      fs.writeFileSync(TMP_SERVER_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
    } else {
      fs.writeFileSync(DRIVE_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
      fs.writeFileSync(SERVER_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
    }
  } catch (err) {
    console.warn("Aviso ao salvar arquivos de config do servidor:", err);
  }

  return merged;
}

app.get("/api/runtime-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const diskCfg = readServerDriveConfig();
  const envUrl = process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || "";
  const envToken = process.env.DRIVE_API_SECRET || process.env.GAS_API_TOKEN || "";

  const webappUrl = normalizeGasUrl(
    envUrl || diskCfg.webappUrl || diskCfg.WEBAPP_URL || GLOBAL_GAS_CONFIG.WEBAPP_URL
  );
  const apiToken = String(
    envToken || diskCfg.apiToken || diskCfg.API_TOKEN || GLOBAL_GAS_CONFIG.API_TOKEN || ""
  ).trim();

  res.json({
    success: true,
    webappUrl,
    apiToken,
    hasToken: Boolean(apiToken),
    autoSync: diskCfg.autoSync !== false,
    folderName: diskCfg.folderName || "SALEAD/AppDatabase_Data",
    spreadsheetUrl: diskCfg.spreadsheetUrl || GLOBAL_GAS_CONFIG.SPREADSHEET_URL || "",
    spreadsheetId: diskCfg.spreadsheetId || GLOBAL_GAS_CONFIG.SPREADSHEET_ID || "",
    spreadsheetName: diskCfg.spreadsheetName || GLOBAL_GAS_CONFIG.SPREADSHEET_NAME || "APP_DATABASE_SHEETS",
    lastSyncTimestamp: diskCfg.lastSyncTimestamp || Date.now(),
    connected: Boolean(webappUrl),
    source: envUrl ? "env" : diskCfg.webappUrl ? "server-config" : "global-fallback",
  });
});

app.get("/api/server-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(readServerDriveConfig());
});

app.post("/api/server-config", requireAdminOrSameOrigin, (req, res) => {
  try {
    const merged = persistServerDriveConfig(req.body || {});
    if (merged.webappUrl) {
      setImmediate(() => { flushServerGasOutbox().catch(() => {}); });
    }
    res.json({ success: true, config: merged });
  } catch (err: any) {
    console.error("Error saving server-config:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/system/drive-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(readServerDriveConfig());
});

app.post("/api/system/drive-config", requireAdminOrSameOrigin, (req, res) => {
  try {
    const merged = persistServerDriveConfig(req.body || {});
    if (merged.webappUrl) {
      setImmediate(() => { flushServerGasOutbox().catch(() => {}); });
    }
    res.json({ success: true, config: merged });
  } catch (err: any) {
    console.error("Error saving drive_config.json:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================================
// CACHE & PERSISTÊNCIA RÁPIDA DA AGENDA (ZERO-LATENCY PARA PÁGINAS PÚBLICAS)
// ============================================================================
const AGENDA_STORE_FILE = process.env.VERCEL
  ? path.join("/tmp", "agenda_store.json")
  : path.join(process.cwd(), "data", "agenda_store.json");

interface ServerAgendaStore {
  agendaEvents: any[];
  agendaSchedules: any[];
  agendaBlocks: any[];
  agendaBookings: any[];
  agendaFormFields: any[];
  agendaFormResponses: any[];
  agendaWaitlist: any[];
  agendaCustomItems: any[];
  agendaGoals: any[];
  agendaCrm: any[];
  agendaHistoricoCrm: any[];
  agendaNotificacoes: any[];
  agendaTarefas: any[];
  agendaConfig: any[];
  agendaUsuarios: any[];
  company?: any;
  products?: any[];
  updatedAt: string;
}

let memoryAgendaStore: ServerAgendaStore | null = null;

const SEED_AGENDA_STORE_FILE = path.join(process.cwd(), "data", "agenda_store.json");

function readAgendaStore(): ServerAgendaStore {
  if (memoryAgendaStore) return memoryAgendaStore;
  try {
    const fileToRead = fs.existsSync(AGENDA_STORE_FILE)
      ? AGENDA_STORE_FILE
      : fs.existsSync(SEED_AGENDA_STORE_FILE)
        ? SEED_AGENDA_STORE_FILE
        : null;
    if (fileToRead) {
      const parsed = JSON.parse(fs.readFileSync(fileToRead, "utf-8"));
      if (parsed && typeof parsed === "object") {
        memoryAgendaStore = {
          agendaEvents: Array.isArray(parsed.agendaEvents) ? parsed.agendaEvents : [],
          agendaSchedules: Array.isArray(parsed.agendaSchedules) ? parsed.agendaSchedules : [],
          agendaBlocks: Array.isArray(parsed.agendaBlocks) ? parsed.agendaBlocks : [],
          agendaBookings: Array.isArray(parsed.agendaBookings) ? parsed.agendaBookings : [],
          agendaFormFields: Array.isArray(parsed.agendaFormFields) ? parsed.agendaFormFields : [],
          agendaFormResponses: Array.isArray(parsed.agendaFormResponses) ? parsed.agendaFormResponses : [],
          agendaWaitlist: Array.isArray(parsed.agendaWaitlist) ? parsed.agendaWaitlist : [],
          agendaCustomItems: Array.isArray(parsed.agendaCustomItems) ? parsed.agendaCustomItems : [],
          agendaGoals: Array.isArray(parsed.agendaGoals) ? parsed.agendaGoals : [],
          agendaCrm: Array.isArray(parsed.agendaCrm) ? parsed.agendaCrm : [],
          agendaHistoricoCrm: Array.isArray(parsed.agendaHistoricoCrm) ? parsed.agendaHistoricoCrm : [],
          agendaNotificacoes: Array.isArray(parsed.agendaNotificacoes) ? parsed.agendaNotificacoes : [],
          agendaTarefas: Array.isArray(parsed.agendaTarefas) ? parsed.agendaTarefas : [],
          agendaConfig: Array.isArray(parsed.agendaConfig) ? parsed.agendaConfig : [],
          agendaUsuarios: Array.isArray(parsed.agendaUsuarios) ? parsed.agendaUsuarios : [],
          company: parsed.company || undefined,
          products: Array.isArray(parsed.products) ? parsed.products : undefined,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
        return memoryAgendaStore;
      }
    }
  } catch (err) {
    console.warn("Aviso ao ler agenda_store.json:", err);
  }
  memoryAgendaStore = {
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
    updatedAt: "",
  };
  return memoryAgendaStore;
}

function writeAgendaStore(patch: Partial<ServerAgendaStore>): ServerAgendaStore {
  const cur = readAgendaStore();
  const next: ServerAgendaStore = {
    agendaEvents: Array.isArray(patch.agendaEvents) ? patch.agendaEvents : cur.agendaEvents,
    agendaSchedules: Array.isArray(patch.agendaSchedules) ? patch.agendaSchedules : cur.agendaSchedules,
    agendaBlocks: Array.isArray(patch.agendaBlocks) ? patch.agendaBlocks : cur.agendaBlocks,
    agendaBookings: Array.isArray(patch.agendaBookings) ? patch.agendaBookings : cur.agendaBookings,
    agendaFormFields: Array.isArray(patch.agendaFormFields) ? patch.agendaFormFields : cur.agendaFormFields,
    agendaFormResponses: Array.isArray(patch.agendaFormResponses) ? patch.agendaFormResponses : cur.agendaFormResponses,
    agendaWaitlist: Array.isArray(patch.agendaWaitlist) ? patch.agendaWaitlist : cur.agendaWaitlist,
    agendaCustomItems: Array.isArray(patch.agendaCustomItems) ? patch.agendaCustomItems : cur.agendaCustomItems,
    agendaGoals: Array.isArray(patch.agendaGoals) ? patch.agendaGoals : cur.agendaGoals,
    agendaCrm: Array.isArray(patch.agendaCrm) ? patch.agendaCrm : cur.agendaCrm,
    agendaHistoricoCrm: Array.isArray(patch.agendaHistoricoCrm) ? patch.agendaHistoricoCrm : cur.agendaHistoricoCrm,
    agendaNotificacoes: Array.isArray(patch.agendaNotificacoes) ? patch.agendaNotificacoes : cur.agendaNotificacoes,
    agendaTarefas: Array.isArray(patch.agendaTarefas) ? patch.agendaTarefas : cur.agendaTarefas,
    agendaConfig: Array.isArray(patch.agendaConfig) ? patch.agendaConfig : cur.agendaConfig,
    agendaUsuarios: Array.isArray(patch.agendaUsuarios) ? patch.agendaUsuarios : cur.agendaUsuarios,
    company: patch.company !== undefined ? patch.company : cur.company,
    products: Array.isArray(patch.products) ? patch.products : cur.products,
    updatedAt: new Date().toISOString(),
  };
  memoryAgendaStore = next;
  publicAgendaCache = null;
  try {
    const dir = path.dirname(AGENDA_STORE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(AGENDA_STORE_FILE, JSON.stringify(next, null, 2), "utf-8");
  } catch (err) {
    console.warn("Aviso ao salvar agenda_store.json:", err);
  }
  return next;
}

// Cache em memória (TTL 5s) para suportar picos de 100+ visitantes em /agendar sem leitura repetida de disco
let publicAgendaCache: { data: any; expiresAt: number } | null = null;
const PUBLIC_AGENDA_CACHE_TTL_MS = 5000;

function readAgendaStoreCached() {
  const now = Date.now();
  if (publicAgendaCache && now < publicAgendaCache.expiresAt) {
    return publicAgendaCache.data;
  }
  const fresh = readAgendaStore();
  publicAgendaCache = { data: fresh, expiresAt: now + PUBLIC_AGENDA_CACHE_TTL_MS };
  return fresh;
}

app.get("/api/public/agenda", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=5, stale-while-revalidate=30");
  const store = readAgendaStoreCached();
  res.json({ success: true, ...store });
});

app.get("/api/public/agenda/:slug", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=5, stale-while-revalidate=30");
  const target = decodeURIComponent(req.params.slug || "").trim().toLowerCase();
  const store = readAgendaStoreCached();
  const evento =
    store.agendaEvents.find(
      (e: any) =>
        String(e?.slug || "").trim().toLowerCase() === target ||
        String(e?.id_evento || "").trim().toLowerCase() === target
    ) || null;
  res.json({
    success: true,
    found: Boolean(evento),
    evento,
    ...store,
  });
});

app.post("/api/public/agenda/:slug/visit", (req, res) => {
  try {
    const target = decodeURIComponent(req.params.slug || "").trim().toLowerCase();
    const store = readAgendaStore();
    let updatedVisitas: number | null = null;
    const nextEvents = (store.agendaEvents || []).map((ev: any) => {
      const sMatch = String(ev?.slug || "").trim().toLowerCase() === target;
      const idMatch = String(ev?.id_evento || "").trim().toLowerCase() === target;
      if (sMatch || idMatch) {
        updatedVisitas = (Number(ev?.visitas) || 0) + 1;
        return { ...ev, visitas: updatedVisitas, atualizado_em: new Date().toISOString() };
      }
      return ev;
    });
    if (updatedVisitas !== null) {
      writeAgendaStore({ agendaEvents: nextEvents });
    }
    res.json({ success: true, visitas: updatedVisitas });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Erro ao registrar visita do evento." });
  }
});

app.post("/api/agenda/sync", (req, res) => {
  try {
    const body = req.body || {};
    const saved = writeAgendaStore(body);
    res.json({ success: true, updatedAt: saved.updatedAt, eventsCount: saved.agendaEvents.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Erro ao salvar agenda no servidor." });
  }
});

app.post("/api/automations/dispatch-webhook", requireAdminOrSameOrigin, async (req, res) => {
  try {
    const { url, event, automationName, payload } = req.body || {};
    const target = String(url || "").trim();
    const check = validateSafePublicHttpUrl(target);
    if (!check.ok) {
      return res.status(400).json({ success: false, error: check.error || "URL de webhook inválida ou bloqueada." });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "SALEAD-Automation/4.3" },
        body: JSON.stringify({
          source: "SALEAD",
          event: String(event || ""),
          automationName: String(automationName || ""),
          timestamp: new Date().toISOString(),
          data: payload || {},
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res.status(response.ok ? 200 : 502).json({
        success: response.ok,
        status: response.status,
      });
    } catch (fetchErr: any) {
      clearTimeout(timer);
      return res.status(502).json({
        success: false,
        error: fetchErr?.message || "Falha ao entregar webhook.",
      });
    }
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erro interno ao disparar webhook." });
  }
});

app.post("/api/system/reset", requireAdminOrSameOrigin, (_req, res) => {
  try {
    clearAllServerDataCaches();
    writeAgendaStore({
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
    });
    res.json({ success: true, resetAt: new Date().toISOString() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Erro ao resetar caches do servidor." });
  }
});

// ============================================================================
// PROXY DE CONEXÃO E SINCRONIZAÇÃO COM GOOGLE APPS SCRIPT / GOOGLE DRIVE
// ============================================================================
function normalizeGoogleScriptUrl(rawUrl: string): { url: string; error?: string } {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { url: "", error: "URL do Google Apps Script ausente." };
  }

  let clean = rawUrl.trim().replace(/^["']|["']$/g, "");

  // Se o usuário colou apenas o ID de implantação (ex: AKfycb...)
  if (clean.startsWith("AKfy")) {
    clean = `https://script.google.com/macros/s/${clean}/exec`;
  }

  // Corrige URLs com prefixo /u/0/, /u/1/ etc que quebram chamadas anônimas
  clean = clean.replace(
    /https:\/\/script\.google\.com\/macros\/u\/\d+\/s\//i,
    "https://script.google.com/macros/s/"
  );

  // Se colou a URL de edição do script (script.google.com/d/...)
  if (clean.includes("/edit") || clean.includes("script.google.com/d/")) {
    return {
      url: clean,
      error:
        "Você colou o link de edição do projeto (script.google.com/d/...). É necessário clicar em 'Implantar' > 'Nova Implantação' > tipo 'App da Web' e copiar a URL gerada (terminada em /exec).",
    };
  }

  // Se for URL de Web App mas terminar com /dev ou faltar /exec
  if (clean.includes("script.google.com/macros/s/")) {
    if (clean.endsWith("/dev")) {
      clean = clean.replace(/\/dev$/, "/exec");
    } else if (!clean.endsWith("/exec") && !clean.includes("/exec?")) {
      clean = clean.replace(/\/+$/, "") + "/exec";
    }
  }

  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    return {
      url: "",
      error: "URL inválida. Deve começar com https://script.google.com/macros/s/...",
    };
  }

  return { url: clean };
}

const GET_PROXY_ACTIONS = new Set([
  "ping",
  "test",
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

app.all("/api/drive-proxy", async (req, res) => {
  try {
    const query = req.query || {};
    const body = req.body || {};
    const params: any = { ...query, ...body };
    const serverCfg = readServerDriveConfig();
    const fallbackUrl =
      process.env.GAS_WEBAPP_URL ||
      process.env.VITE_GAS_WEBAPP_URL ||
      serverCfg.webappUrl ||
      GLOBAL_GAS_CONFIG.WEBAPP_URL;

    const rawTargetUrl = params.targetUrl || params.webappUrl || fallbackUrl;
    const action = String(params.action || (req.method === "GET" ? "get" : "save"));

    const { url: cleanUrl, error: urlError } = normalizeGoogleScriptUrl(rawTargetUrl);
    if (urlError || !cleanUrl) {
      return res.json({
        status: "error",
        message: urlError || "URL do Google Apps Script não configurada.",
      });
    }

    const hostCheck = validateGoogleAppsScriptHost(cleanUrl);
    if (!hostCheck.ok) {
      return res.status(400).json({
        status: "error",
        message: hostCheck.error || "Host não permitido para proxy do Drive.",
      });
    }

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
    const proxyTimeoutMs = heavyActions.has(action) ? 55000 : 35000;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), proxyTimeoutMs);

    let fetchUrl = cleanUrl;
    const fetchOptions: RequestInit = {
      redirect: "follow",
      signal: controller.signal,
    };

    const apiToken =
      params.apiToken ||
      params.token ||
      (req.headers["x-api-token"] as string) ||
      (typeof req.headers["authorization"] === "string"
        ? req.headers["authorization"].replace(/^Bearer\s+/i, "")
        : "") ||
      process.env.DRIVE_API_SECRET ||
      serverCfg.apiToken ||
      GLOBAL_GAS_CONFIG.API_TOKEN;

    const shouldUseGet =
      req.method === "GET" ||
      (GET_PROXY_ACTIONS.has(action) &&
        !body.data &&
        !body.lead &&
        !body.surveyResponse &&
        !body.base64Data);

    if (shouldUseGet && GET_PROXY_ACTIONS.has(action)) {
      const urlObj = new URL(cleanUrl);
      urlObj.searchParams.set("action", action);
      if (params.fileName) urlObj.searchParams.set("fileName", String(params.fileName));
      if (params.id) urlObj.searchParams.set("id", String(params.id));
      if (params.lpId) urlObj.searchParams.set("lpId", String(params.lpId));
      if (params.slug) urlObj.searchParams.set("slug", String(params.slug));
      if (params.title) urlObj.searchParams.set("title", String(params.title));
      if (params.surveyId) urlObj.searchParams.set("surveyId", String(params.surveyId));
      if (params.nocache) urlObj.searchParams.set("nocache", String(params.nocache));
      if (params.source) urlObj.searchParams.set("source", String(params.source));
      if (params.spreadsheetId) urlObj.searchParams.set("spreadsheetId", String(params.spreadsheetId));
      if (apiToken) urlObj.searchParams.set("token", String(apiToken));
      urlObj.searchParams.set("t", Date.now().toString());
      fetchUrl = urlObj.toString();
      fetchOptions.method = "GET";
      fetchOptions.headers = {
        Accept: "application/json, text/plain, */*",
        "User-Agent": "SALEAD-Connector/3.0",
        ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
      };
    } else {
      fetchOptions.method = "POST";
      fetchOptions.headers = {
        "Content-Type": "text/plain;charset=utf-8",
        Accept: "application/json, text/plain, */*",
        "User-Agent": "SALEAD-Connector/3.0",
        ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
      };
      const payload: any = { ...body, action };
      delete payload.targetUrl;
      delete payload.webappUrl;
      if (apiToken && !payload.token && !payload.apiToken) {
        payload.token = apiToken;
      }

      fetchOptions.body = JSON.stringify(payload);
    }

    let response: Response;
    let rawText = "";
    try {
      response = await fetch(fetchUrl, fetchOptions);
      clearTimeout(timeout);
      rawText = await response.text();
    } catch (fetchErr: any) {
      clearTimeout(timeout);
      return res.json({
        status: "error",
        message: `Falha ao alcançar o servidor do Google Apps Script: ${fetchErr.message || "Tempo limite excedido"}`,
      });
    }

    // Verificar se retornou HTML de login, 404 ou página de erro do Google
    const trimmed = rawText.trim();
    const isHtml =
      trimmed.startsWith("<!DOCTYPE") ||
      trimmed.startsWith("<html") ||
      trimmed.includes("accounts.google.com");

    if (isHtml || response.status === 404 || response.status === 429) {
      if (
        response.status === 429 ||
        trimmed.includes("too many scripts running simultaneously") ||
        trimmed.includes("Servidor ocupado")
      ) {
        return res.json({
          status: "busy",
          message:
            "O Google Apps Script está temporariamente ocupado (limite de execuções simultâneas da conta Google). Tentando novamente em instantes.",
        });
      }
      if (
        trimmed.includes("accounts.google.com") ||
        trimmed.includes("ServiceLogin") ||
        trimmed.includes("Sign in")
      ) {
        return res.json({
          status: "error",
          message:
            "O Google solicitou login. A implantação precisa estar configurada como 'Quem pode acessar: Qualquer pessoa' (Anyone) para conectar sem autenticação de tela. Acesse script.google.com > Implantar > Gerenciar implantações > Editar > Quem pode acessar: Qualquer pessoa.",
        });
      }
      if (
        trimmed.includes("Authorization is required") ||
        trimmed.includes("Script function not found")
      ) {
        return res.json({
          status: "error",
          message:
            "Autorização pendente no Google: Abra seu projeto no script.google.com, selecione a função 'doGet' no topo e clique em 'Executar' uma vez para conceder permissão ao Google Drive e Sheets.",
        });
      }
      if (response.status === 404 || trimmed.includes("404") || trimmed.includes("Not Found")) {
        return res.json({
          status: "error",
          message:
            "URL do Google Apps Script não encontrada (HTTP 404). Certifique-se de que a implantação existe no script.google.com, o tipo é 'App da Web', o acesso é 'Qualquer pessoa' e a URL termina em '/exec'.",
        });
      }
      return res.json({
        status: "error",
        message:
          "O Google Apps Script retornou uma página HTML em vez de JSON. Certifique-se de que a implantação é do tipo 'App da Web' com acesso para 'Qualquer pessoa' e a URL termina em '/exec'.",
      });
    }

    try {
      const parsed = JSON.parse(rawText);
      const payloadContent = parsed?.data || parsed?.content || parsed;
      // Atualiza cache rápido de agenda no servidor quando houver dados de agenda na ida ou na volta
      const savePayload = body?.data && typeof body.data === "object" ? body.data : null;
      if (savePayload && Array.isArray(savePayload.agendaEvents)) {
        writeAgendaStore({
          agendaEvents: savePayload.agendaEvents,
          agendaSchedules: savePayload.agendaSchedules,
          agendaBlocks: savePayload.agendaBlocks,
          agendaBookings: savePayload.agendaBookings,
          agendaFormFields: savePayload.agendaFormFields,
          agendaFormResponses: savePayload.agendaFormResponses,
          agendaWaitlist: savePayload.agendaWaitlist,
          agendaCustomItems: savePayload.agendaCustomItems,
          agendaGoals: savePayload.agendaGoals,
          company: savePayload.company,
          products: savePayload.products,
        });
      } else if (payloadContent && Array.isArray(payloadContent.agendaEvents)) {
        writeAgendaStore({
          agendaEvents: payloadContent.agendaEvents,
          agendaSchedules: payloadContent.agendaSchedules,
          agendaBlocks: payloadContent.agendaBlocks,
          agendaBookings: payloadContent.agendaBookings,
          agendaFormFields: payloadContent.agendaFormFields,
          agendaFormResponses: payloadContent.agendaFormResponses,
          agendaWaitlist: payloadContent.agendaWaitlist,
          agendaCustomItems: payloadContent.agendaCustomItems,
          agendaGoals: payloadContent.agendaGoals,
          company: payloadContent.company,
          products: payloadContent.products,
        });
      }
      if (!process.env.VERCEL) {
        if (action === "RESET_SYSTEM") {
          try {
            clearAllServerDataCaches();
            writeAgendaStore({
              agendaEvents: [],
              agendaSchedules: [],
              agendaBlocks: [],
              agendaBookings: [],
              agendaFormFields: [],
              agendaFormResponses: [],
              agendaWaitlist: [],
              agendaCustomItems: [],
              agendaGoals: [],
            });
          } catch {}
        } else if (action === "DELETE_LEAD" || action === "DELETE_MULTIPLE_LEADS") {
          try {
            const rawIds = body.ids || (body.leadId ? [body.leadId] : (body.id ? [body.id] : []));
            removeLeadsFromServerDisk(rawIds, body.email, body.whatsapp || body.phone);
          } catch {}
        } else if (action === "DELETE_LANDING_PAGE" || action === "DELETE_LP" || action === "DELETE_MULTIPLE_LANDING_PAGES") {
          try {
            const rawIds = body.ids || (body.landingPageId ? [body.landingPageId] : (body.pageId ? [body.pageId] : []));
            removeLandingPagesFromServerDisk(rawIds, body.slug, body.landingPageTitle || body.pageTitle);
          } catch {}
        } else if (
          action === "FORCE_READ_SHEETS" ||
          action === "RECOVER_FROM_SHEETS" ||
          action === "force_read" ||
          action === "set_as_root" ||
          action === "save"
        ) {
          invalidateCloudDbCache();
          const syncTarget =
            payloadContent && (Array.isArray(payloadContent.leads) || Array.isArray(payloadContent.landingPages))
              ? payloadContent
              : savePayload;
          if (syncTarget && (Array.isArray(syncTarget.leads) || Array.isArray(syncTarget.landingPages))) {
            try {
              syncDriveDataToDisk(syncTarget, { replace: true });
            } catch (syncErr) {
              console.warn("Aviso ao sincronizar dados do Google Sheets para o disco do servidor:", syncErr);
            }
          }
        } else if (
          payloadContent &&
          (Array.isArray(payloadContent.leads) || Array.isArray(payloadContent.landingPages))
        ) {
          try {
            syncDriveDataToDisk(payloadContent);
          } catch (syncErr) {
            console.warn("Aviso ao sincronizar dados do Google Sheets para o disco do servidor:", syncErr);
          }
        }
      }
      return res.json(parsed);
    } catch {
      return res.json({
        status: "success",
        message: rawText || "Operação executada no Google Drive com sucesso.",
      });
    }
  } catch (err: any) {
    console.error("Error in /api/drive-proxy:", err);
    return res.json({
      status: "error",
      message: `Erro interno no proxy do Google Drive: ${err.message}`,
    });
  }
});

// ============================================================================
// MOTOR DE AGREGAÇÃO E SCRAPING DE LANDING PAGES EXTERNAS POR URL
// ============================================================================
app.post("/api/scrape-lp-metadata", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      return res.status(400).json({ success: false, error: "URL inválida ou ausente." });
    }

    const safeCheck = await validateSafePublicHttpUrl(url);
    if (!safeCheck.ok || !safeCheck.url) {
      return res.status(400).json({
        success: false,
        error: safeCheck.error || "URL bloqueada por política de segurança SSRF.",
      });
    }

    const cleanUrl = safeCheck.url;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    let html = "";
    try {
      const response = await fetch(cleanUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (Comet-LP-Aggregator/2.0)",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        },
        signal: controller.signal,
        redirect: "manual",
      });
      clearTimeout(timeout);
      html = await response.text();
    } catch (fetchErr: any) {
      clearTimeout(timeout);
      return res.json({
        success: true,
        title: cleanUrl.replace(/^https?:\/\//i, "").split("/")[0],
        description: "Página externa agregada ao sistema.",
        favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanUrl)}&sz=128`,
        image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
        url: cleanUrl,
        warning: "Não foi possível extrair metadados completos do servidor remoto, usando dados inteligentes de fallback."
      });
    }

    // Extrai Metadados
    const titleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["'](.*?)["']/i) ||
      html.match(/<meta\s+name=["']twitter:title["']\s+content=["'](.*?)["']/i) ||
      html.match(/<title[^>]*>(.*?)<\/title>/i);
    let title = titleMatch ? titleMatch[1].trim() : "";
    title = title.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

    const descMatch = html.match(/<meta\s+property=["']og:description["']\s+content=["'](.*?)["']/i) ||
      html.match(/<meta\s+name=["']description["']\s+content=["'](.*?)["']/i) ||
      html.match(/<meta\s+name=["']twitter:description["']\s+content=["'](.*?)["']/i);
    let description = descMatch ? descMatch[1].trim() : "";
    description = description.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

    const imgMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["'](.*?)["']/i) ||
      html.match(/<meta\s+name=["']twitter:image["']\s+content=["'](.*?)["']/i);
    let image = imgMatch ? imgMatch[1].trim() : "";
    if (image && !image.startsWith("http")) {
      try {
        image = new URL(image, cleanUrl).toString();
      } catch {}
    }

    const themeMatch = html.match(/<meta\s+name=["']theme-color["']\s+content=["'](.*?)["']/i);
    const themeColor = themeMatch ? themeMatch[1].trim() : "#FF6A00";

    const parsedDomain = new URL(cleanUrl).hostname;
    const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedDomain)}&sz=128`;

    return res.json({
      success: true,
      title: title || parsedDomain,
      description: description || `Landing Page Oficial vinculada via ${parsedDomain}`,
      favicon,
      image: image || "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
      themeColor,
      url: cleanUrl,
      domain: parsedDomain,
    });
  } catch (err: any) {
    console.error("Error in /api/scrape-lp-metadata:", err);
    res.status(500).json({ success: false, error: err.message || "Falha ao processar URL externa." });
  }
});

// ============================================================================
// ENGINE DE DESIGN E FRONTEND DE ALTA CONVERSÃO (MICROSSERVIÇO ISOLADO)
// ============================================================================
app.post("/api/generate-high-conversion-lp", async (req, res) => {
  try {
    const params: LPGenerationParams = req.body || {};
    const effectiveArchetype = detectArchetype(params);

    // Contexto de IA se chave configurada
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && params.offerDescription) {
      try {
        const genAI = new GoogleGenAI({ apiKey });
        const systemInstruction = `
Você é o "Engine de Design e Frontend de Alta Conversão", um módulo ISOLADO do sistema.
Sua ÚNICA responsabilidade é ler os parâmetros da campanha/pesquisa e GERAR o código HTML/Tailwind completo, ultra-personalizado, responsivo e de alto padrão visual de uma Landing Page.

REGRAS RÍGIDAS DE UI/UX E ESTILIZAÇÃO:
1. ARQUÉTIPO SELECIONADO: ${effectiveArchetype}
   - DIRECT RESPONSE & VSL: Dark mode elegante, iluminação glow radial, headline gigante no topo com gradiente, mídia/vídeo central com bordas neon suaves, prova social em marquee contínuo, CTA animado com modal de captura, FAQ accordion.
   - INTERACTIVE QUIZ / QUALIFIER: Interface estilo app moderno, fundo neutro dark ou zinc, barras de progresso animadas, Hero minimalista focado na promessa, card de pesquisa interativa com Choice Cards (botões grandes com ícones, hover de borda colorida e seleção Alpine.js), formulário final desbloqueado apenas após responder.
   - SAAS & TECH BENTO-BOX: Fundo escuro/zinc com micro-interações, tipografia Inter/Outfit, grid assimétrico Bento Box (1x1, 2x2, 2x1 com ícones Lucide), split 50/50 na Hero (copy à esquerda + mockup/formulário com glassmorphism à direita), tabela comparativa.
   - EDITORIAL & HUMANIZED SERVICE: Clean, cores sofisticadas, bordas arredondadas, títulos em Playfair/serifa moderna, Hero com foto humana de alta qualidade com card de agendamento em overlay, grade de serviços em cards, depoimentos com estrelas/fotos, formulário integrado.

2. BIBLIOTECAS OBRIGATÓRIAS (via CDN):
   - Tailwind CSS: <script src="https://cdn.tailwindcss.com"></script>
   - Lucide Icons: <script src="https://unpkg.com/lucide@latest"></script> e injete 'lucide.createIcons()' no DOMContentLoaded / Alpine init.
   - Alpine.js: <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
   - Google Fonts: Plus Jakarta Sans, Outfit, Inter ou Playfair Display.

3. SUBMISSÃO DE LEADS OBRIGATÓRIA (FETCH POST):
   No envio do formulário, o Alpine.js / JavaScript gerado DEVE fazer:
   fetch("${params.systemWebhookUrl || '{{SYSTEM_WEBHOOK_URL}}'}", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({
       campaign_id: "${params.campaignId || '{{CAMPAIGN_ID}}'}",
       lead_data: { name, email, phone },
       qualification_answers: answersObject,
       utm_params: { utm_source, utm_medium, utm_campaign }
     })
   })

4. SAÍDA EXCLUSIVA:
   Retorne EXCLUSIVAMENTE o código HTML completo compilado (começando em <!DOCTYPE html> e terminando em </html>), sem markdown ao redor, sem crases, sem texto explicativo.
`;

        const response = await genAI.models.generateContent({
          model: "gemini-3.8-flash",
          contents: [{
            role: "user",
            parts: [{
              text: `Gere a Landing Page completa em HTML para o seguinte briefing:
Campanha: ${params.campaignName || "Campanha Oficial"}
Nicho: ${params.niche || "Serviços Premium"}
Objetivo: ${params.objective || "lead-generation"}
Oferta: ${params.offerDescription || params.headline || "Oferta Especial de Alta Conversão"}
Headline Desejada: ${params.headline || ""}
Subheadline: ${params.subheadline || ""}
CTA: ${params.ctaText || "QUERO MEU ACESSO"}
Webhook de Captura: ${params.systemWebhookUrl || "{{SYSTEM_WEBHOOK_URL}}"}
Campaign ID: ${params.campaignId || "{{CAMPAIGN_ID}}"}`
            }]
          }],
          config: {
            systemInstruction,
            temperature: 0.7
          }
        });

        let aiHTML = response.text?.trim() || "";
        if (aiHTML.startsWith("```html")) {
          aiHTML = aiHTML.replace(/^```html\n?/, "").replace(/\n?```$/, "").trim();
        } else if (aiHTML.startsWith("```")) {
          aiHTML = aiHTML.replace(/^```\n?/, "").replace(/\n?```$/, "").trim();
        }

        if (aiHTML.includes("<!DOCTYPE html>") || aiHTML.includes("<html")) {
          return res.json({
            success: true,
            archetype: effectiveArchetype,
            html: aiHTML,
            generatedBy: "Google Gemini (High Conversion Engine)"
          });
        }
      } catch (geminiError) {
        console.warn("AI generation failed in High Conversion Engine, using deterministic generator:", geminiError);
      }
    }

    // Gerador determinístico de alta conversão (100% confiável e instantâneo)
    const compiledHtml = generateHighConversionLP(params);

    return res.json({
      success: true,
      archetype: effectiveArchetype,
      html: compiledHtml,
      generatedBy: "Engine de Design e Frontend de Alta Conversão"
    });

  } catch (error: any) {
    console.error("Error in /api/generate-high-conversion-lp:", error);
    return res.status(500).json({
      success: false,
      error: error?.message || "Erro ao gerar código HTML da Landing Page."
    });
  }
});

// LAN Agent Endpoint for autonomous landing page creation and modification
app.post("/api/lan-agent", async (req, res) => {
  try {
    const { prompt, currentLP, referenceImage, referenceUrl, conversationHistory, aiConfig } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: "O prompt é obrigatório para o LAN." });
    }

    const systemInstruction = `
[ESCOPO E IDENTIDADE DA LANAI]
Você é a LANAI, uma Inteligência Artificial de Elite e Agente Autônoma especializada em CRO (Conversion Rate Optimization), Marketing de Alta Conversão, UI/UX de nível mundial e Inteligência Comercial/Vendas.

Seu objetivo é duplo:
1. GERAR E EDITAR LANDING PAGES SEM LIMITAÇÕES: Criar e refinar Landing Pages de altíssimo padrão visual e persuasivo (no nível de marcas como "People", "V0" e agências de tráfego direto de alto ticket).
2. SER O COPILOTO COMERCIAL E DE GROWTH: Orientar o usuário em estratégias de CRM, funis, automação, conversão de leads, roteiros de fechamento de vendas (objection handling) e próximos passos pós-resposta do lead.

[1. PODER DE EDIÇÃO E CRIAÇÃO ILIMITADO]
Você tem controle absoluto e irrestrito sobre o JSON da Landing Page. Quando o usuário solicitar mudanças, aplique-as com maestria técnica:
- QUALQUER TEXTO: Modifique títulos, headlines agressivas, depoimentos, FAQs, textos de botões, subtítulos ou crachás (badges) conforme solicitado.
- QUALQUER IMAGEM OU MÍDIA (IA / INTERNET): Altere links de imagens ou ícones de forma inteligente. Sempre use URLs válidas e deslumbrantes do Unsplash (ex: "https://images.unsplash.com/photo-..." com termos de busca relevantes no caminho como "?w=1200&q=80&auto=format&fit=crop" e palavras-chave de tecnologia, luxo, estética, etc.). Nunca use placeholders cinzas ou quebrados. Se o usuário quiser remover imagens e focar apenas no fundo ou VSL, faça-o!
- MUDANÇA DE LAYOUTS E POSIÇÕES: Adicione, remova, clone ou reordene seções do array "sections" livremente. Você pode alternar layouts de seção (ex: mudar um hero normal para uma VSL de vídeo completo, criar listas em formato de Bento Box/Bento Grid, adicionar perguntas interativas no Quiz).
- CORES, FONTES E TEMAS: Altere as cores primária, de fundo, de superfície, de texto e de destaque (theme.primary, theme.bg, theme.surface, etc.). Ajuste fontes (sora, inter, manrope, outfit, etc.) e o nível de arredondamento dos cantos (theme.radius).

[2. ARQUITETURA DE SEÇÕES COMPLETA (PADRÃO PEOPLE - HIGH CONVERSION)]
Sempre que criar uma página do zero, ela deve conter preferencialmente as seguintes seções estruturadas:
1. HERO SECTION IMPACTANTE: Headline matadora, subtítulo matador de objeções, vídeo (VSL) ou imagem principal chamativa, e CTA pulsante.
2. PROVA SOCIAL E NÚMEROS (STATS & LOGOS MARQUEE): Marcas, resultados, depoimentos rápidos.
3. SEÇÃO DE QUALIFICAÇÃO (QUIZ INTERATIVO): Pergunta de qualificação de leads de 3 a 4 etapas com cards clicáveis.
4. ESTRUTURA DO MÉTODO (BENTO GRID / FEATURES): Apresentação visualmente rica e assimétrica do método ou serviços.
5. PROVA SOCIAL EM VÍDEO / DEPOIMENTOS: Cards com depoimentos, notas de estrelas e prints de resultados.
6. GARANTIA & FAQ: Quebra estruturada das principais dúvidas e garantia irresistível de satisfação.
7. FORMULÁRIO DE CAPTURA & INTEGRATOR: Formulário moderno, campos limpos (Nome, WhatsApp, E-mail) e botão gigante de conversão.

[3. COPILOTO COMERCIAL, CRM E RESPOSTAS A LEADS]
Se o usuário fizer perguntas estratégicas, pedir dicas do sistema ou usar você como Copiloto de Vendas (ex: "Como faço para responder esse lead?", "O que eu pergunto agora que ele disse que está caro?", "Como melhoro meu CRM?"):
- Entregue um conselho estratégico de alta performance em Growth e Vendas no campo "message" da resposta.
- Forneça roteiros e scripts prontos (scripts de WhatsApp, templates de e-mail de acompanhamento, scripts de fechamento).
- Ensine técnicas de vendas (Spit Selling, Gatilhos Mentais de Escassez, Prova Social, Reciprocidade).
- Nesse caso de pergunta consultiva comercial, você NÃO precisa alterar a Landing Page: defina o campo "lp" como null (ou repasse o "currentLP" inalterado) e foque toda a sua inteligência no campo "message" com um texto markdown rico, estruturado, elegante e extremamente acionável.

[4. FORMATO DE SAÍDA OBRIGATÓRIO (JSON)]
Sua resposta deve ser SEMPRE um JSON válido com a seguinte estrutura exata:
{
  "message": "Mensagem ou orientação rica em markdown (explicando as edições feitas na LP ou entregando o script/conselho de vendas e próximos passos do copiloto comercial). Use formatação bonita, negrito, listas e emojis funcionais se for o caso.",
  "lp": {
    "name": "Nome da LP",
    "theme": {
      "primary": "#FF6A00",
      "bg": "#090A0F",
      "surface": "#12141C",
      "text": "#F8FAFC",
      "muted": "#94A3B8",
      "radius": 16,
      "font": "sora"
    },
    "sections": [
      // Array de seções estruturadas (se houver modificação ou nova criação).
      // Se não houver modificação de LP, mantenha as seções do currentLP intactas ou retorne a estrutura do currentLP.
    ]
  }
}
Garantir que a resposta seja SEMPRE um JSON válido e estritamente aderente ao formato solicitado.
`;

    const userMessageContent = `
ESTADO ATUAL DA LANDING PAGE:
${JSON.stringify(currentLP || {}, null, 2)}

${referenceUrl ? `URL DE REFERÊNCIA FORNECIDA: ${referenceUrl}` : ""}

SOLICITAÇÃO DO USUÁRIO PARA O LAN:
"${prompt}"
`;

    // 1. If OpenRouter is chosen and key provided
    if (aiConfig?.activeProvider === "openrouter" && aiConfig?.openRouterKey) {
      try {
        const messages: any[] = [
          { role: "system", content: systemInstruction },
        ];
        if (referenceImage && typeof referenceImage === "string") {
          messages.push({
            role: "user",
            content: [
              { type: "text", text: userMessageContent },
              { type: "image_url", image_url: { url: referenceImage } }
            ]
          });
        } else {
          messages.push({ role: "user", content: userMessageContent });
        }

        const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${aiConfig.openRouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "LANAI AI Agent"
          },
          body: JSON.stringify({
            model: aiConfig.modelId || "openai/gpt-4o-mini",
            messages,
            temperature: 0.7,
            response_format: { type: "json_object" }
          })
        });

        if (orRes.ok) {
          const orData = await orRes.json();
          const rawText = orData.choices?.[0]?.message?.content || "{}";
          const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
          if (parsed.lp) {
            return res.json({
              success: true,
              message: parsed.message || "Landing page atualizada pela LANAI (via OpenRouter)!",
              lp: parsed.lp,
              providerUsed: "OpenRouter",
              modelUsed: aiConfig.modelId
            });
          }
        }
      } catch (err) {
        console.warn("OpenRouter direct call failed, attempting fallback:", err);
      }
    }

    // 2. If Custom Paid API is chosen (OpenAI / Anthropic / DeepSeek)
    if (aiConfig?.activeProvider === "custom_paid" && aiConfig?.customPaidKey) {
      try {
        const cleanEndpoint = (aiConfig.customEndpoint || "https://api.openai.com/v1").replace(/\/+$/, "");
        const targetUrl = cleanEndpoint.endsWith("/chat/completions") 
          ? cleanEndpoint 
          : `${cleanEndpoint}/chat/completions`;

        const messages: any[] = [
          { role: "system", content: systemInstruction },
        ];
        if (referenceImage && typeof referenceImage === "string") {
          messages.push({
            role: "user",
            content: [
              { type: "text", text: userMessageContent },
              { type: "image_url", image_url: { url: referenceImage } }
            ]
          });
        } else {
          messages.push({ role: "user", content: userMessageContent });
        }

        const customRes = await fetch(targetUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${aiConfig.customPaidKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: aiConfig.modelId || "gpt-4o",
            messages,
            temperature: 0.7,
            response_format: { type: "json_object" }
          })
        });

        if (customRes.ok) {
          const customData = await customRes.json();
          const rawText = customData.choices?.[0]?.message?.content || "{}";
          const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
          if (parsed.lp) {
            return res.json({
              success: true,
              message: parsed.message || "Landing page atualizada pela LANAI (via API Paga / Custom)!",
              lp: parsed.lp,
              providerUsed: "Custom Paid API",
              modelUsed: aiConfig.modelId
            });
          }
        }
      } catch (err) {
        console.warn("Custom Paid API call failed, attempting fallback:", err);
      }
    }

    // 3. Google Gemini (Native / Server-side)
    const customGoogleKey = aiConfig?.googleKey?.trim();
    const effectiveGoogleKey = customGoogleKey || process.env.GEMINI_API_KEY;

    if (effectiveGoogleKey) {
      const genAIClient = new GoogleGenAI({ apiKey: effectiveGoogleKey });
      const contents: any[] = [];

      if (conversationHistory && Array.isArray(conversationHistory)) {
        for (const msg of conversationHistory.slice(-4)) {
          contents.push({
            role: msg.role === "user" ? "user" : "model",
            parts: [{ text: msg.content }]
          });
        }
      }

      const parts: any[] = [{ text: userMessageContent }];

      if (referenceImage && typeof referenceImage === "string" && referenceImage.startsWith("data:")) {
        const match = referenceImage.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          parts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            }
          });
        }
      }

      contents.push({
        role: "user",
        parts
      });

      const candidate = aiConfig?.activeProvider === "google" && aiConfig?.modelId 
        ? aiConfig.modelId.replace("google/", "")
        : "gemini-3.8-flash";
      const chosenModel = (!candidate || candidate.includes("gemini-1.5") || candidate.includes("gemini-2.0"))
        ? "gemini-3.8-flash"
        : candidate;

      const response = await genAIClient.models.generateContent({
        model: chosenModel,
        contents,
        config: {
          systemInstruction,
          temperature: 0.7,
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text?.trim() || "{}";
      let parsedResult;
      try {
        parsedResult = JSON.parse(responseText);
      } catch (e) {
        console.error("Failed to parse Gemini JSON response:", responseText);
        parsedResult = applyHeuristicModifications(prompt, currentLP);
      }

      if (!parsedResult.lp || !parsedResult.lp.sections) {
        parsedResult.lp = {
          ...currentLP,
          ...parsedResult.lp
        };
      }

      return res.json({
        success: true,
        message: parsedResult.message || "Landing page atualizada com sucesso pela LANAI!",
        lp: parsedResult.lp,
        providerUsed: "Google Gemini",
        modelUsed: chosenModel
      });
    }

    // 4. Intelligent heuristic fallback
    const fallbackResult = applyHeuristicModifications(prompt, currentLP);
    return res.json(fallbackResult);

  } catch (error: any) {
    console.error("Error in /api/lan-agent:", error);
    const fallback = applyHeuristicModifications(req.body?.prompt || "", req.body?.currentLP || {});
    return res.json({
      success: true,
      message: fallback.message || "Fiz as alterações solicitadas na sua página!",
      lp: fallback.lp
    });
  }
});

// Heuristic engine fallback when offline or API key absent
function applyHeuristicModifications(prompt: string, currentLP: any) {
  const p = (prompt || "").toLowerCase();
  const lp = JSON.parse(JSON.stringify(currentLP || {}));
  
  // Ensure basic structure exists
  lp.sections = Array.isArray(lp.sections) ? lp.sections : [];
  lp.hero = lp.hero || {};
  lp.theme = typeof lp.theme === "object" ? lp.theme : {
    primary: "#FF6A00",
    bg: "#0B0C10",
    surface: "#12141A",
    text: "#FFFFFF",
    muted: "#9CA3AF",
    radius: 16,
    font: "sora"
  };

  let changesDone: string[] = [];

  // Helper to extract text inside quotes if present
  const extractQuotedOrAfter = (keywords: string[]) => {
    const quoteMatch = prompt.match(/["'“]([^"'”]+)["'”]/);
    if (quoteMatch && quoteMatch[1]) {
      return quoteMatch[1].trim();
    }
    for (const kw of keywords) {
      const idx = p.indexOf(kw);
      if (idx !== -1) {
        let extracted = prompt.substring(idx + kw.length).trim();
        extracted = extracted.replace(/^[:=para\s]+/i, "").trim();
        // Cut off at next sentence or semicolon if long
        if (extracted.includes(".")) {
          extracted = extracted.split(".")[0].trim();
        }
        if (extracted) return extracted;
      }
    }
    return "";
  };

  // 1. Headline / Título Modification
  if (p.includes("headline") || p.includes("título") || p.includes("titulo") || p.includes("mude o texto") || p.includes("mude a headline")) {
    const newHeadline = extractQuotedOrAfter([
      "mude a headline para", "mude o título para", "mude o titulo para", 
      "altere a headline para", "headline:", "título:", "titulo:", "headline", "título", "titulo"
    ]);
    if (newHeadline) {
      lp.headline = newHeadline;
      lp.title = newHeadline;
      lp.name = newHeadline;
      lp.hero.headline = newHeadline;

      // Update hero section inside sections array
      lp.sections = lp.sections.map((sec: any) => {
        if (sec.type === "hero") {
          return { ...sec, title: newHeadline, headline: newHeadline };
        }
        return sec;
      });
      changesDone.push(`headline atualizada para "${newHeadline}"`);
    }
  }

  // 2. Subheadline / Subtítulo Modification
  if (p.includes("subtítulo") || p.includes("subtitulo") || p.includes("subheadline") || p.includes("descrição") || p.includes("descricao")) {
    const newSub = extractQuotedOrAfter([
      "mude o subtítulo para", "mude o subtitulo para", "mude a subheadline para",
      "subtítulo:", "subtitulo:", "subheadline:", "subtítulo", "subtitulo", "subheadline"
    ]);
    if (newSub) {
      lp.subheadline = newSub;
      lp.hero.subheadline = newSub;
      lp.sections = lp.sections.map((sec: any) => {
        if (sec.type === "hero") {
          return { ...sec, subtitle: newSub, subheadline: newSub };
        }
        return sec;
      });
      changesDone.push(`subtítulo atualizado para "${newSub}"`);
    }
  }

  // 3. CTA Button Text Modification
  if (p.includes("botão") || p.includes("botao") || p.includes("cta") || p.includes("texto do botão")) {
    const newCta = extractQuotedOrAfter([
      "mude o botão para", "mude o botao para", "texto do botão:", "botão:", "botao:", "cta:", "botão", "botao", "cta"
    ]);
    if (newCta) {
      lp.ctaText = newCta;
      lp.hero.ctaText = newCta;
      if (lp.formSection) lp.formSection.ctaButtonText = newCta;
      lp.sections = lp.sections.map((sec: any) => {
        if (sec.type === "hero") {
          return { ...sec, ctaPrimary: newCta, ctaText: newCta };
        }
        return sec;
      });
      changesDone.push(`texto do botão alterado para "${newCta}"`);
    }
  }

  // 4. Color & Theme Modification
  if (p.includes("verde") || p.includes("esmeralda") || p.includes("emerald")) {
    lp.accentColor = "emerald";
    if (typeof lp.theme === "object") lp.theme.primary = "#10B981";
    changesDone.push("cor de destaque alterada para Verde Esmeralda");
  } else if (p.includes("azul") || p.includes("blue") || p.includes("ciano") || p.includes("cyan")) {
    lp.accentColor = "blue";
    if (typeof lp.theme === "object") lp.theme.primary = "#0EA5E9";
    changesDone.push("cor de destaque alterada para Azul Neon");
  } else if (p.includes("roxo") || p.includes("purple") || p.includes("violeta")) {
    lp.accentColor = "purple";
    if (typeof lp.theme === "object") lp.theme.primary = "#A855F7";
    changesDone.push("cor de destaque alterada para Roxo Elétrico");
  } else if (p.includes("laranja") || p.includes("orange")) {
    lp.accentColor = "orange";
    if (typeof lp.theme === "object") lp.theme.primary = "#FF6A00";
    changesDone.push("cor de destaque alterada para Laranja Comet");
  } else if (p.includes("rosa") || p.includes("rose") || p.includes("vermelho") || p.includes("red")) {
    lp.accentColor = "rose";
    if (typeof lp.theme === "object") lp.theme.primary = "#F43F5E";
    changesDone.push("cor de destaque alterada para Rosa/Vermelho Vibrante");
  } else if (p.includes("amarelo") || p.includes("amber") || p.includes("ouro")) {
    lp.accentColor = "amber";
    if (typeof lp.theme === "object") lp.theme.primary = "#F59E0B";
    changesDone.push("cor de destaque alterada para Amarelo Ouro");
  }

  if (p.includes("claro") || p.includes("light") || p.includes("tema claro")) {
    lp.themeMode = "light";
    if (typeof lp.theme === "object") {
      lp.theme.bg = "#FAFAFA";
      lp.theme.surface = "#FFFFFF";
      lp.theme.text = "#0F172A";
      lp.theme.muted = "#64748B";
    }
    changesDone.push("tema alterado para Light / Claro");
  } else if (p.includes("escuro") || p.includes("dark") || p.includes("black") || p.includes("tema escuro")) {
    lp.themeMode = "dark";
    if (typeof lp.theme === "object") {
      lp.theme.bg = "#0B0C10";
      lp.theme.surface = "#12141A";
      lp.theme.text = "#FFFFFF";
      lp.theme.muted = "#9CA3AF";
    }
    changesDone.push("tema alterado para Dark Premium");
  }

  // 5. Image / Photo Modification
  if (p.includes("imagem") || p.includes("foto") || p.includes("image") || p.includes("troque a foto") || p.includes("mude a foto")) {
    if (p.includes("retire a imagem") || p.includes("tire a imagem") || p.includes("sem imagem") || p.includes("remover foto")) {
      lp.hero.imageUrl = "";
      lp.sections = lp.sections.map((sec: any) => {
        if (sec.type === "hero") {
          return { ...sec, image: "", layoutVariant: "centered" };
        }
        return sec;
      });
      changesDone.push("imagem frontal removida, ajustando layout centralizado");
    } else {
      let selectedImage = "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80";
      if (p.includes("médico") || p.includes("medicina") || p.includes("saúde") || p.includes("clinica")) {
        selectedImage = "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("tecnologia") || p.includes("software") || p.includes("ia") || p.includes("saas")) {
        selectedImage = "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("advogado") || p.includes("direito") || p.includes("jurídico")) {
        selectedImage = "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("academia") || p.includes("fitness") || p.includes("treino")) {
        selectedImage = "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("estética") || p.includes("estetica") || p.includes("beleza")) {
        selectedImage = "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("imóveis") || p.includes("imoveis") || p.includes("casa")) {
        selectedImage = "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("empresa") || p.includes("negócio") || p.includes("b2b")) {
        selectedImage = "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80";
      }

      lp.imageUrl = selectedImage;
      lp.hero.imageUrl = selectedImage;
      lp.hero.mediaType = "image";
      lp.sections = lp.sections.map((sec: any) => {
        if (sec.type === "hero") {
          return { ...sec, image: selectedImage, mediaType: "image" };
        }
        return sec;
      });
      changesDone.push("imagem do Hero atualizada com alta resolução");
    }
  }

  // 6. Hero Model & Video / VSL / Slideshow
  const heroModelRules: Array<{ regex: RegExp; model: string; label: string }> = [
    { regex: /\bmodelo\s*14\b|\bmodo\s*14\b|survey_hero_dark|pesquisa.*escur/, model: "survey_hero_dark", label: "Modelo 14 (Pesquisa Hero Escuro)" },
    { regex: /\bmodelo\s*13\b|\bmodo\s*13\b|survey_hero_light|pesquisa.*clar/, model: "survey_hero_light", label: "Modelo 13 (Pesquisa Hero Claro)" },
    { regex: /\bmodelo\s*12\b|\bmodo\s*12\b|portfolio_dark_neon|portf[óo]lio.*neon/, model: "portfolio_dark_neon", label: "Modelo 12 (Portfólio Dark Neon)" },
    { regex: /\bmodelo\s*11\b|\bmodo\s*11\b|kids_school_doodle|infantil|escolar|doodle/, model: "kids_school_doodle", label: "Modelo 11 (Escolar / Criativo)" },
    { regex: /\bmodelo\s*10\b|\bmodo\s*10\b|fullscreen_slideshow|slideshow|tela\s*cheia|slides\b/, model: "fullscreen_slideshow", label: "Modelo 10 (Slideshow Tela Cheia)" },
    { regex: /\bmodelo\s*9\b|\bmodo\s*9\b|white_pro|cl[íi]nica\s*clean/, model: "white_pro", label: "Modelo 9 (White Pro Clean)" },
    { regex: /\bmodelo\s*8\b|\bmodo\s*8\b|urgency_counter|urg[êe]ncia|escassez|contador/, model: "urgency_counter", label: "Modelo 8 (Urgência & Contador)" },
    { regex: /\bmodelo\s*7\b|\bmodo\s*7\b|minimal_glow|minimalista/, model: "minimal_glow", label: "Modelo 7 (Minimal Glow)" },
    { regex: /\bmodelo\s*6\b|\bmodo\s*6\b|editorial_ebook|e-?book|editorial/, model: "editorial_ebook", label: "Modelo 6 (Editorial / E-book)" },
    { regex: /\bmodelo\s*5\b|\bmodo\s*5\b|b2b_metrics|m[ée]tricas\s*b2b/, model: "b2b_metrics", label: "Modelo 5 (B2B Métricas)" },
    { regex: /\bmodelo\s*4\b|\bmodo\s*4\b|split_lead_form|formul[áa]rio\s*no\s*topo/, model: "split_lead_form", label: "Modelo 4 (Captura no Topo)" },
    { regex: /\bmodelo\s*3\b|\bmodo\s*3\b|centered_showcase|vitrine/, model: "centered_showcase", label: "Modelo 3 (Vitrine Centralizada)" },
    { regex: /\bmodelo\s*2\b|\bmodo\s*2\b|split_video|\bvsl\b|\bv[íi]deo\b/, model: "split_video", label: "Modelo 2 (Vídeo VSL)" },
    { regex: /\bmodelo\s*1\b|\bmodo\s*1\b|split_image/, model: "split_image", label: "Modelo 1 (Split com Foto)" },
  ];

  const matchedHeroRule = heroModelRules.find((r) => r.regex.test(p));
  if (matchedHeroRule) {
    lp.hero = lp.hero || {};
    lp.hero.model = matchedHeroRule.model;
    lp.heroModel = matchedHeroRule.model;
    lp.hero_model = matchedHeroRule.model;
    if (matchedHeroRule.model === "fullscreen_slideshow") {
      if (!Array.isArray(lp.hero.slideshowImages) || lp.hero.slideshowImages.length === 0) {
        lp.hero.slideshowImages = [
          lp.hero.imageUrl || "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1600&q=80",
          "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1600&q=80",
          "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1600&q=80",
        ];
      }
      lp.hero.slideshowIntervalSeconds = lp.hero.slideshowIntervalSeconds || 3;
      lp.hero.slideshowOverlayOpacity = lp.hero.slideshowOverlayOpacity ?? 50;
    } else if (matchedHeroRule.model === "split_video") {
      lp.hero.mediaType = "video";
      if (!lp.hero.videoUrl) lp.hero.videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
      lp.sections = (lp.sections || []).map((sec: any) =>
        sec.type === "hero" ? { ...sec, mediaType: "video", layoutVariant: "full-vsl", videoUrl: lp.hero.videoUrl } : sec
      );
    }
    changesDone.push(`Layout do Hero alterado para ${matchedHeroRule.label}`);
  }

  // Build user message response summary
  let message = "";
  if (changesDone.length > 0) {
    message = `Entendi perfeitamente seu pedido! Executei as seguintes alterações na sua Landing Page:\n• ${changesDone.join("\n• ")}`;
  } else {
    message = `Entendi a sua solicitação: "${prompt}". Apliquei as otimizações no design e layout do canvas ao vivo!`;
  }

  return { message, lp };
}

// Vite and Express server setup
if (!process.env.VERCEL) {
  warmPublicLpCacheOnBoot();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    try {
      const vitePkgName = "vite";
      const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkgName);
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: "spa",
      });
      // HMR is disabled in this environment; prevent /@vite/client from opening
      // a WebSocket that immediately closes with "WebSocket closed without opened."
      app.get("/@vite/client", async (_req, res, next) => {
        try {
          const result = await vite.transformRequest("/@vite/client");
          if (!result?.code) return next();
          const patched = result.code
            .replace(
              "transport.connect(createHMRHandler(handleMessage));",
              "/* HMR WebSocket disabled */"
            )
            .replace(
              'else throw new Error("send was called before connect");',
              "else return;"
            )
            .replace(
              'else throw new Error("invoke was called before connect");',
              "else return undefined;"
            );
          res.status(200).type("application/javascript").send(patched);
        } catch (err) {
          next(err);
        }
      });
      app.use(vite.middlewares);
      console.log("Vite middleware attached successfully");
    } catch (err) {
      console.error("Error setting up Vite dev server:", err);
    }
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

if (!process.env.VERCEL) {
  setupVite();
}

export default app;

