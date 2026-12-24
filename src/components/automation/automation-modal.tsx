"use client";

import React, { useState } from "react";
import { X, Save, Zap, Activity, Settings2, Filter } from "lucide-react";
import { type Automation, useData } from "@/hooks/use-data";
import {
  type AutomationEvent,
  type AutomationPriority,
  type AutomationActionType,
} from "@/lib/automation-types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface AutomationModalProps {
  automation?: Partial<Automation> & Record<string, any>;
  onClose: () => void;
  onSave: (a: Partial<Automation> & Record<string, any>) => void;
}

const EVENTS: { value: AutomationEvent; label: string }[] = [
  { value: "lead.created", label: "Lead Criado (Inbound)" },
  { value: "lead.stage_changed", label: "Lead mudou de Etapa" },
  { value: "lead.sla_breach", label: "SLA atingiu Crítico (48h+) / Vencido (72h+)" },
  { value: "task.completed", label: "Tarefa Concluída" },
  { value: "survey.responded", label: "Pesquisa Respondida" },
];

const ACTIONS: { value: AutomationActionType; label: string }[] = [
  { value: "create_task", label: "Criar Tarefa" },
  { value: "move_lead", label: "Mover Lead" },
  { value: "assign_round_robin", label: "Round-Robin" },
  { value: "add_tag", label: "Adicionar Tag" },
  { value: "update_score", label: "Ajustar Score" },
  { value: "add_note", label: "Adicionar Nota" },
  { value: "notify", label: "Alerta no Painel" },
  { value: "webhook", label: "Disparar Webhook" },
];

const CATEGORIES = ["Vendas", "Marketing", "SLA", "Operacional"];

export function AutomationModal({ automation, onClose, onSave }: AutomationModalProps) {
  const { pipelines } = useData();
  const [form, setForm] = useState({
    name: automation?.name || "",
    category: automation?.category || "Vendas",
    triggerEvent: (automation?.triggerEvent as AutomationEvent) || "lead.created",
    priority: (automation?.priority as AutomationPriority) || "media",
    actionType: (automation?.actionType as AutomationActionType) || "create_task",
    filterConditions: {
      pipelineId: automation?.filterConditions?.pipelineId || "",
      stage: automation?.filterConditions?.stage || "",
      temperature: automation?.filterConditions?.temperature || "",
      minScore:
        automation?.filterConditions?.minScore !== undefined
          ? String(automation.filterConditions.minScore)
          : "",
    },
    actionConfig: {
      title: "",
      dueDays: 1,
      text: "",
      message: "",
      points: 10,
      tag: "",
      pipelineId: pipelines?.[0]?.id || "execution",
      stage: "Leads",
      roleFilter: "",
      webhookUrl: "",
      ...(automation?.actionConfig || {}),
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Dê um nome para a automação.");
    if (
      form.actionType === "webhook" &&
      !/^https?:\/\//i.test(String(form.actionConfig.webhookUrl || "").trim())
    ) {
      return toast.error("Informe uma URL de webhook válida (http:// ou https://).");
    }

    const triggerLabel =
      EVENTS.find((ev) => ev.value === form.triggerEvent)?.label ||
      "Evento customizado";
    const actionLabel =
      ACTIONS.find((a) => a.value === form.actionType)?.label ||
      "Ação customizada";

    const cleanFilters: Record<string, any> = {};
    if (form.filterConditions.pipelineId.trim()) {
      cleanFilters.pipelineId = form.filterConditions.pipelineId.trim();
    }
    if (form.filterConditions.stage.trim()) {
      cleanFilters.stage = form.filterConditions.stage.trim();
    }
    if (form.filterConditions.temperature.trim()) {
      cleanFilters.temperature = form.filterConditions.temperature.trim();
    }
    if (form.filterConditions.minScore.trim() !== "") {
      cleanFilters.minScore = Number(form.filterConditions.minScore);
    }

    onSave({
      ...automation,
      name: form.name.trim(),
      category: form.category,
      triggerEvent: form.triggerEvent,
      priority: form.priority,
      actionType: form.actionType,
      actionConfig: form.actionConfig,
      filterConditions:
        Object.keys(cleanFilters).length > 0 ? cleanFilters : undefined,
      trigger: triggerLabel,
      action: actionLabel,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[120] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-background border border-border rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95">
        <div className="p-6 border-b border-border flex items-center justify-between bg-gradient-surface">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">
                {automation?.id ? "Editar Automação" : "Nova Automação Comercial"}
              </h2>
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-black">
                Workflow Inteligente
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-8 space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-black text-muted-foreground">
                Nome da Automação
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full bg-muted/50 border border-border rounded-xl px-4 py-2.5 text-sm"
                placeholder="Ex: Mover lead quente para Closer"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-black text-muted-foreground">
                Categoria
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full bg-muted/50 border border-border rounded-xl px-4 py-2.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-border">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-black text-primary flex items-center gap-2">
                <Activity className="h-3 w-3" /> Evento de Gatilho
              </label>
              <select
                value={form.triggerEvent}
                onChange={(e) =>
                  setForm({
                    ...form,
                    triggerEvent: e.target.value as AutomationEvent,
                  })
                }
                className="w-full bg-muted/50 border border-border rounded-xl px-4 py-2.5 text-sm"
              >
                {EVENTS.map((ev) => (
                  <option key={ev.value} value={ev.value}>
                    {ev.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-black text-muted-foreground">
                Prioridade
              </label>
              <div className="flex gap-2">
                {(["baixa", "media", "alta", "urgente"] as AutomationPriority[]).map(
                  (p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setForm({ ...form, priority: p })}
                      className={cn(
                        "flex-1 py-2 text-[8px] font-black uppercase tracking-tighter rounded-lg border transition-all",
                        form.priority === p
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted/30 border-border text-muted-foreground"
                      )}
                    >
                      {p}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-border">
            <label className="text-[10px] uppercase font-black text-muted-foreground flex items-center gap-2">
              <Filter className="h-3 w-3" /> Condições (opcional)
            </label>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={form.filterConditions.pipelineId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    filterConditions: {
                      ...form.filterConditions,
                      pipelineId: e.target.value,
                    },
                  })
                }
                className="bg-muted/50 border border-border rounded-xl px-3 py-2 text-xs"
              >
                <option value="">Qualquer funil</option>
                {(pipelines || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                value={form.filterConditions.stage}
                onChange={(e) =>
                  setForm({
                    ...form,
                    filterConditions: {
                      ...form.filterConditions,
                      stage: e.target.value,
                    },
                  })
                }
                placeholder="Etapa (ex: Ganho)"
                className="bg-muted/50 border border-border rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={form.filterConditions.temperature}
                onChange={(e) =>
                  setForm({
                    ...form,
                    filterConditions: {
                      ...form.filterConditions,
                      temperature: e.target.value,
                    },
                  })
                }
                className="bg-muted/50 border border-border rounded-xl px-3 py-2 text-xs"
              >
                <option value="">Qualquer temp.</option>
                <option value="Quente">Quente</option>
                <option value="Morno">Morno</option>
                <option value="Frio">Frio</option>
              </select>
              <input
                type="number"
                value={form.filterConditions.minScore}
                onChange={(e) =>
                  setForm({
                    ...form,
                    filterConditions: {
                      ...form.filterConditions,
                      minScore: e.target.value,
                    },
                  })
                }
                placeholder="Score mín."
                className="bg-muted/50 border border-border rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-border">
            <label className="text-[10px] uppercase font-black text-primary flex items-center gap-2">
              <Settings2 className="h-3 w-3" /> Ação a Executar
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACTIONS.map((act) => (
                <button
                  key={act.value}
                  type="button"
                  onClick={() => setForm({ ...form, actionType: act.value })}
                  className={cn(
                    "p-3 rounded-xl border transition-all text-center flex flex-col items-center gap-1.5",
                    form.actionType === act.value
                      ? "bg-primary/5 border-primary text-primary"
                      : "bg-muted/30 border-border text-muted-foreground"
                  )}
                >
                  <div className="text-[9px] font-black uppercase leading-tight">
                    {act.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="bg-muted/30 border border-border rounded-2xl p-6 space-y-4">
              {form.actionType === "create_task" && (
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Título da Tarefa
                    </label>
                    <input
                      required
                      value={form.actionConfig.title}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            title: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                      placeholder="O que o robô deve agendar?"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Prazo (dias)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.actionConfig.dueDays ?? 1}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            dueDays: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              {form.actionType === "move_lead" && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Funil de Destino
                    </label>
                    <select
                      value={form.actionConfig.pipelineId}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            pipelineId: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                    >
                      {(pipelines || []).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Etapa de Destino
                    </label>
                    <input
                      required
                      value={form.actionConfig.stage}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            stage: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                      placeholder="Ex: Oportunidade, Onboarding..."
                    />
                  </div>
                </div>
              )}

              {form.actionType === "assign_round_robin" && (
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-muted-foreground">
                    Filtrar por Cargo (opcional — deixe vazio para toda equipe ativa)
                  </label>
                  <input
                    value={form.actionConfig.roleFilter || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        actionConfig: {
                          ...form.actionConfig,
                          roleFilter: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                    placeholder="Ex: SDR, BDR, Closer"
                  />
                </div>
              )}

              {form.actionType === "add_tag" && (
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-muted-foreground">
                    Nome da Tag
                  </label>
                  <input
                    required
                    value={form.actionConfig.tag || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        actionConfig: {
                          ...form.actionConfig,
                          tag: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                    placeholder="Ex: Lead-Quente, VIP"
                  />
                </div>
              )}

              {form.actionType === "add_note" && (
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-muted-foreground">
                    Texto da Anotação
                  </label>
                  <textarea
                    required
                    value={form.actionConfig.text}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        actionConfig: {
                          ...form.actionConfig,
                          text: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm min-h-[80px]"
                    placeholder="Registro automático no histórico..."
                  />
                </div>
              )}

              {form.actionType === "notify" && (
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-muted-foreground">
                    Mensagem do Alerta (exibida no painel)
                  </label>
                  <input
                    required
                    value={form.actionConfig.message}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        actionConfig: {
                          ...form.actionConfig,
                          message: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                    placeholder="O que aparecerá no alerta?"
                  />
                </div>
              )}

              {form.actionType === "update_score" && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Pontos a Somar (negativo subtrai)
                    </label>
                    <input
                      type="number"
                      required
                      value={form.actionConfig.points}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            points: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-muted-foreground">
                      Aplicar Tag junto (opcional)
                    </label>
                    <input
                      value={form.actionConfig.tag || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          actionConfig: {
                            ...form.actionConfig,
                            tag: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm"
                      placeholder="Ex: MIN-Qualificado"
                    />
                  </div>
                </div>
              )}

              {form.actionType === "webhook" && (
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-muted-foreground">
                    URL do Webhook (n8n, Make, Zapier, API WhatsApp)
                  </label>
                  <input
                    required
                    type="url"
                    value={form.actionConfig.webhookUrl || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        actionConfig: {
                          ...form.actionConfig,
                          webhookUrl: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-mono"
                    placeholder="https://seu-fluxo.com/webhook/..."
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        <div className="p-6 border-t border-border bg-muted/10 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl border border-border text-xs font-bold uppercase tracking-widest hover:bg-muted"
          >
            CANCELAR
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-8 py-2.5 rounded-xl bg-gradient-primary text-primary-foreground font-black text-xs uppercase tracking-widest shadow-elegant flex items-center justify-center gap-2 hover:scale-[1.02]"
          >
            <Save className="h-4 w-4" /> SALVAR AUTOMAÇÃO
          </button>
        </div>
      </div>
    </div>
  );
}