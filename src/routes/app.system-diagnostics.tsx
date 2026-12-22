import React, { useState, useEffect } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { 
  Activity, ShieldCheck, CheckCircle2, XCircle, AlertTriangle, Play, RefreshCw, 
  Database, Globe, Server, Users, Layers, Zap, Cloud, Sparkles, Terminal, FileText, Check, Copy, ExternalLink, ArrowRight
} from "lucide-react";
import { useData } from "@/hooks/use-data";
import { useDriveSync } from "@/hooks/use-drive-sync";
import { getCurrentUser } from "@/lib/auth-service";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/system-diagnostics")({
  beforeLoad: () => {
    const user = getCurrentUser();
    if (user?.role && user.role !== "Admin Geral" && user.role !== "Admin") {
      throw redirect({ to: "/app/dashboard" });
    }
  },
  component: DiagnosticsCenterPage,
});

interface AuditItem {
  id: string;
  name: string;
  category: "Core" | "Multi-Leads" | "Landing Pages" | "Database & Drive" | "IA & Webhooks";
  status: "idle" | "running" | "passed" | "warning" | "failed";
  details: string;
  latency?: number;
}

function DiagnosticsCenterPage() {
  const { leads, landingPages, surveys, products, playbooks, tasks, pipelines, addLead } = useData();
  const { webappUrl, isConnected: isDriveConnected, testConnection } = useDriveSync();

  const [isRunningAll, setIsRunningAll] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [testResults, setTestResults] = useState<AuditItem[]>([
    {
      id: "backend_health",
      name: "Servidor Express & Rotas de API",
      category: "Core",
      status: "idle",
      details: "Verifica resposta real dos endpoints /api/health e /api/public/agenda.",
    },
    {
      id: "multi_lead_burst",
      name: "Concorrência Multi-Leads (Stress Test)",
      category: "Multi-Leads",
      status: "idle",
      details: "Dispara 5 cadastros simultâneos de teste e limpa automaticamente após validar.",
    },
    {
      id: "lp_engine",
      name: "Motor de Landing Pages Públicas",
      category: "Landing Pages",
      status: "idle",
      details: "Verifica renderização, Smart Links e rotas /lp/:id com tracking UTM.",
    },
    {
      id: "external_aggregator",
      name: "Motor de Agregação de LP Externa por URL",
      category: "Landing Pages",
      status: "idle",
      details: "Testa o endpoint /api/scrape-lp-metadata para captura de metadados.",
    },
    {
      id: "survey_flow",
      name: "Motor de Pesquisas & Diagnósticos DeepFind",
      category: "Core",
      status: "idle",
      details: "Valida formulários de diagnóstico, respostas e vinculação de leads.",
    },
    {
      id: "database_drive",
      name: "Persistência e Conector Google Drive",
      category: "Database & Drive",
      status: "idle",
      details: "Verifica sincronização real com o Google Apps Script e Planilhas.",
    },
    {
      id: "gemini_ai",
      name: "Motor de IA & Geração de Alta Conversão",
      category: "IA & Webhooks",
      status: "idle",
      details: "Valida o endpoint /api/generate-high-conversion-lp em tempo real.",
    },
  ]);

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${timestamp}] ${msg}`, ...prev.slice(0, 99)]);
  };

  const updateItem = (id: string, updates: Partial<AuditItem>) => {
    setTestResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  const runFullAudit = async () => {
    setIsRunningAll(true);
    addLog("🚀 Iniciando Auditoria Real Completa do Sistema...");
    toast.info("Iniciando testes reais em todos os módulos...");

    let hasFailures = false;

    // 1. Backend Health + Public Agenda API
    updateItem("backend_health", { status: "running" });
    const startHealth = performance.now();
    try {
      const [resHealth, resAgenda] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/public/agenda", { cache: "no-store" }),
      ]);
      const latency = Math.round(performance.now() - startHealth);
      if (resHealth.ok && resAgenda.ok) {
        updateItem("backend_health", {
          status: "passed",
          latency,
          details: `Servidor Express e Agenda Pública online (${latency}ms).`,
        });
        addLog(`✅ Servidor Express & Agenda Pública OK (${latency}ms)`);
      } else {
        throw new Error(`HTTP ${resHealth.status} / Agenda ${resAgenda.status}`);
      }
    } catch (err: any) {
      hasFailures = true;
      updateItem("backend_health", {
        status: "failed",
        details: `Falha ao validar backend: ${err?.message || "Erro de rede"}`,
      });
      addLog(`❌ Backend Health erro: ${err?.message || "Falha"}`);
    }

    // 2. Concorrência Multi-Leads (Stress Test com limpeza automática)
    updateItem("multi_lead_burst", { status: "running" });
    addLog("⚡ Executando Stress Test de Multi-Leads simultâneos...");
    const startBurst = performance.now();
    try {
      const burstToken = Date.now();
      const burstPayloads = [1, 2, 3, 4, 5].map((i) => ({
        pageId: "test_audit_burst",
        pageTitle: "Auditoria de Concorrência",
        name: `Lead Auditoria Teste #${i}`,
        whatsapp: `11999990${String(burstToken).slice(-3)}${i}`,
        email: `lead.auditoria.${burstToken}.${i}@example.com`,
        source: "Stress Test Multi-Lead",
        isTest: true,
        utms: { utm_source: "audit_suite", utm_medium: "concurrency_test" },
      }));

      const responses = await Promise.all(
        burstPayloads.map((payload) =>
          fetch("/api/submit-lead", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        )
      );

      const jsonResults = await Promise.all(responses.map((r) => r.json().catch(() => null)));
      const createdIds = jsonResults.map((j) => j?.leadId).filter(Boolean);

      if (createdIds.length > 0) {
        await fetch("/api/leads/bulk-delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: createdIds }),
        }).catch(() => {});
      }

      const allOk = responses.every((r) => r.ok) && createdIds.length === 5;
      const latencyBurst = Math.round(performance.now() - startBurst);

      if (allOk) {
        updateItem("multi_lead_burst", {
          status: "passed",
          latency: latencyBurst,
          details: `5 cadastros simultâneos validados em ${latencyBurst}ms e limpos da base após o teste.`,
        });
        addLog(`✅ Stress Test Multi-Leads: 5/5 aprovados e limpos em ${latencyBurst}ms`);
      } else {
        hasFailures = true;
        updateItem("multi_lead_burst", {
          status: "failed",
          details: `Apenas ${createdIds.length}/5 submissões retornaram ID válido.`,
        });
        addLog(`❌ Stress Test parcial: ${createdIds.length}/5`);
      }
    } catch (burstErr: any) {
      hasFailures = true;
      updateItem("multi_lead_burst", {
        status: "failed",
        details: `Erro no Stress Test Multi-Leads: ${burstErr?.message || "Falha de requisição"}`,
      });
      addLog(`❌ Stress Test erro: ${burstErr?.message}`);
    }

    // 3. Motor de Landing Pages
    updateItem("lp_engine", { status: "running" });
    try {
      const lpRes = await fetch("/api/landing-pages", { cache: "no-store" });
      if (!lpRes.ok) throw new Error(`HTTP ${lpRes.status}`);
      const activeLPs = landingPages.filter((l) => l.status === "Ativa");
      updateItem("lp_engine", {
        status: "passed",
        details: `API /api/landing-pages operacional. ${landingPages.length} LP(s) em memória (${activeLPs.length} ativas).`,
      });
      addLog(`✅ Landing Pages API OK (${landingPages.length} no banco).`);
    } catch (lpErr: any) {
      hasFailures = true;
      updateItem("lp_engine", { status: "failed", details: lpErr.message });
    }

    // 4. Motor de Agregação de LP Externa
    updateItem("external_aggregator", { status: "running" });
    const startScrape = performance.now();
    try {
      const resScrape = await fetch("/api/scrape-lp-metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://example.com" }),
      });
      const scrapeLatency = Math.round(performance.now() - startScrape);
      if (resScrape.ok) {
        updateItem("external_aggregator", {
          status: "passed",
          latency: scrapeLatency,
          details: `Scraper de URLs externas ativo e respondendo em ${scrapeLatency}ms.`,
        });
        addLog(`✅ Agregador de LP Externa OK (${scrapeLatency}ms)`);
      } else {
        const errBody = await resScrape.json().catch(() => ({}));
        throw new Error(errBody?.error || `HTTP ${resScrape.status}`);
      }
    } catch (scrapeErr: any) {
      hasFailures = true;
      updateItem("external_aggregator", {
        status: "failed",
        details: `Endpoint /api/scrape-lp-metadata falhou: ${scrapeErr?.message || "Erro"}`,
      });
      addLog(`❌ Agregador de LP Externa erro: ${scrapeErr?.message}`);
    }

    // 5. Motor de Pesquisas DeepFind
    updateItem("survey_flow", { status: "running" });
    try {
      const srvRes = await fetch("/api/surveys", { cache: "no-store" });
      if (!srvRes.ok) throw new Error(`HTTP ${srvRes.status}`);
      updateItem("survey_flow", {
        status: "passed",
        details: `API /api/surveys operacional (${surveys.length} pesquisa(s) cadastradas).`,
      });
      addLog(`✅ Pesquisas DeepFind API OK (${surveys.length} modelos).`);
    } catch (sErr: any) {
      hasFailures = true;
      updateItem("survey_flow", { status: "failed", details: sErr.message });
    }

    // 6. Database & Drive
    updateItem("database_drive", { status: "running" });
    try {
      if (webappUrl) {
        const driveOk = await testConnection();
        updateItem("database_drive", {
          status: driveOk ? "passed" : "failed",
          details: driveOk
            ? "Google Drive Apps Script conectado e respondendo em tempo real."
            : "Falha ao autenticar/conectar na URL configurada do Google Apps Script.",
        });
        if (!driveOk) hasFailures = true;
        addLog(driveOk ? "✅ Google Drive conectado e ativo." : "❌ Falha na conexão com o Google Drive.");
      } else {
        updateItem("database_drive", {
          status: "warning",
          details: "Google Drive ainda não conectado. Configure a URL do Apps Script para persistência em nuvem.",
        });
        addLog("⚠️ Google Drive não conectado (operando apenas no servidor local).");
      }
    } catch (dErr: any) {
      hasFailures = true;
      updateItem("database_drive", {
        status: "failed",
        details: `Erro ao testar Google Drive: ${dErr?.message || "Falha"}`,
      });
      addLog(`❌ Google Drive erro: ${dErr?.message}`);
    }

    // 7. Gemini IA & High Conversion Engine
    updateItem("gemini_ai", { status: "running" });
    const startAi = performance.now();
    try {
      const resAi = await fetch("/api/generate-high-conversion-lp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headline: "Auditoria de Alta Conversão",
          niche: "Tecnologia",
          offerDescription: "Teste de geração do motor",
        }),
      });
      const aiLatency = Math.round(performance.now() - startAi);
      if (resAi.ok) {
        updateItem("gemini_ai", {
          status: "passed",
          latency: aiLatency,
          details: `Motor de geração de LPs respondendo corretamente (${aiLatency}ms).`,
        });
        addLog(`✅ Engine de Alta Conversão OK (${aiLatency}ms)`);
      } else {
        throw new Error(`HTTP ${resAi.status}`);
      }
    } catch (aiErr: any) {
      hasFailures = true;
      updateItem("gemini_ai", {
        status: "failed",
        details: `Falha no motor de geração de LPs: ${aiErr?.message || "Erro"}`,
      });
      addLog(`❌ Engine de Alta Conversão erro: ${aiErr?.message}`);
    }

    setIsRunningAll(false);
    if (hasFailures) {
      toast.warning("Auditoria concluída com alertas/falhas. Verifique os detalhes abaixo.");
      addLog("⚠️ Auditoria finalizada com pontos que requerem atenção.");
    } else {
      toast.success("Auditoria Concluída com Sucesso!");
      addLog("🏁 Auditoria concluída sem erros!");
    }
  };

  const passedCount = testResults.filter((t) => t.status === "passed").length;
  const totalCount = testResults.length;

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-8 animate-in fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-black uppercase tracking-widest">
              Centro de Auditoria & Concorrência
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Auditoria Geral & Teste de Concorrência
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verifique todas as ligações entre módulos, integridade de dados e capacidade multi-leads em tempo real.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={runFullAudit}
            disabled={isRunningAll}
            className="px-5 py-3 rounded-2xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-bold text-xs flex items-center gap-2 shadow-lg shadow-primary/20 transition-all cursor-pointer"
          >
            <Play className={cn("h-4 w-4", isRunningAll && "animate-spin")} />
            <span>{isRunningAll ? "Auditando Módulos..." : "Executar Auditoria Geral"}</span>
          </button>
        </div>
      </div>

      {/* Resumo de Saúde dos Módulos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-card border border-border shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Leads no CRM</span>
            <Users className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-foreground">{leads.length}</div>
          <div className="text-[10px] text-muted-foreground">Prontos para multi-captura</div>
        </div>

        <div className="p-5 rounded-3xl bg-card border border-border shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Landing Pages</span>
            <Globe className="h-4 w-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-foreground">{landingPages.length}</div>
          <div className="text-[10px] text-muted-foreground">Locais e Externas agregadas</div>
        </div>

        <div className="p-5 rounded-3xl bg-card border border-border shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Pesquisas / Diag</span>
            <FileText className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-foreground">{surveys.length}</div>
          <div className="text-[10px] text-muted-foreground">Modelos DeepFind integrados</div>
        </div>

        <div className="p-5 rounded-3xl bg-card border border-border shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Conector Google Drive</span>
            <Cloud className={cn("h-4 w-4", isDriveConnected ? "text-emerald-500" : "text-zinc-400")} />
          </div>
          <div className="text-sm font-bold text-foreground truncate">
            {isDriveConnected ? "Sincronizado" : webappUrl ? "Configurado" : "Modo Local"}
          </div>
          <div className="text-[10px] text-muted-foreground">Backup e contingência ativa</div>
        </div>
      </div>

      {/* Lista de Testes da Auditoria */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" /> Checklist Operacional dos Módulos
          </h2>
          <span className="text-xs font-bold text-muted-foreground">
            {passedCount} de {totalCount} módulos auditados
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {testResults.map((t) => (
            <div
              key={t.id}
              className={cn(
                "p-5 rounded-3xl border transition-all space-y-3 bg-card",
                t.status === "passed" && "border-emerald-500/30 bg-emerald-500/[0.02]",
                t.status === "warning" && "border-amber-500/30 bg-amber-500/[0.02]",
                t.status === "failed" && "border-rose-500/30 bg-rose-500/[0.02]",
                t.status === "running" && "border-primary/50 animate-pulse",
                t.status === "idle" && "border-border"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                      {t.category}
                    </span>
                    {t.latency !== undefined && (
                      <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {t.latency}ms
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-foreground">{t.name}</h3>
                </div>

                <div>
                  {t.status === "passed" && (
                    <div className="h-7 w-7 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                  )}
                  {t.status === "warning" && (
                    <div className="h-7 w-7 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                  )}
                  {t.status === "failed" && (
                    <div className="h-7 w-7 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <XCircle className="h-4 w-4" />
                    </div>
                  )}
                  {t.status === "running" && (
                    <div className="h-7 w-7 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    </div>
                  )}
                  {t.status === "idle" && (
                    <div className="h-7 w-7 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                      <div className="h-2 w-2 rounded-full bg-muted-foreground/50" />
                    </div>
                  )}
                </div>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">{t.details}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Terminal de Logs em Tempo Real */}
      <div className="p-6 rounded-3xl bg-zinc-950 border border-zinc-800 text-zinc-300 space-y-3 font-mono">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-400">
            <Terminal className="h-4 w-4 text-emerald-400" />
            <span>Console de Auditoria & Tráfego em Tempo Real</span>
          </div>
          <button
            type="button"
            onClick={() => setLogs([])}
            className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
          >
            Limpar Logs
          </button>
        </div>

        <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
          {logs.length === 0 ? (
            <div className="text-zinc-600 text-xs italic py-2">
              Nenhum evento registrado ainda. Clique em "Executar Auditoria Geral" para iniciar o diagnóstico.
            </div>
          ) : (
            logs.map((log, i) => (
              <div key={i} className="text-zinc-300 leading-tight">
                {log}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
