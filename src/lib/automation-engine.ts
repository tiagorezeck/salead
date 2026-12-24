"use client";

import { toast } from "sonner";
import { AutomationLogger } from "./automation-logger";
import {
  type AutomationExtended,
  type AutomationEvent,
  type AutomationFilterConditions,
} from "./automation-types";

export interface AutomationDataActions {
  addLead?: any;
  updateLead?: any;
  addTask?: any;
  users?: any[];
  leads?: any[];
  trackRun?: (id: number) => void;
}

function matchesFilterConditions(
  payload: any,
  filter?: AutomationFilterConditions
): boolean {
  if (!filter || typeof filter !== "object") return true;

  if (filter.stage && filter.stage.trim()) {
    const target = filter.stage.trim().toLowerCase();
    const current = String(payload?.stage || "").trim().toLowerCase();
    if (current !== target) return false;
  }

  if (filter.pipelineId && filter.pipelineId.trim()) {
    const target = filter.pipelineId.trim().toLowerCase();
    const current = String(payload?.pipelineId || "").trim().toLowerCase();
    if (current !== target) return false;
  }

  if (filter.temperature && filter.temperature.trim()) {
    const target = filter.temperature.trim().toLowerCase();
    const current = String(
      payload?.temperature || payload?.classification || ""
    )
      .trim()
      .toLowerCase();
    if (current !== target) return false;
  }

  if (
    filter.minScore !== undefined &&
    filter.minScore !== null &&
    !Number.isNaN(Number(filter.minScore))
  ) {
    if (Number(payload?.score || 0) < Number(filter.minScore)) return false;
  }

  return true;
}

function pickNextRoundRobinOwner(
  users: any[] = [],
  leads: any[] = [],
  roleFilter?: string
): string | null {
  const activePool = (users || []).filter((u: any) => {
    if (!u || !u.name) return false;
    const status = String(u.status || "Ativo").toLowerCase();
    if (status === "bloqueado" || status === "inativo" || status === "pendente") {
      return false;
    }
    if (roleFilter && roleFilter.trim()) {
      return String(u.role || "")
        .toLowerCase()
        .includes(roleFilter.trim().toLowerCase());
    }
    return true;
  });

  if (activePool.length === 0) return null;

  const counts = new Map<string, number>();
  for (const u of activePool) counts.set(u.name, 0);
  for (const l of leads || []) {
    if (l?.owner && counts.has(l.owner)) {
      counts.set(l.owner, (counts.get(l.owner) || 0) + 1);
    }
  }

  const sorted = [...activePool].sort(
    (a, b) => (counts.get(a.name) || 0) - (counts.get(b.name) || 0)
  );
  return sorted[0]?.name || null;
}

export class AutomationEngine {
  private static instance: AutomationEngine;

  private constructor() {}

  public static getInstance(): AutomationEngine {
    if (!AutomationEngine.instance) {
      AutomationEngine.instance = new AutomationEngine();
    }
    return AutomationEngine.instance;
  }

  public async processEvent(
    event: AutomationEvent,
    payload: any,
    automations: AutomationExtended[],
    dataActions: AutomationDataActions
  ) {
    const startTime = Date.now();
    const label = payload?.name || payload?.company || payload?.title || "Item";

    const relevant = automations.filter(
      (a) => a && a.active && a.triggerEvent === event
    );
    if (relevant.length === 0) return;

    for (const automation of relevant) {
      try {
        if (automation.conditions && !automation.conditions(payload)) continue;
        if (!matchesFilterConditions(payload, automation.filterConditions)) {
          continue;
        }

        let actionDesc = "";

        switch (automation.actionType) {
          case "create_task": {
            if (dataActions.addTask && automation.actionConfig?.title) {
              const dueOffsetDays = Math.max(
                0,
                Number(automation.actionConfig?.dueDays ?? 1)
              );
              const dueDate = new Date(
                Date.now() + dueOffsetDays * 86400000
              )
                .toISOString()
                .split("T")[0];
              dataActions.addTask({
                title: automation.actionConfig.title,
                lead:
                  payload?.company ||
                  payload?.name ||
                  payload?.lead ||
                  "Lead do Workflow",
                owners: [payload?.owner || "Admin"],
                due: dueDate,
                priority:
                  automation.priority === "urgente" ? "urgente" : "media",
                done: false,
                subtasks: [],
              });
              actionDesc = `Tarefa Criada: ${automation.actionConfig.title}`;
            }
            break;
          }

          case "move_lead": {
            if (
              dataActions.updateLead &&
              payload?.id &&
              (automation.actionConfig?.pipelineId ||
                automation.actionConfig?.stage)
            ) {
              const targetPipeline =
                automation.actionConfig.pipelineId || payload.pipelineId;
              const targetStage =
                automation.actionConfig.stage || "Leads";
              if (
                String(payload.pipelineId || "") === String(targetPipeline) &&
                String(payload.stage || "").toLowerCase() ===
                  String(targetStage).toLowerCase()
              ) {
                break;
              }
              await dataActions.updateLead(payload.id, {
                pipelineId: targetPipeline,
                stage: targetStage,
                prevScore: payload.score,
                dataMovimentacao: new Date().toISOString(),
              });
              actionDesc = `Movido para ${targetPipeline} → ${targetStage}`;
              toast.info(
                `Automação "${automation.name}": ${label} movido para ${targetStage}.`
              );
            }
            break;
          }

          case "add_note": {
            if (
              dataActions.updateLead &&
              payload?.id &&
              automation.actionConfig?.text
            ) {
              const note = {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: "note" as const,
                description: `[ROBÔ] ${automation.name}: ${automation.actionConfig.text}`,
                timestamp: new Date().toLocaleString("pt-BR"),
                user: "SALEAD Automation",
              };
              await dataActions.updateLead(payload.id, {
                activities: [note, ...(payload.activities || [])],
              });
              actionDesc = "Anotação adicionada ao histórico";
            }
            break;
          }

          case "add_tag": {
            if (
              dataActions.updateLead &&
              payload?.id &&
              automation.actionConfig?.tag
            ) {
              const newTag = String(automation.actionConfig.tag).trim();
              const currentTags = Array.isArray(payload.tags)
                ? payload.tags
                : [];
              if (
                newTag &&
                !currentTags.some(
                  (t: string) =>
                    String(t).toLowerCase() === newTag.toLowerCase()
                )
              ) {
                await dataActions.updateLead(payload.id, {
                  tags: [...currentTags, newTag],
                });
                actionDesc = `Tag adicionada: ${newTag}`;
              }
            }
            break;
          }

          case "assign_round_robin": {
            if (dataActions.updateLead && payload?.id) {
              const nextOwner = pickNextRoundRobinOwner(
                dataActions.users,
                dataActions.leads,
                automation.actionConfig?.roleFilter
              );
              if (nextOwner && payload.owner !== nextOwner) {
                const note = {
                  id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  type: "note" as const,
                  description: `[ROBÔ] Round-Robin atribuiu o lead para ${nextOwner}.`,
                  timestamp: new Date().toLocaleString("pt-BR"),
                  user: "SALEAD Automation",
                };
                await dataActions.updateLead(payload.id, {
                  owner: nextOwner,
                  activities: [note, ...(payload.activities || [])],
                });
                actionDesc = `Atribuído via Round-Robin para ${nextOwner}`;
              }
            }
            break;
          }

          case "notify": {
            if (automation.actionConfig?.message) {
              toast(automation.name, {
                description: `${automation.actionConfig.message} (${label})`,
                icon: automation.priority === "urgente" ? "🚨" : "🤖",
              });
              actionDesc = "Alerta exibido no painel";
            }
            break;
          }

          case "update_score": {
            if (
              dataActions.updateLead &&
              payload?.id &&
              automation.actionConfig?.points !== undefined
            ) {
              const delta = Number(automation.actionConfig.points || 0);
              const newScore = Math.min(
                100,
                Math.max(0, Number(payload.score || 0) + delta)
              );
              const updates: Record<string, any> = { score: newScore };
              if (automation.actionConfig?.tag) {
                const newTag = String(automation.actionConfig.tag).trim();
                const currentTags = Array.isArray(payload.tags)
                  ? payload.tags
                  : [];
                if (
                  newTag &&
                  !currentTags.some(
                    (t: string) =>
                      String(t).toLowerCase() === newTag.toLowerCase()
                  )
                ) {
                  updates.tags = [...currentTags, newTag];
                }
              }
              await dataActions.updateLead(payload.id, updates);
              actionDesc = `Score ajustado em ${delta >= 0 ? "+" : ""}${delta} pts`;
            }
            break;
          }

          case "webhook": {
            const url = String(automation.actionConfig?.webhookUrl || "").trim();
            if (url && /^https?:\/\//i.test(url)) {
              const res = await fetch("/api/automations/dispatch-webhook", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-Requested-With": "SALEAD-App",
                },
                body: JSON.stringify({
                  url,
                  event,
                  automationName: automation.name,
                  payload,
                }),
              });
              if (!res.ok) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(
                  errBody?.error || `Falha no webhook (HTTP ${res.status})`
                );
              }
              actionDesc = `Webhook disparado (${res.status})`;
            }
            break;
          }
        }

        if (actionDesc) {
          if (dataActions.trackRun) dataActions.trackRun(automation.id);
          AutomationLogger.addLog({
            automationId: automation.id,
            targetId: payload?.id || "N/A",
            targetName: label,
            action: actionDesc,
            result: "sucesso",
            durationMs: Date.now() - startTime,
          });
        }
      } catch (error: any) {
        AutomationLogger.addLog({
          automationId: automation.id,
          targetId: payload?.id || "N/A",
          targetName: label,
          action: automation.actionType,
          result: "falha",
          durationMs: Date.now() - startTime,
          error: error?.message || "Erro desconhecido",
        });
      }
    }
  }
}