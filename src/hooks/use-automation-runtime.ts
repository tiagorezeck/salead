"use client";

import { useEffect, useRef, useMemo } from "react";
import { useData } from "./use-data";
import { AutomationEngine } from "@/lib/automation-engine";
import { calculateSLA } from "@/lib/sla";
import { type AutomationExtended } from "@/lib/automation-types";

export function useAutomationRuntime() {
  const {
    leads,
    tasks,
    users,
    addLead,
    updateLead,
    addTask,
    automations,
    updateAutomation,
    handoffRules,
    initialized,
  } = useData();
  const engine = AutomationEngine.getInstance();

  const isReady = useRef(false);
  const prevLeadsStages = useRef<Record<string, string>>({});
  const prevSlaStatus = useRef<Record<string, string>>({});
  const prevTaskDone = useRef<Record<string, boolean>>({});
  const firedHandoffs = useRef<Set<string>>(new Set());

  const activeAutomations = useMemo(() => {
    // Regras de Handoff configuradas pelo usuário em /app/workflows
    const dynamicHandoffs: AutomationExtended[] = (handoffRules || [])
      .filter((rule) => rule && rule.active !== false && rule.sourceStage && rule.targetPipelineId)
      .map((rule, idx) => ({
        id: 10000 + idx,
        name: rule.name || `Handoff: ${rule.sourceStage} → ${rule.targetStage || "Entrada"}`,
        category: "SLA",
        triggerEvent: "lead.stage_changed",
        priority: "alta",
        active: true,
        conditions: (l: any) => {
          const sameStage =
            String(l.stage || "").trim().toLowerCase() ===
            String(rule.sourceStage || "").trim().toLowerCase();
          if (!sameStage) return false;
          if (
            rule.sourcePipelineId &&
            String(l.pipelineId || "").trim() !== String(rule.sourcePipelineId || "").trim()
          ) {
            return false;
          }
          const alreadyTarget =
            String(l.pipelineId || "").trim() === String(rule.targetPipelineId || "").trim() &&
            String(l.stage || "").trim().toLowerCase() ===
              String(rule.targetStage || "Leads").trim().toLowerCase();
          if (alreadyTarget) return false;
          const fireKey = `${l.id}:${rule.id}:${l.stage}`;
          if (firedHandoffs.current.has(fireKey)) return false;
          firedHandoffs.current.add(fireKey);
          return true;
        },
        actionType: "move_lead",
        actionConfig: {
          pipelineId: rule.targetPipelineId,
          stage: rule.targetStage || "Leads",
        },
      }));

    // Regra padrão de Handoff (somente se não houver regra customizada para "Ganho")
    const hasCustomGanho = (handoffRules || []).some(
      (r) => r && r.active !== false && String(r.sourceStage || "").toLowerCase() === "ganho"
    );
    const systemHandoffs: AutomationExtended[] = [];
    if (!hasCustomGanho) {
      systemHandoffs.push({
        id: 9991,
        name: "Handoff: Venda -> Operação",
        category: "SLA",
        triggerEvent: "lead.stage_changed",
        priority: "alta",
        active: true,
        conditions: (l: any) => {
          if (l.stage !== "Ganho" || l.pipelineId === "execution") return false;
          const key = `${l.id}:9991:${l.stage}`;
          if (firedHandoffs.current.has(key)) return false;
          firedHandoffs.current.add(key);
          return true;
        },
        actionType: "move_lead",
        actionConfig: { pipelineId: "execution", stage: "Onboarding" },
      });
    }

    const dynamic = (automations || [])
      .filter((a: any) => a && a.active !== false)
      .map(
        (a: any) =>
          ({
            ...a,
            triggerEvent: a.triggerEvent as any,
            priority: (a.priority || "media") as any,
            actionType: a.actionType as any,
            actionConfig: a.actionConfig,
            filterConditions: a.filterConditions,
          }) as AutomationExtended
      );

    return [...dynamicHandoffs, ...systemHandoffs, ...dynamic];
  }, [automations, handoffRules]);

  const buildDataActions = () => ({
    addLead,
    updateLead,
    addTask,
    users,
    leads,
    trackRun: (id: number) => {
      if (id >= 9990) return;
      const aut = automations.find((a) => a.id === id);
      if (aut) updateAutomation(id, { runs: (aut.runs || 0) + 1 });
    },
  });

  // Inicialização de snapshots + eventos de leads (lead.created e lead.stage_changed)
  useEffect(() => {
    if (!initialized) return;

    if (!isReady.current) {
      leads.forEach((l) => {
        prevLeadsStages.current[l.id] = l.stage;
        prevSlaStatus.current[l.id] = calculateSLA(
          l.lastInteraction,
          (l as any).dataMovimentacao || l.createdAt
        );
      });
      (tasks || []).forEach((t) => {
        prevTaskDone.current[t.id] = Boolean(t.done);
      });
      isReady.current = true;
      return;
    }

    const dataActions = buildDataActions();

    leads.forEach((l) => {
      const oldStage = prevLeadsStages.current[l.id];
      if (!oldStage) {
        engine.processEvent("lead.created", l, activeAutomations, dataActions);
      } else if (oldStage !== l.stage) {
        for (const key of Array.from(firedHandoffs.current)) {
          if (key.startsWith(`${l.id}:`) && !key.endsWith(`:${l.stage}`)) {
            firedHandoffs.current.delete(key);
          }
        }
        engine.processEvent("lead.stage_changed", l, activeAutomations, dataActions);
      }
      prevLeadsStages.current[l.id] = l.stage;
    });
  }, [leads, initialized, activeAutomations]);

  // Gatilho real de task.completed
  useEffect(() => {
    if (!initialized || !isReady.current) return;
    const dataActions = buildDataActions();

    (tasks || []).forEach((t) => {
      const wasDone = prevTaskDone.current[t.id];
      const isDone = Boolean(t.done);
      if (wasDone === false && isDone === true) {
        const linkedLead = leads.find(
          (l) =>
            l.company === t.lead ||
            l.name === t.lead ||
            String(l.id) === String((t as any).leadId || "")
        );
        engine.processEvent(
          "task.completed",
          linkedLead
            ? { ...linkedLead, taskTitle: t.title }
            : { id: t.id, name: t.lead || t.title, company: t.lead, taskTitle: t.title },
          activeAutomations,
          dataActions
        );
      }
      prevTaskDone.current[t.id] = isDone;
    });
  }, [tasks, initialized, activeAutomations]);

  // Monitoramento real de SLA a cada 30s (com fallback de data real ISO/BR)
  useEffect(() => {
    if (!initialized) return;
    const heartbeat = setInterval(() => {
      if (!isReady.current) return;
      const dataActions = buildDataActions();
      leads.forEach((l) => {
        const currentSla = calculateSLA(
          l.lastInteraction,
          (l as any).dataMovimentacao || l.createdAt
        );
        const oldSla = prevSlaStatus.current[l.id];
        if (
          currentSla !== oldSla &&
          (currentSla === "critico" || currentSla === "vencido")
        ) {
          engine.processEvent("lead.sla_breach", l, activeAutomations, dataActions);
        }
        prevSlaStatus.current[l.id] = currentSla;
      });
    }, 30000);
    return () => clearInterval(heartbeat);
  }, [leads, initialized, activeAutomations]);
}