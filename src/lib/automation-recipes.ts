"use client";

import {
  type AutomationEvent,
  type AutomationPriority,
  type AutomationCategory,
  type AutomationActionType,
  type AutomationFilterConditions,
} from "./automation-types";

export interface AutomationRecipe {
  id: string;
  name: string;
  category: AutomationCategory;
  badge: string;
  description: string;
  triggerEvent: AutomationEvent;
  priority: AutomationPriority;
  filterConditions?: AutomationFilterConditions;
  actionType: AutomationActionType;
  actionConfig: Record<string, any>;
  triggerLabel: string;
  actionLabel: string;
  iconName: string;
  recommended?: boolean;
}

export const AUTOMATION_RECIPES: AutomationRecipe[] = [
  {
    id: "recipe-hot-lead-route",
    name: "Tarefa Urgente para Lead Quente",
    category: "Vendas",
    badge: "Alta Conversão",
    recommended: true,
    description:
      "Quando uma pesquisa indicar um lead com temperatura 'Quente', cria automaticamente uma tarefa urgente de contato imediato.",
    triggerEvent: "survey.responded",
    priority: "urgente",
    filterConditions: {
      temperature: "Quente",
    },
    actionType: "create_task",
    actionConfig: {
      title: "Ligar imediato: Lead Quente qualificado pelo diagnóstico",
      dueDays: 0,
    },
    triggerLabel: "Pesquisa Respondida (Temperatura = Quente)",
    actionLabel: "Criar tarefa urgente para hoje",
    iconName: "Flame",
  },
  {
    id: "recipe-min-qualification",
    name: "Qualificação MIN Automática (+25 Pts + Tag)",
    category: "Marketing",
    badge: "Score Inteligente",
    recommended: true,
    description:
      "Quando o lead concluir uma pesquisa/diagnóstico, soma +25 pontos ao score e adiciona a tag 'MIN-Qualificado'.",
    triggerEvent: "survey.responded",
    priority: "alta",
    actionType: "update_score",
    actionConfig: {
      points: 25,
      tag: "MIN-Qualificado",
    },
    triggerLabel: "Pesquisa / Diagnóstico Respondido",
    actionLabel: "Somar +25 pts no Score e aplicar tag",
    iconName: "Zap",
  },
  {
    id: "recipe-sla-rescue",
    name: "Alerta de SLA Estourado (Sem Contato)",
    category: "SLA",
    badge: "Proteção de Leads",
    recommended: true,
    description:
      "Se um lead atingir 48h (Crítico) ou 72h (Vencido) sem interação real, dispara alerta prioritário na tela do gestor.",
    triggerEvent: "lead.sla_breach",
    priority: "urgente",
    actionType: "notify",
    actionConfig: {
      message: "Lead atingiu tempo crítico de espera sem contato!",
    },
    triggerLabel: "SLA Crítico (48h+) ou Vencido (72h+)",
    actionLabel: "Exibir alerta prioritário no painel",
    iconName: "AlertTriangle",
  },
  {
    id: "recipe-followup-inactive",
    name: "Follow-up de Retorno ao Mudar de Etapa",
    category: "Operacional",
    badge: "Follow-up",
    description:
      "Sempre que um lead avançar ou mudar de etapa no funil, cria uma tarefa automática de retorno para o próximo dia.",
    triggerEvent: "lead.stage_changed",
    priority: "media",
    actionType: "create_task",
    actionConfig: {
      title: "Follow-up WhatsApp: acompanhar lead na nova etapa",
      dueDays: 1,
    },
    triggerLabel: "Mudança de Etapa no Funil",
    actionLabel: "Criar tarefa de follow-up (D+1)",
    iconName: "Clock",
  },
  {
    id: "recipe-round-robin",
    name: "Distribuição Round-Robin Real de Leads",
    category: "Vendas",
    badge: "Equipe",
    recommended: true,
    description:
      "Ao chegar um novo lead, atribui automaticamente para o vendedor ativo com menos leads na carteira e registra no histórico.",
    triggerEvent: "lead.created",
    priority: "media",
    actionType: "assign_round_robin",
    actionConfig: {
      roleFilter: "",
    },
    triggerLabel: "Novo Lead Criado no CRM",
    actionLabel: "Atribuir automaticamente ao vendedor disponível",
    iconName: "Users",
  },
  {
    id: "recipe-post-sale-csat",
    name: "Lembrete de Pesquisa Pós-Venda (CSAT/NPS)",
    category: "Marketing",
    badge: "Fidelização",
    description:
      "Quando uma tarefa for concluída, registra no histórico o lembrete para envio da pesquisa de satisfação ao cliente.",
    triggerEvent: "task.completed",
    priority: "baixa",
    actionType: "add_note",
    actionConfig: {
      text: "Tarefa concluída: avaliar envio da pesquisa de satisfação (CSAT/NPS).",
    },
    triggerLabel: "Tarefa Concluída",
    actionLabel: "Registrar anotação de pós-venda no lead",
    iconName: "Star",
  },
];
