import React, { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, RefreshCw } from "lucide-react";
import { CrmKanbanView } from "./crm/CrmKanbanView";
import { storage } from "../services/storageService";
import {
  mountAgendaAtivaSaleadBridge,
  refreshAgendaAtivaFromSalead,
} from "../services/saleadBridge";

/**
 * Renders Agenda Ativa's exact CRM Kanban directly inside SALEAD's /app/crm
 * when the "Agenda Ativa" funnel is selected, without affecting any other funnel.
 */
export const AgendaAtivaCrmFunnel: React.FC = () => {
  const [, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const unmount = mountAgendaAtivaSaleadBridge({ readOnly: false });
    const unsub = storage.subscribe(() => setTick((t) => t + 1));
    return () => {
      unsub();
      unmount();
    };
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    refreshAgendaAtivaFromSalead();
    setTick((t) => t + 1);
    setTimeout(() => setRefreshing(false), 300);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden bg-neutral-100/70 dark:bg-neutral-950">
      <div className="shrink-0 px-4 py-2 border-b border-border bg-card/80 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-foreground whitespace-nowrap">
            Funil Agenda Ativa
          </span>
          <span aria-hidden="true" className="text-muted-foreground">·</span>
          <span className="text-muted-foreground truncate">
            Visualização completa do Kanban do Agenda Ativa sincronizada com a mesma base de leads
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            className="h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-foreground inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} />
            <span>Atualizar</span>
          </button>
          <Link
            to="/agenda-ativa"
            search={{ tab: "crm" }}
            className="h-7 px-2.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            <span>Abrir Agenda Ativa</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4">
        <CrmKanbanView />
      </div>
    </div>
  );
};
