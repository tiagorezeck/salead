"use client";

import { type Lead, type SLA } from "@/data/mock";
import { type Task, type User } from "@/hooks/use-data";

export type AutomationCategory = 'Vendas' | 'Marketing' | 'SLA' | 'Operacional';
export type AutomationEvent =
  | 'lead.created'
  | 'lead.stage_changed'
  | 'lead.owner_changed'
  | 'lead.score_gained'
  | 'lead.sla_breach'
  | 'task.created'
  | 'task.completed'
  | 'survey.responded';

export type AutomationActionType =
  | 'create_task'
  | 'move_lead'
  | 'update_score'
  | 'add_tag'
  | 'assign_round_robin'
  | 'webhook'
  | 'notify'
  | 'add_note';

export type AutomationPriority = 'baixa' | 'media' | 'alta' | 'urgente';

export interface AutomationFilterConditions {
  stage?: string;
  pipelineId?: string;
  temperature?: string;
  minScore?: number;
}

export interface AutomationLog {
  id: string;
  automationId: number;
  timestamp: string;
  targetId: string; // Lead ID ou Task ID
  targetName: string;
  action: string;
  result: 'sucesso' | 'falha';
  durationMs: number;
  error?: string;
}

export interface AutomationStats {
  activeCount: number;
  executedToday: number;
  avgDurationMs: number;
  failureRate: number;
  lastExecution?: string;
}

export interface AutomationExtended {
  id: number;
  name: string;
  category: AutomationCategory;
  triggerEvent: AutomationEvent;
  priority: AutomationPriority;
  active: boolean;
  conditions?: (data: any) => boolean;
  filterConditions?: AutomationFilterConditions;
  actionType: AutomationActionType;
  actionConfig: any;
}