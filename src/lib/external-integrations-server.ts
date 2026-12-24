import crypto from "crypto";
import fs from "fs";
import path from "path";
import express, { type Request, type Response, type NextFunction } from "express";
import { validateSafePublicHttpUrl } from "./server-ssrf";

export type WebhookEventType =
  | "lead.created"
  | "lead.updated"
  | "lead.stage_changed"
  | "lead.won";

export interface ConnectedSystem {
  id: string;
  name: string;
  slug: string;
  apiKey: string;
  webhookSecret: string;
  webhookUrl: string;
  enabled: boolean;
  events: WebhookEventType[];
  filterPipelineId?: string;
  filterTag?: string;
  filterSourceContains?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  lastDeliveryAt?: string;
  lastDeliveryStatus?: "ok" | "error";
  lastDeliveryCode?: number;
  lastDeliveryError?: string;
  totalDeliveries: number;
  totalErrors: number;
}

export interface WebhookLogEntry {
  id: string;
  systemId: string;
  systemName: string;
  event: WebhookEventType | "webhook.test";
  leadId?: string;
  leadName?: string;
  url: string;
  status: "ok" | "error";
  statusCode?: number;
  error?: string;
  timestamp: string;
}

export interface InboundExternalLead {
  inboxId: string;
  systemId: string;
  systemName: string;
  receivedAt: string;
  kind: "create_lead" | "update_stage";
  payload: Record<string, any>;
}

interface IntegrationsStore {
  systems: ConnectedSystem[];
  leadsSnapshot: any[];
  inboundInbox: InboundExternalLead[];
  logs: WebhookLogEntry[];
  updatedAt: string;
}

const STORE_FILE = path.join(process.cwd(), "data", "integrations_store.json");
const MAX_LOGS = 100;
const MAX_INBOX = 500;

let memoryStore: IntegrationsStore | null = null;

function defaultStore(): IntegrationsStore {
  return {
    systems: [],
    leadsSnapshot: [],
    inboundInbox: [],
    logs: [],
    updatedAt: new Date().toISOString(),
  };
}

function readStore(): IntegrationsStore {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, "utf-8"));
      memoryStore = {
        systems: Array.isArray(raw.systems) ? raw.systems : [],
        leadsSnapshot: Array.isArray(raw.leadsSnapshot) ? raw.leadsSnapshot : [],
        inboundInbox: Array.isArray(raw.inboundInbox) ? raw.inboundInbox : [],
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        updatedAt: raw.updatedAt || new Date().toISOString(),
      };
      return memoryStore;
    }
  } catch (err) {
    console.warn("Aviso ao ler integrations_store.json:", err);
  }
  memoryStore = defaultStore();
  return memoryStore;
}

function getDriveEndpointForIntegrations(): { url: string; token: string } {
  let url = String(process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || "").trim();
  let token = String(process.env.DRIVE_API_SECRET || process.env.GAS_API_TOKEN || "").trim();
  if (!url) {
    try {
      const cfgPath = path.join(process.cwd(), "drive_config.json");
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
        url = String(parsed?.webappUrl || "").trim();
        if (!token) token = String(parsed?.apiToken || "").trim();
      }
    } catch {}
  }
  return { url, token };
}

let integrationsSyncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleIntegrationsDriveSync(snapshot: IntegrationsStore) {
  const { url, token } = getDriveEndpointForIntegrations();
  if (!url) return;
  if (integrationsSyncTimer) clearTimeout(integrationsSyncTimer);
  integrationsSyncTimer = setTimeout(async () => {
    try {
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "SYNC_INTEGRATIONS_STORE",
          ...(token ? { token } : {}),
          store: snapshot,
        }),
      });
    } catch {}
  }, 1500);
}

function writeStore(next: IntegrationsStore): void {
  next.updatedAt = new Date().toISOString();
  memoryStore = next;
  try {
    const dir = path.dirname(STORE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(next, null, 2), "utf-8");
  } catch (err) {
    console.warn("Aviso ao salvar integrations_store.json:", err);
  }
  scheduleIntegrationsDriveSync(next);
}

function generateSecret(prefix: string, bytes = 24): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString("hex")}`;
}

function slugify(val: string): string {
  return String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "sistema";
}

function safeCompareTokens(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function extractApiKeyFromRequest(req: Request): string {
  const auth = String(req.headers.authorization || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const xKey = req.headers["x-api-key"] || req.headers["x-api-token"];
  if (typeof xKey === "string" && xKey.trim()) {
    return xKey.trim();
  }
  return "";
}

function authenticateExternalSystem(req: Request, res: Response, next: NextFunction) {
  const providedKey = extractApiKeyFromRequest(req);
  if (!providedKey) {
    return res.status(401).json({
      success: false,
      error: "API Key ausente. Envie o header Authorization: Bearer <API_KEY> ou x-api-key: <API_KEY>.",
    });
  }
  const store = readStore();
  const matched = store.systems.find(
    (s) => s && s.enabled && safeCompareTokens(providedKey, s.apiKey)
  );
  if (!matched) {
    return res.status(401).json({
      success: false,
      error: "API Key inválida ou sistema desativado no SALEAD.",
    });
  }
  (req as any).externalSystem = matched;
  next();
}

function leadMatchesSystemScope(lead: any, system: ConnectedSystem): boolean {
  if (!lead || !lead.id) return false;
  if (String(lead.status || "").toLowerCase() === "excluido") return false;

  if (system.filterPipelineId && system.filterPipelineId.trim()) {
    if (String(lead.pipelineId || "").toLowerCase() !== system.filterPipelineId.trim().toLowerCase()) {
      return false;
    }
  }

  if (system.filterTag && system.filterTag.trim()) {
    const targetTag = system.filterTag.trim().toLowerCase();
    const tags: string[] = Array.isArray(lead.tags)
      ? lead.tags.map((t: any) => String(t || "").toLowerCase())
      : [];
    if (!tags.some((t) => t === targetTag || t.includes(targetTag))) {
      return false;
    }
  }

  if (system.filterSourceContains && system.filterSourceContains.trim()) {
    const targetSrc = system.filterSourceContains.trim().toLowerCase();
    const src = String(lead.source || "").toLowerCase();
    if (!src.includes(targetSrc)) {
      return false;
    }
  }

  return true;
}

function sanitizeLeadForApi(lead: any) {
  return {
    id: lead.id,
    name: lead.name || "",
    email: lead.email || "",
    whatsapp: lead.whatsapp || "",
    company: lead.company || "",
    role: lead.role || "",
    value: Number(lead.value) || 0,
    stage: lead.stage || "",
    pipelineId: lead.pipelineId || "",
    owner: lead.owner || "",
    source: lead.source || "",
    classification: lead.classification || "Lead",
    temperature: lead.temperature || "",
    isCustomer: Boolean(lead.isCustomer),
    tags: Array.isArray(lead.tags) ? lead.tags : [],
    score: Number(lead.score) || 0,
    status: lead.status || "Ativo",
    createdAt: lead.createdAt || null,
    updatedAt: lead.dataMovimentacao || lead.lastInteraction || lead.createdAt || null,
    wonAt: lead.wonAt || null,
    metadata: lead.metadata || {},
  };
}

function isWonLead(lead: any): boolean {
  const st = String(lead?.stage || "").toLowerCase();
  return (
    Boolean(lead?.isCustomer) ||
    st === "ganho" ||
    st === "4. ganho" ||
    st === "cliente ganho" ||
    String(lead?.classification || "").toLowerCase() === "cliente"
  );
}

function pushLog(store: IntegrationsStore, entry: Omit<WebhookLogEntry, "id" | "timestamp">): void {
  store.logs.unshift({
    id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.logs.length > MAX_LOGS) {
    store.logs = store.logs.slice(0, MAX_LOGS);
  }
}

async function dispatchWebhook(
  system: ConnectedSystem,
  event: WebhookEventType | "webhook.test",
  payload: Record<string, any>,
  leadMeta?: { id?: string; name?: string }
): Promise<{ ok: boolean; statusCode?: number; error?: string }> {
  const rawUrl = String(system.webhookUrl || "").trim();
  if (!rawUrl) {
    return { ok: false, error: "URL do webhook não configurada." };
  }

  let validatedUrl: URL;
  try {
    validatedUrl = await validateSafePublicHttpUrl(rawUrl);
  } catch (err: any) {
    const errMsg = err?.message || "URL do webhook inválida ou bloqueada por segurança.";
    const store = readStore();
    const target = store.systems.find((s) => s.id === system.id);
    if (target) {
      target.lastDeliveryAt = new Date().toISOString();
      target.lastDeliveryStatus = "error";
      target.lastDeliveryError = errMsg;
      target.totalErrors = (target.totalErrors || 0) + 1;
    }
    pushLog(store, {
      systemId: system.id,
      systemName: system.name,
      event,
      leadId: leadMeta?.id,
      leadName: leadMeta?.name,
      url: rawUrl,
      status: "error",
      error: errMsg,
    });
    writeStore(store);
    return { ok: false, error: errMsg };
  }

  const deliveryId = `dlv_${crypto.randomBytes(8).toString("hex")}`;
  const bodyObj = {
    deliveryId,
    event,
    system: { id: system.id, name: system.name, slug: system.slug },
    sentAt: new Date().toISOString(),
    data: payload,
  };
  const bodyStr = JSON.stringify(bodyObj);
  const signature = crypto
    .createHmac("sha256", system.webhookSecret)
    .update(bodyStr)
    .digest("hex");

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(validatedUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "SALEAD-Webhook-Hub/1.0",
        "x-salead-event": event,
        "x-salead-delivery": deliveryId,
        "x-salead-signature": `sha256=${signature}`,
      },
      body: bodyStr,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const ok = resp.ok;
    const store = readStore();
    const target = store.systems.find((s) => s.id === system.id);
    if (target) {
      target.lastDeliveryAt = new Date().toISOString();
      target.lastDeliveryStatus = ok ? "ok" : "error";
      target.lastDeliveryCode = resp.status;
      target.lastDeliveryError = ok ? undefined : `HTTP ${resp.status}`;
      target.totalDeliveries = (target.totalDeliveries || 0) + 1;
      if (!ok) target.totalErrors = (target.totalErrors || 0) + 1;
    }
    pushLog(store, {
      systemId: system.id,
      systemName: system.name,
      event,
      leadId: leadMeta?.id,
      leadName: leadMeta?.name,
      url: validatedUrl.toString(),
      status: ok ? "ok" : "error",
      statusCode: resp.status,
      error: ok ? undefined : `HTTP ${resp.status}`,
    });
    writeStore(store);

    return { ok, statusCode: resp.status, error: ok ? undefined : `HTTP ${resp.status}` };
  } catch (err: any) {
    const errMsg = err?.name === "AbortError" ? "Timeout (5s) ao chamar webhook" : String(err?.message || "Falha de rede");
    const store = readStore();
    const target = store.systems.find((s) => s.id === system.id);
    if (target) {
      target.lastDeliveryAt = new Date().toISOString();
      target.lastDeliveryStatus = "error";
      target.lastDeliveryCode = undefined;
      target.lastDeliveryError = errMsg;
      target.totalDeliveries = (target.totalDeliveries || 0) + 1;
      target.totalErrors = (target.totalErrors || 0) + 1;
    }
    pushLog(store, {
      systemId: system.id,
      systemName: system.name,
      event,
      leadId: leadMeta?.id,
      leadName: leadMeta?.name,
      url: validatedUrl.toString(),
      status: "error",
      error: errMsg,
    });
    writeStore(store);
    return { ok: false, error: errMsg };
  }
}

export const externalIntegrationsRouter = express.Router();

// =========================================================================
// ROTAS INTERNAS DE ADMINISTRAÇÃO (PAINEL CONFIGURAÇÕES -> INTEGRAÇÕES)
// =========================================================================

externalIntegrationsRouter.get("/api/integrations/systems", (_req, res) => {
  const store = readStore();
  res.json({
    success: true,
    systems: store.systems,
    logs: store.logs.slice(0, 30),
    pendingInboxCount: store.inboundInbox.length,
    leadsCachedCount: store.leadsSnapshot.length,
  });
});

externalIntegrationsRouter.post("/api/integrations/systems", (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim();
  if (!name) {
    return res.status(400).json({ success: false, error: "Informe o nome do sistema (ex.: GUIE, CARCONTROL, FASTSELL)." });
  }
  const now = new Date().toISOString();
  const validEvents: WebhookEventType[] = ["lead.created", "lead.updated", "lead.stage_changed", "lead.won"];
  const events: WebhookEventType[] = Array.isArray(body.events)
    ? body.events.filter((ev: any) => validEvents.includes(ev))
    : ["lead.created", "lead.stage_changed", "lead.won"];

  const record: ConnectedSystem = {
    id: `sys_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    name,
    slug: slugify(body.slug || name),
    apiKey: generateSecret("sk_salead", 20),
    webhookSecret: generateSecret("whsec", 16),
    webhookUrl: String(body.webhookUrl || "").trim(),
    enabled: body.enabled !== false,
    events: events.length > 0 ? events : ["lead.created", "lead.won"],
    filterPipelineId: String(body.filterPipelineId || "").trim() || undefined,
    filterTag: String(body.filterTag || "").trim() || undefined,
    filterSourceContains: String(body.filterSourceContains || "").trim() || undefined,
    notes: String(body.notes || "").trim() || undefined,
    createdAt: now,
    updatedAt: now,
    totalDeliveries: 0,
    totalErrors: 0,
  };

  const store = readStore();
  store.systems.unshift(record);
  writeStore(store);
  res.status(201).json({ success: true, system: record });
});

externalIntegrationsRouter.patch("/api/integrations/systems/:id", (req, res) => {
  const store = readStore();
  const idx = store.systems.findIndex((s) => s.id === req.params.id);
  if (idx < 0) {
    return res.status(404).json({ success: false, error: "Sistema não encontrado." });
  }
  const body = req.body || {};
  const cur = store.systems[idx];
  const validEvents: WebhookEventType[] = ["lead.created", "lead.updated", "lead.stage_changed", "lead.won"];

  store.systems[idx] = {
    ...cur,
    name: body.name !== undefined ? String(body.name).trim() || cur.name : cur.name,
    slug: body.slug !== undefined ? slugify(body.slug) : cur.slug,
    webhookUrl: body.webhookUrl !== undefined ? String(body.webhookUrl).trim() : cur.webhookUrl,
    enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled,
    events: Array.isArray(body.events)
      ? body.events.filter((ev: any) => validEvents.includes(ev))
      : cur.events,
    filterPipelineId: body.filterPipelineId !== undefined ? (String(body.filterPipelineId).trim() || undefined) : cur.filterPipelineId,
    filterTag: body.filterTag !== undefined ? (String(body.filterTag).trim() || undefined) : cur.filterTag,
    filterSourceContains: body.filterSourceContains !== undefined ? (String(body.filterSourceContains).trim() || undefined) : cur.filterSourceContains,
    notes: body.notes !== undefined ? (String(body.notes).trim() || undefined) : cur.notes,
    updatedAt: new Date().toISOString(),
  };

  writeStore(store);
  res.json({ success: true, system: store.systems[idx] });
});

externalIntegrationsRouter.post("/api/integrations/systems/:id/regenerate-key", (req, res) => {
  const store = readStore();
  const target = store.systems.find((s) => s.id === req.params.id);
  if (!target) {
    return res.status(404).json({ success: false, error: "Sistema não encontrado." });
  }
  target.apiKey = generateSecret("sk_salead", 20);
  target.updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ success: true, system: target });
});

externalIntegrationsRouter.delete("/api/integrations/systems/:id", (req, res) => {
  const store = readStore();
  const before = store.systems.length;
  store.systems = store.systems.filter((s) => s.id !== req.params.id);
  if (store.systems.length === before) {
    return res.status(404).json({ success: false, error: "Sistema não encontrado." });
  }
  writeStore(store);
  res.json({ success: true });
});

externalIntegrationsRouter.post("/api/integrations/systems/:id/test-webhook", async (req, res) => {
  const store = readStore();
  const target = store.systems.find((s) => s.id === req.params.id);
  if (!target) {
    return res.status(404).json({ success: false, error: "Sistema não encontrado." });
  }
  const result = await dispatchWebhook(target, "webhook.test", {
    message: `Teste de conexão enviado pelo SALEAD para ${target.name}`,
    sampleLead: {
      id: "lead_teste_api",
      name: "Lead de Teste",
      email: "teste@exemplo.com",
      whatsapp: "11999999999",
      stage: "1. Entrada",
      source: `${target.name} · Teste`,
      tags: [target.slug],
    },
  });
  res.json({ success: result.ok, ...result });
});

// Sincroniza leads do cloudStore (navegador) para o cache do servidor e dispara webhooks em diff
externalIntegrationsRouter.post("/api/integrations/leads-sync", (req, res) => {
  const incomingLeads = Array.isArray(req.body?.leads) ? req.body.leads : null;
  if (!incomingLeads) {
    return res.status(400).json({ success: false, error: "Lista de leads inválida." });
  }
  const store = readStore();
  const isFirstHydration = store.leadsSnapshot.length === 0;
  const prevMap = new Map<string, any>();
  for (const l of store.leadsSnapshot) {
    if (l && l.id) prevMap.set(String(l.id), l);
  }

  const eventsToDispatch: Array<{
    system: ConnectedSystem;
    event: WebhookEventType;
    lead: any;
    previousStage?: string;
  }> = [];

  // Só dispara webhooks quando já existe snapshot anterior (evita enxurrada no primeiro boot)
  if (!isFirstHydration && store.systems.some((s) => s.enabled && s.webhookUrl)) {
    for (const lead of incomingLeads) {
      if (!lead || !lead.id) continue;
      const prev = prevMap.get(String(lead.id));
      let detectedEvents: WebhookEventType[] = [];

      if (!prev) {
        detectedEvents.push("lead.created");
        if (isWonLead(lead)) detectedEvents.push("lead.won");
      } else {
        if (prev.stage !== lead.stage) {
          detectedEvents.push("lead.stage_changed");
        }
        if (!isWonLead(prev) && isWonLead(lead)) {
          detectedEvents.push("lead.won");
        }
        if (
          prev.name !== lead.name ||
          prev.email !== lead.email ||
          prev.whatsapp !== lead.whatsapp ||
          Number(prev.value || 0) !== Number(lead.value || 0) ||
          prev.pipelineId !== lead.pipelineId
        ) {
          detectedEvents.push("lead.updated");
        }
      }

      if (detectedEvents.length === 0) continue;

      for (const sys of store.systems) {
        if (!sys.enabled || !sys.webhookUrl) continue;
        if (!leadMatchesSystemScope(lead, sys)) continue;
        for (const ev of detectedEvents) {
          if (sys.events.includes(ev)) {
            eventsToDispatch.push({
              system: sys,
              event: ev,
              lead,
              previousStage: prev?.stage,
            });
          }
        }
      }
    }
  }

  store.leadsSnapshot = incomingLeads;
  const pendingInbound = [...store.inboundInbox];
  writeStore(store);

  // Disparo assíncrono sem travar a resposta ao navegador
  if (eventsToDispatch.length > 0) {
    const capped = eventsToDispatch.slice(0, 50);
    setImmediate(() => {
      for (const job of capped) {
        void dispatchWebhook(
          job.system,
          job.event,
          {
            lead: sanitizeLeadForApi(job.lead),
            ...(job.previousStage ? { previousStage: job.previousStage } : {}),
          },
          { id: job.lead.id, name: job.lead.name }
        );
      }
    });
  }

  res.json({
    success: true,
    cachedLeads: incomingLeads.length,
    dispatchedWebhooks: Math.min(eventsToDispatch.length, 50),
    inboundInbox: pendingInbound,
  });
});

externalIntegrationsRouter.post("/api/integrations/inbox/ack", (req, res) => {
  const ids = Array.isArray(req.body?.inboxIds) ? req.body.inboxIds.map(String) : [];
  if (ids.length === 0) {
    return res.json({ success: true, remaining: readStore().inboundInbox.length });
  }
  const store = readStore();
  const idSet = new Set(ids);
  store.inboundInbox = store.inboundInbox.filter((item) => !idSet.has(item.inboxId));
  writeStore(store);
  res.json({ success: true, remaining: store.inboundInbox.length });
});

// =========================================================================
// API EXTERNA PÚBLICA v1 (/api/v1/*) — GUIE, CARCONTROL, FASTSELL, etc.
// Autenticação obrigatória por API Key (Bearer ou x-api-key)
// =========================================================================

externalIntegrationsRouter.get("/api/v1/ping", authenticateExternalSystem, (req, res) => {
  const sys: ConnectedSystem = (req as any).externalSystem;
  res.json({
    success: true,
    message: `Conectado ao SALEAD como "${sys.name}".`,
    system: {
      id: sys.id,
      name: sys.name,
      slug: sys.slug,
      events: sys.events,
      filters: {
        pipelineId: sys.filterPipelineId || null,
        tag: sys.filterTag || null,
        sourceContains: sys.filterSourceContains || null,
      },
    },
    serverTime: new Date().toISOString(),
  });
});

externalIntegrationsRouter.get("/api/v1/leads", authenticateExternalSystem, (req, res) => {
  const sys: ConnectedSystem = (req as any).externalSystem;
  const store = readStore();

  const qPipeline = String(req.query.pipelineId || "").trim().toLowerCase();
  const qStage = String(req.query.stage || "").trim().toLowerCase();
  const qTag = String(req.query.tag || "").trim().toLowerCase();
  const qSource = String(req.query.source || "").trim().toLowerCase();
  const qSearch = String(req.query.search || "").trim().toLowerCase();
  const qUpdatedSince = String(req.query.updatedSince || "").trim();
  const updatedSinceMs = qUpdatedSince ? Date.parse(qUpdatedSince) : NaN;
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  const filtered = store.leadsSnapshot
    .filter((lead) => leadMatchesSystemScope(lead, sys))
    .filter((lead) => {
      if (qPipeline && String(lead.pipelineId || "").toLowerCase() !== qPipeline) return false;
      if (qStage && String(lead.stage || "").toLowerCase() !== qStage) return false;
      if (qSource && !String(lead.source || "").toLowerCase().includes(qSource)) return false;
      if (qTag) {
        const tags: string[] = Array.isArray(lead.tags)
          ? lead.tags.map((t: any) => String(t || "").toLowerCase())
          : [];
        if (!tags.some((t) => t === qTag || t.includes(qTag))) return false;
      }
      if (qSearch) {
        const hay = `${lead.name || ""} ${lead.email || ""} ${lead.whatsapp || ""} ${lead.company || ""}`.toLowerCase();
        if (!hay.includes(qSearch)) return false;
      }
      if (!Number.isNaN(updatedSinceMs)) {
        const ts = Date.parse(lead.dataMovimentacao || lead.lastInteraction || lead.createdAt || "");
        if (Number.isNaN(ts) || ts < updatedSinceMs) return false;
      }
      return true;
    })
    .map(sanitizeLeadForApi);

  const sliced = filtered.slice(offset, offset + limit);
  res.json({
    success: true,
    system: sys.name,
    total: filtered.length,
    count: sliced.length,
    offset,
    limit,
    leads: sliced,
  });
});

externalIntegrationsRouter.get("/api/v1/leads/:id", authenticateExternalSystem, (req, res) => {
  const sys: ConnectedSystem = (req as any).externalSystem;
  const store = readStore();
  const lead = store.leadsSnapshot.find((l) => l && String(l.id) === req.params.id);
  if (!lead || !leadMatchesSystemScope(lead, sys)) {
    return res.status(404).json({ success: false, error: "Lead não encontrado ou fora do escopo deste sistema." });
  }
  res.json({ success: true, lead: sanitizeLeadForApi(lead) });
});

externalIntegrationsRouter.post("/api/v1/leads", authenticateExternalSystem, (req, res) => {
  const sys: ConnectedSystem = (req as any).externalSystem;
  const body = req.body || {};
  const name = String(body.name || "").trim();
  if (!name) {
    return res.status(400).json({ success: false, error: "O campo 'name' é obrigatório." });
  }

  const now = new Date().toISOString();
  const leadId = String(body.id || `lead_ext_${sys.slug}_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`);
  const tags = Array.from(
    new Set([
      sys.slug,
      ...(sys.filterTag ? [sys.filterTag] : []),
      ...(Array.isArray(body.tags) ? body.tags.map(String) : []),
    ])
  );

  const leadObj = {
    id: leadId,
    name,
    email: String(body.email || "").trim().toLowerCase(),
    whatsapp: String(body.whatsapp || body.phone || "").trim(),
    company: String(body.company || "").trim(),
    role: String(body.role || "").trim(),
    value: Number(body.value) || 0,
    stage: String(body.stage || "Leads").trim(),
    pipelineId: String(body.pipelineId || sys.filterPipelineId || "prospection").trim(),
    owner: String(body.owner || sys.name).trim(),
    source: String(body.source || `${sys.name} · API`).trim(),
    temperature: String(body.temperature || "Morno").trim(),
    classification: String(body.classification || "Lead").trim(),
    tags,
    score: Number(body.score) || 60,
    status: "Ativo",
    createdAt: now,
    dataMovimentacao: now,
    lastInteraction: now,
    metadata: {
      ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}),
      originSystem: sys.slug,
      externalSystemName: sys.name,
      externalLeadId: body.externalId || undefined,
    },
  };

  const store = readStore();
  // Atualiza snapshot imediatamente para leituras subsequentes
  const existingIdx = store.leadsSnapshot.findIndex((l) => l && l.id === leadId);
  if (existingIdx >= 0) {
    store.leadsSnapshot[existingIdx] = { ...store.leadsSnapshot[existingIdx], ...leadObj };
  } else {
    store.leadsSnapshot.unshift(leadObj);
  }

  // Enfileira para o SALEAD absorver e persistir no Google Drive / Sheets
  store.inboundInbox.push({
    inboxId: `inb_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    systemId: sys.id,
    systemName: sys.name,
    receivedAt: now,
    kind: "create_lead",
    payload: leadObj,
  });
  if (store.inboundInbox.length > MAX_INBOX) {
    store.inboundInbox = store.inboundInbox.slice(store.inboundInbox.length - MAX_INBOX);
  }
  writeStore(store);

  res.status(201).json({
    success: true,
    lead: sanitizeLeadForApi(leadObj),
    message: `Lead recebido no SALEAD com origem "${leadObj.source}".`,
  });
});

externalIntegrationsRouter.patch("/api/v1/leads/:id/stage", authenticateExternalSystem, (req, res) => {
  const sys: ConnectedSystem = (req as any).externalSystem;
  const newStage = String(req.body?.stage || "").trim();
  if (!newStage) {
    return res.status(400).json({ success: false, error: "O campo 'stage' é obrigatório." });
  }
  const store = readStore();
  const lead = store.leadsSnapshot.find((l) => l && String(l.id) === req.params.id);
  if (!lead || !leadMatchesSystemScope(lead, sys)) {
    return res.status(404).json({ success: false, error: "Lead não encontrado ou fora do escopo deste sistema." });
  }
  const now = new Date().toISOString();
  lead.stage = newStage;
  lead.dataMovimentacao = now;
  store.inboundInbox.push({
    inboxId: `inb_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    systemId: sys.id,
    systemName: sys.name,
    receivedAt: now,
    kind: "update_stage",
    payload: { id: lead.id, stage: newStage, updatedAt: now },
  });
  writeStore(store);
  res.json({ success: true, lead: sanitizeLeadForApi(lead) });
});
