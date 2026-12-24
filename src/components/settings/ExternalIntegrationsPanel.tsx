import React, { useCallback, useEffect, useState } from "react";
import {
  Webhook,
  Plus,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
  Send,
  Code2,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Power,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useData } from "@/hooks/use-data";

type WebhookEventType =
  | "lead.created"
  | "lead.updated"
  | "lead.stage_changed"
  | "lead.won";

interface ConnectedSystem {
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

interface WebhookLogEntry {
  id: string;
  systemId: string;
  systemName: string;
  event: string;
  leadId?: string;
  leadName?: string;
  url: string;
  status: "ok" | "error";
  statusCode?: number;
  error?: string;
  timestamp: string;
}

const EVENT_LABELS: { id: WebhookEventType; label: string }[] = [
  { id: "lead.created", label: "Novo lead criado" },
  { id: "lead.stage_changed", label: "Mudou de etapa" },
  { id: "lead.won", label: "Lead ganho / cliente" },
  { id: "lead.updated", label: "Dados atualizados" },
];

const QUICK_PRESETS = ["GUIE", "CARCONTROL", "FASTSELL"];

export const ExternalIntegrationsPanel: React.FC = () => {
  const { pipelines } = useData();
  const [systems, setSystems] = useState<ConnectedSystem[]>([]);
  const [logs, setLogs] = useState<WebhookLogEntry[]>([]);
  const [leadsCachedCount, setLeadsCachedCount] = useState(0);
  const [pendingInboxCount, setPendingInboxCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formName, setFormName] = useState("");
  const [formWebhookUrl, setFormWebhookUrl] = useState("");
  const [formPipelineId, setFormPipelineId] = useState("");
  const [formTag, setFormTag] = useState("");
  const [formSource, setFormSource] = useState("");
  const [formEvents, setFormEvents] = useState<WebhookEventType[]>([
    "lead.created",
    "lead.stage_changed",
    "lead.won",
  ]);
  const [saving, setSaving] = useState(false);

  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [openDocsId, setOpenDocsId] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [editingUrl, setEditingUrl] = useState<Record<string, string>>({});

  const baseUrl =
    typeof window !== "undefined" ? window.location.origin : "https://seu-salead.app";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch("/api/integrations/systems");
      if (!resp.ok) return;
      const json = await resp.json();
      setSystems(Array.isArray(json.systems) ? json.systems : []);
      setLogs(Array.isArray(json.logs) ? json.logs : []);
      setLeadsCachedCount(Number(json.leadsCachedCount) || 0);
      setPendingInboxCount(Number(json.pendingInboxCount) || 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyText = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(id);
      toast.success(`${label} copiado!`);
      setTimeout(() => setCopiedToken((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error("Não foi possível copiar automaticamente.");
    }
  };

  const openPreset = (presetName: string) => {
    setFormName(presetName);
    setFormTag(presetName.toLowerCase());
    setFormSource(presetName);
    setShowCreateForm(true);
  };

  const handleCreateSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const resp = await fetch("/api/integrations/systems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName.trim(),
          webhookUrl: formWebhookUrl.trim(),
          filterPipelineId: formPipelineId.trim() || undefined,
          filterTag: formTag.trim() || undefined,
          filterSourceContains: formSource.trim() || undefined,
          events: formEvents,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        toast.error(json?.error || "Erro ao cadastrar sistema.");
        return;
      }
      setFormName("");
      setFormWebhookUrl("");
      setFormPipelineId("");
      setFormTag("");
      setFormSource("");
      setShowCreateForm(false);
      setOpenDocsId(json.system.id);
      toast.success(`Sistema "${json.system.name}" conectado! API Key gerada.`);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (sys: ConnectedSystem) => {
    const resp = await fetch(`/api/integrations/systems/${encodeURIComponent(sys.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !sys.enabled }),
    });
    if (resp.ok) {
      toast.info(`${sys.name} ${!sys.enabled ? "ativado" : "pausado"}.`);
      await loadData();
    }
  };

  const handleSaveWebhookUrl = async (sys: ConnectedSystem) => {
    const nextUrl = editingUrl[sys.id] ?? sys.webhookUrl;
    const resp = await fetch(`/api/integrations/systems/${encodeURIComponent(sys.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhookUrl: nextUrl.trim() }),
    });
    if (resp.ok) {
      toast.success("URL do webhook atualizada!");
      await loadData();
    }
  };

  const handleRegenerateKey = async (sys: ConnectedSystem) => {
    const resp = await fetch(
      `/api/integrations/systems/${encodeURIComponent(sys.id)}/regenerate-key`,
      { method: "POST" }
    );
    if (resp.ok) {
      toast.success(`Nova API Key gerada para ${sys.name}. Atualize o outro sistema.`);
      await loadData();
    }
  };

  const handleTestWebhook = async (sys: ConnectedSystem) => {
    setTestingId(sys.id);
    try {
      const resp = await fetch(
        `/api/integrations/systems/${encodeURIComponent(sys.id)}/test-webhook`,
        { method: "POST" }
      );
      const json = await resp.json();
      if (json.ok) {
        toast.success(`Webhook de teste recebido por ${sys.name} (HTTP ${json.statusCode})!`);
      } else {
        toast.error(`Falha ao enviar para ${sys.name}: ${json.error || "Erro"}`);
      }
      await loadData();
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteSystem = async (sys: ConnectedSystem) => {
    const resp = await fetch(`/api/integrations/systems/${encodeURIComponent(sys.id)}`, {
      method: "DELETE",
    });
    if (resp.ok) {
      toast.info(`Sistema "${sys.name}" removido.`);
      await loadData();
    }
  };

  const toggleFormEvent = (ev: WebhookEventType) => {
    setFormEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
    );
  };

  return (
    <div className="bg-card border border-border rounded-[1.75rem] p-6 md:p-8 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-orange-500/12 border border-orange-500/25 flex items-center justify-center text-orange-600 dark:text-orange-400 shrink-0">
            <Webhook className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-foreground">
              API Externa & Webhooks (Hub de Leads)
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl">
              Use o SALEAD como central comercial de prospecção e marketing para{" "}
              <strong>GUIE, CARCONTROL, FASTSELL</strong> e outros sistemas. Cada sistema recebe sua própria API Key, filtro de leads e webhook assinado.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-muted-foreground font-mono">
              <span>Leads na API: <strong className="text-foreground">{leadsCachedCount}</strong></span>
              <span>·</span>
              <span>Na fila de entrada: <strong className="text-foreground">{pendingInboxCount}</strong></span>
              <span>·</span>
              <span>Endpoint: <strong className="text-foreground">{baseUrl}/api/v1/leads</strong></span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            className="h-9 px-3 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreateForm ? "Fechar formulário" : "Conectar Sistema"}
          </button>
        </div>
      </div>

      {/* Atalhos rápidos para GUIE, CARCONTROL, FASTSELL */}
      {!showCreateForm && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground font-semibold">Cadastro rápido:</span>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => openPreset(preset)}
              className="h-7 px-3 rounded-lg border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 text-foreground font-bold text-[11px] transition-colors cursor-pointer"
            >
              + {preset}
            </button>
          ))}
        </div>
      )}

      {/* Formulário de novo sistema */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSystem}
          className="p-5 rounded-2xl border border-primary/30 bg-muted/20 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Nome do sistema *
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ex.: GUIE, CARCONTROL ou FASTSELL"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-foreground">
              URL do Webhook de destino (opcional)
              <input
                type="url"
                value={formWebhookUrl}
                onChange={(e) => setFormWebhookUrl(e.target.value)}
                placeholder="https://seu-sistema.com/api/webhooks/salead"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono font-normal"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Filtrar por Funil (opcional)
              <select
                value={formPipelineId}
                onChange={(e) => setFormPipelineId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              >
                <option value="">Todos os funis</option>
                {pipelines.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Filtrar por Tag (opcional)
              <input
                type="text"
                value={formTag}
                onChange={(e) => setFormTag(e.target.value)}
                placeholder="Ex.: guie"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Filtrar por texto na Origem (opcional)
              <input
                type="text"
                value={formSource}
                onChange={(e) => setFormSource(e.target.value)}
                placeholder="Ex.: CARCONTROL"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-foreground">Eventos enviados pelo Webhook</p>
            <div className="flex flex-wrap gap-3">
              {EVENT_LABELS.map((ev) => (
                <label key={ev.id} className="inline-flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formEvents.includes(ev.id)}
                    onChange={() => toggleFormEvent(ev.id)}
                    className="rounded border-border"
                  />
                  <span>{ev.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="h-9 px-4 rounded-xl border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
            >
              {saving ? "Criando..." : "Criar Conexão & Gerar API Key"}
            </button>
          </div>
        </form>
      )}

      {/* Lista de sistemas conectados */}
      {systems.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-border text-xs text-muted-foreground">
          Nenhum sistema externo conectado ainda. Clique em <strong>+ GUIE</strong>, <strong>+ CARCONTROL</strong> ou <strong>+ FASTSELL</strong> acima para gerar uma API Key em segundos.
        </div>
      ) : (
        <div className="space-y-4">
          {systems.map((sys) => {
            const revealed = Boolean(revealedKeys[sys.id]);
            const docsOpen = openDocsId === sys.id;
            const currentUrl = editingUrl[sys.id] ?? sys.webhookUrl;

            const curlGet = `curl -H "Authorization: Bearer ${sys.apiKey}" "${baseUrl}/api/v1/leads?limit=50"`;
            const curlPost = `curl -X POST -H "Authorization: Bearer ${sys.apiKey}" -H "Content-Type: application/json" \\\n  -d '{"name":"João Silva","whatsapp":"11999999999","email":"joao@empresa.com","source":"${sys.name} · Cadastro"}' \\\n  "${baseUrl}/api/v1/leads"`;
            const jsExample = `// Buscar leads deste sistema (GET)\nconst res = await fetch("${baseUrl}/api/v1/leads?stage=4.%20Ganho", {\n  headers: { Authorization: "Bearer ${sys.apiKey}" }\n});\nconst { leads } = await res.json();\n\n// Enviar novo lead para o SALEAD (POST)\nawait fetch("${baseUrl}/api/v1/leads", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    Authorization: "Bearer ${sys.apiKey}"\n  },\n  body: JSON.stringify({\n    name: "Maria Souza",\n    whatsapp: "11988887777",\n    email: "maria@empresa.com",\n    source: "${sys.name} · Site"\n  })\n});`;

            return (
              <div
                key={sys.id}
                className={cn(
                  "rounded-2xl border p-4 sm:p-5 space-y-4 bg-muted/15",
                  sys.enabled ? "border-border" : "border-border/60 opacity-75"
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-sm text-foreground">{sys.name}</h4>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                          {sys.slug}
                        </span>
                        <span
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded",
                            sys.enabled
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {sys.enabled ? "Ativo" : "Pausado"}
                        </span>
                        {sys.lastDeliveryStatus === "ok" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Último envio: HTTP {sys.lastDeliveryCode}
                          </span>
                        )}
                        {sys.lastDeliveryStatus === "error" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="h-3 w-3" /> {sys.lastDeliveryError || "Erro no webhook"}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        Escopo:{" "}
                        {[
                          sys.filterPipelineId ? `Funil: ${sys.filterPipelineId}` : "Todos os funis",
                          sys.filterTag ? `Tag: ${sys.filterTag}` : null,
                          sys.filterSourceContains ? `Origem contém: ${sys.filterSourceContains}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(sys)}
                      className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Power className="h-3 w-3" />
                      {sys.enabled ? "Pausar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenDocsId(docsOpen ? null : sys.id)}
                      className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Code2 className="h-3.5 w-3.5 text-primary" />
                      API & Exemplos
                      {docsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSystem(sys)}
                      className="h-8 w-8 rounded-lg border border-border bg-card hover:bg-destructive/10 text-muted-foreground hover:text-destructive grid place-items-center cursor-pointer"
                      title="Remover sistema"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* API Key + Webhook Secret */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">API Key (Authorization: Bearer)</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        type={revealed ? "text" : "password"}
                        value={sys.apiKey}
                        className="flex-1 h-8 px-2.5 rounded-lg border border-border bg-background font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setRevealedKeys((p) => ({ ...p, [sys.id]: !p[sys.id] }))}
                        className="h-8 w-8 rounded-lg border border-border bg-card hover:bg-muted grid place-items-center cursor-pointer"
                        title="Mostrar/ocultar"
                      >
                        {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(sys.apiKey, `key_${sys.id}`, "API Key")}
                        className="h-8 w-8 rounded-lg border border-border bg-card hover:bg-muted grid place-items-center cursor-pointer"
                        title="Copiar API Key"
                      >
                        {copiedToken === `key_${sys.id}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerateKey(sys)}
                        className="h-8 w-8 rounded-lg border border-border bg-card hover:bg-muted grid place-items-center cursor-pointer"
                        title="Gerar nova API Key"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Webhook URL (disparo automático)</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={currentUrl}
                        onChange={(e) =>
                          setEditingUrl((prev) => ({ ...prev, [sys.id]: e.target.value }))
                        }
                        placeholder="https://sistema.com/api/webhooks/salead"
                        className="flex-1 h-8 px-2.5 rounded-lg border border-border bg-background font-mono text-[11px]"
                      />
                      {currentUrl !== sys.webhookUrl && (
                        <button
                          type="button"
                          onClick={() => handleSaveWebhookUrl(sys)}
                          className="h-8 px-2.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-bold cursor-pointer"
                        >
                          Salvar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleTestWebhook(sys)}
                        disabled={testingId === sys.id || !sys.webhookUrl}
                        className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <Send className={cn("h-3 w-3", testingId === sys.id && "animate-pulse")} />
                        Testar
                      </button>
                    </div>
                  </div>
                </div>

                {/* Drawer com documentação e exemplos prontos */}
                {docsOpen && (
                  <div className="pt-3 border-t border-border space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-foreground">
                        Webhook Secret (HMAC-SHA256 — header <code className="font-mono text-[11px]">x-salead-signature</code>)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(sys.webhookSecret, `sec_${sys.id}`, "Webhook Secret")}
                        className="h-7 px-2.5 rounded-lg border border-border bg-card hover:bg-muted font-mono text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedToken === `sec_${sys.id}` ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        <span>{revealed ? sys.webhookSecret : "Copiar secret"}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#0d1117] border border-border p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase">
                          <span>cURL — Buscar Leads (GET)</span>
                          <button
                            type="button"
                            onClick={() => copyText(curlGet, `cg_${sys.id}`, "cURL GET")}
                            className="text-orange-400 hover:underline cursor-pointer"
                          >
                            Copiar
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto whitespace-pre-wrap break-all">{curlGet}</pre>
                      </div>
                      <div className="rounded-xl bg-[#0d1117] border border-border p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase">
                          <span>cURL — Enviar Lead (POST)</span>
                          <button
                            type="button"
                            onClick={() => copyText(curlPost, `cp_${sys.id}`, "cURL POST")}
                            className="text-orange-400 hover:underline cursor-pointer"
                          >
                            Copiar
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto whitespace-pre-wrap break-all">{curlPost}</pre>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0d1117] border border-border p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase">
                        <span>JavaScript / Node / Next.js</span>
                        <button
                          type="button"
                          onClick={() => copyText(jsExample, `js_${sys.id}`, "Exemplo JS")}
                          className="text-orange-400 hover:underline cursor-pointer"
                        >
                          Copiar
                        </button>
                      </div>
                      <pre className="text-[11px] font-mono text-sky-300 overflow-x-auto whitespace-pre">{jsExample}</pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Logs recentes de entrega */}
      {logs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-border">
          <h4 className="text-xs font-bold text-foreground">Últimos envios de Webhook</h4>
          <div className="max-h-44 overflow-y-auto divide-y divide-border rounded-xl border border-border">
            {logs.slice(0, 15).map((l) => (
              <div key={l.id} className="px-3 py-2 flex items-center justify-between gap-3 text-[11px]">
                <div className="min-w-0">
                  <span className="font-bold text-foreground">{l.systemName}</span>{" "}
                  <span className="font-mono text-muted-foreground">{l.event}</span>
                  {l.leadName && <span className="text-muted-foreground"> · {l.leadName}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      "font-mono font-bold",
                      l.status === "ok"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {l.status === "ok" ? `HTTP ${l.statusCode}` : l.error || "Erro"}
                  </span>
                  <span className="text-muted-foreground font-mono">
                    {new Date(l.timestamp).toLocaleTimeString("pt-BR")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
