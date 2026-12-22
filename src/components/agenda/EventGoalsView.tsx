import React, { useEffect, useMemo, useState } from "react";
import {
  Target,
  Plus,
  Calendar,
  BarChart3,
  Eye,
  Users,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Trash2,
  X,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import type {
  AgendaBooking,
  AgendaEvent,
  AgendaGoal,
  AgendaGoalType,
} from "@/types/agenda";
import {
  buildPublicAgendaPath,
  computeEventGoalMetrics,
  formatCurrencyBRL,
  generateRandomCode,
} from "@/lib/agenda-engine";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface EventGoalsViewProps {
  goals: AgendaGoal[];
  events: AgendaEvent[];
  bookings: AgendaBooking[];
  leads: any[];
  users: Array<{ id: string; name: string; role?: string; status?: string }>;
  currentUser?: { id: string; name: string; role?: string } | null;
  isAdmin: boolean;
  initialEventId?: string;
  onSaveGoal: (goal: AgendaGoal) => Promise<any>;
  onUpdateManualValue: (idMeta: string, valorManual: number) => Promise<any>;
  onDeleteGoal: (idMeta: string) => Promise<any>;
}

export const EventGoalsView: React.FC<EventGoalsViewProps> = ({
  goals,
  events,
  bookings,
  leads,
  users,
  currentUser,
  isAdmin,
  initialEventId,
  onSaveGoal,
  onUpdateManualValue,
  onDeleteGoal,
}) => {
  const [activeTab, setActiveTab] = useState<"TODAS" | "EVENTOS" | "GERAIS">(
    initialEventId ? "EVENTOS" : "TODAS"
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<AgendaGoal | null>(null);
  const [formErro, setFormErro] = useState<string | null>(null);

  const [tipo, setTipo] = useState<AgendaGoalType>("EVENTO");
  const [idEvento, setIdEvento] = useState<string>(initialEventId || "");
  const [titulo, setTitulo] = useState("");
  const [responsavelId, setResponsavelId] = useState("GERAL");
  const [periodo, setPeriodo] = useState(() => new Date().toISOString().slice(0, 7));
  const [metaAlvo, setMetaAlvo] = useState(50);
  const [valorManual, setValorManual] = useState(0);
  const [metaVisitas, setMetaVisitas] = useState(300);
  const [metaLeads, setMetaLeads] = useState(50);
  const [metaConversao, setMetaConversao] = useState(25);

  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [editingValor, setEditingValor] = useState<number>(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedEventId, setCopiedEventId] = useState<string | null>(null);

  useEffect(() => {
    if (initialEventId) {
      setActiveTab("EVENTOS");
      setIdEvento(initialEventId);
    }
  }, [initialEventId]);

  const metasVisiveis = useMemo(() => {
    if (isAdmin || !currentUser) return goals;
    return goals.filter(
      (m) =>
        m.responsavel_id === "GERAL" ||
        m.responsavel_id === currentUser.id ||
        m.responsavel_id === currentUser.name
    );
  }, [goals, isAdmin, currentUser]);

  const metasEventos = useMemo(
    () => metasVisiveis.filter((m) => m.tipo === "EVENTO"),
    [metasVisiveis]
  );
  const metasGerais = useMemo(
    () => metasVisiveis.filter((m) => m.tipo !== "EVENTO"),
    [metasVisiveis]
  );

  const metasFiltradas = useMemo(() => {
    if (activeTab === "EVENTOS") return metasEventos;
    if (activeTab === "GERAIS") return metasGerais;
    return metasVisiveis;
  }, [activeTab, metasEventos, metasGerais, metasVisiveis]);

  const handleSelectEventInModal = (evId: string) => {
    setIdEvento(evId);
    const ev = events.find((e) => e.id_evento === evId);
    if (ev && !editingGoal) {
      setTitulo(`Meta · ${ev.nome}`);
    }
  };

  const openCreateModal = (defaultTipo: AgendaGoalType) => {
    setEditingGoal(null);
    setFormErro(null);
    setTipo(defaultTipo);
    const defaultEvId = initialEventId || events[0]?.id_evento || "";
    setIdEvento(defaultTipo === "EVENTO" ? defaultEvId : "");
    if (defaultTipo === "EVENTO") {
      const ev = events.find((e) => e.id_evento === defaultEvId);
      setTitulo(ev ? `Meta · ${ev.nome}` : "");
    } else {
      setTitulo("");
    }
    setResponsavelId(isAdmin ? "GERAL" : currentUser?.name || "GERAL");
    setPeriodo(new Date().toISOString().slice(0, 7));
    setMetaAlvo(defaultTipo === "DINHEIRO" ? 25000 : 30);
    setValorManual(0);
    setMetaVisitas(300);
    setMetaLeads(50);
    setMetaConversao(25);
    setModalOpen(true);
  };

  const openEditModal = (meta: AgendaGoal) => {
    setEditingGoal(meta);
    setFormErro(null);
    setTipo(meta.tipo);
    setIdEvento(meta.id_evento || "");
    setTitulo(meta.titulo);
    setResponsavelId(meta.responsavel_id || "GERAL");
    setPeriodo(meta.periodo || new Date().toISOString().slice(0, 7));
    setMetaAlvo(Number(meta.meta_alvo || 0));
    setValorManual(Number(meta.valor_manual || 0));
    setMetaVisitas(Number(meta.meta_visitas ?? 300));
    setMetaLeads(Number(meta.meta_leads ?? meta.meta_alvo ?? 50));
    setMetaConversao(Number(meta.meta_conversao ?? 25));
    setModalOpen(true);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErro(null);

    const resolvedOwner = isAdmin
      ? responsavelId
      : currentUser?.name || currentUser?.id || "GERAL";

    if (tipo === "EVENTO") {
      if (!idEvento) {
        setFormErro("Selecione um evento para vincular a meta.");
        return;
      }
      const ev = events.find((item) => item.id_evento === idEvento);
      const resolvedTitulo = titulo.trim() || (ev ? `Meta · ${ev.nome}` : "Meta de Evento");
      const vTarget = Math.max(0, Number(metaVisitas) || 0);
      const lTarget = Math.max(0, Number(metaLeads) || 0);
      const cTarget = Math.min(100, Math.max(0, Number(metaConversao) || 0));

      await onSaveGoal({
        id_meta: editingGoal?.id_meta || `MET-${generateRandomCode(6)}`,
        responsavel_id: resolvedOwner,
        titulo: resolvedTitulo,
        tipo: "EVENTO",
        meta_alvo: lTarget,
        periodo,
        criado_em: editingGoal?.criado_em || new Date().toISOString(),
        id_evento: idEvento,
        meta_visitas: vTarget,
        meta_leads: lTarget,
        meta_conversao: cTarget,
      });
      setModalOpen(false);
      setEditingGoal(null);
      return;
    }

    if (!titulo.trim()) {
      setFormErro("Informe o título da meta.");
      return;
    }

    await onSaveGoal({
      id_meta: editingGoal?.id_meta || `MET-${generateRandomCode(6)}`,
      responsavel_id: resolvedOwner,
      titulo: titulo.trim(),
      tipo,
      meta_alvo: Number(metaAlvo) || 0,
      valor_manual: tipo === "CUSTOM" ? Number(valorManual) || 0 : undefined,
      periodo,
      criado_em: editingGoal?.criado_em || new Date().toISOString(),
    });
    setModalOpen(false);
    setEditingGoal(null);
  };

  const calcularValorAtual = (meta: AgendaGoal): number => {
    if (meta.tipo === "CUSTOM") return Number(meta.valor_manual || 0);

    const matchOwner = (ownerVal?: string) => {
      if (meta.responsavel_id === "GERAL") return true;
      const targetUser = users.find(
        (u) => u.id === meta.responsavel_id || u.name === meta.responsavel_id
      );
      const normOwner = String(ownerVal || "").trim().toLowerCase();
      if (!normOwner) return false;
      return (
        normOwner === String(meta.responsavel_id).toLowerCase() ||
        (targetUser && normOwner === targetUser.name.toLowerCase())
      );
    };

    const matchesPeriod = (dateStr?: string) => {
      if (!meta.periodo || !dateStr) return true;
      return String(dateStr).slice(0, 7) === meta.periodo;
    };

    if (meta.tipo === "DINHEIRO") {
      return leads
        .filter(
          (l) =>
            l &&
            !l.excluido &&
            (l.stage === "Ganho" || l.stage === "Recebimento" || l.isCustomer === true) &&
            matchOwner(l.owner) &&
            matchesPeriod(l.updatedAt || l.createdAt)
        )
        .reduce((acc, l) => acc + (Number(l.value) || 0), 0);
    }

    // NUMERO: agendamentos não cancelados no período
    return bookings.filter(
      (b) =>
        b.status !== "CANCELADO" &&
        matchOwner(b.responsavel_nome) &&
        matchesPeriod(b.data_agendamento)
    ).length;
  };

  const handleCopyEventLink = async (evId: string, slug: string) => {
    if (typeof window === "undefined" || !navigator?.clipboard) return;
    const fullUrl = `${window.location.origin}${buildPublicAgendaPath(slug)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedEventId(evId);
      toast.success("Link do evento copiado!");
      setTimeout(() => setCopiedEventId((curr) => (curr === evId ? null : curr)), 2000);
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="p-5 sm:p-6 bg-card border border-border rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <h2 className="text-lg font-bold text-foreground tracking-tight">
              Metas de Eventos &amp; Desempenho
            </h2>
          </div>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Acompanhe metas por evento (visitas ao link público, taxa de conversão em leads, atendimentos realizados e vendas ganhas no Kanban), além de metas financeiras e operacionais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCreateModal("EVENTO")}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Nova Meta de Evento</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateModal("DINHEIRO")}
            className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground border border-border rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Meta Geral</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-card border border-border rounded-xl w-fit">
        {[
          { id: "TODAS" as const, label: "Todas", count: metasVisiveis.length, icon: Target },
          { id: "EVENTOS" as const, label: "Metas de Eventos", count: metasEventos.length, icon: Calendar },
          { id: "GERAIS" as const, label: "Metas Gerais & Equipe", count: metasGerais.length, icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5",
                active
                  ? "bg-orange-600 text-white shadow-2xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid de Metas */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {metasFiltradas.length === 0 ? (
          <div className="col-span-full p-12 text-center space-y-3 bg-card border border-dashed border-border rounded-2xl">
            <div className="w-11 h-11 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
              {activeTab === "EVENTOS" ? <Calendar className="w-5 h-5" /> : <Target className="w-5 h-5" />}
            </div>
            <p className="text-sm font-semibold text-foreground">
              {activeTab === "EVENTOS"
                ? "Nenhuma Meta de Evento cadastrada ainda."
                : activeTab === "GERAIS"
                ? "Nenhuma Meta Geral cadastrada."
                : "Nenhuma meta cadastrada ainda."}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Vincule um evento da sua agenda para acompanhar visitas, inscritos, taxa de comparecimento e fechamentos no funil em tempo real.
            </p>
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={() => openCreateModal(activeTab === "GERAIS" ? "DINHEIRO" : "EVENTO")}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{activeTab === "GERAIS" ? "Criar Meta Geral" : "Criar Meta de Evento"}</span>
              </button>
            </div>
          </div>
        ) : (
          metasFiltradas.map((meta) => {
            const ownerUser = users.find(
              (u) => u.id === meta.responsavel_id || u.name === meta.responsavel_id
            );
            const ownerLabel =
              meta.responsavel_id === "GERAL"
                ? "Geral (Equipe)"
                : ownerUser?.name || meta.responsavel_id || "Geral";
            const isConfirmingDelete = confirmDeleteId === meta.id_meta;

            if (meta.tipo === "EVENTO") {
              const ev = events.find((e) => e.id_evento === meta.id_evento);
              const metrics = computeEventGoalMetrics(meta.id_evento, {
                agendaEvents: events,
                agendaBookings: bookings,
                leads,
              });
              const alvoVisitas = Math.max(0, Number(meta.meta_visitas) || 0);
              const alvoLeads = Math.max(0, Number(meta.meta_leads ?? meta.meta_alvo) || 0);
              const alvoConversao = Math.max(0, Number(meta.meta_conversao) || 0);

              const pctVisitas =
                alvoVisitas > 0
                  ? Math.min(100, Math.round((metrics.visitas / alvoVisitas) * 100))
                  : 0;
              const pctLeads =
                alvoLeads > 0
                  ? Math.min(100, Math.round((metrics.leadsCount / alvoLeads) * 100))
                  : 0;
              const pctConversao =
                alvoConversao > 0
                  ? Math.min(100, Math.round((metrics.conversaoPct / alvoConversao) * 100))
                  : 0;

              return (
                <div
                  key={meta.id_meta}
                  className="p-5 bg-card border border-border rounded-2xl shadow-xs space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-bold uppercase">
                          Meta de Evento
                        </span>
                        {meta.periodo && (
                          <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-mono">
                            {meta.periodo}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(meta)}
                          className="p-1 text-muted-foreground hover:text-orange-600 cursor-pointer"
                          title="Editar meta"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteGoal(meta.id_meta);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(meta.id_meta)}
                            className="p-1 text-muted-foreground hover:text-rose-600 cursor-pointer"
                            title="Excluir meta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-foreground leading-tight">
                        {meta.titulo}
                      </h3>
                      {ev ? (
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                          <span className="truncate max-w-[180px] font-medium text-foreground/80">
                            {ev.nome}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyEventLink(ev.id_evento, ev.slug)}
                            className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                          >
                            {copiedEventId === ev.id_evento ? (
                              <>
                                <Check className="w-3 h-3" /> Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Link
                              </>
                            )}
                          </button>
                          <a
                            href={buildPublicAgendaPath(ev.slug)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Abrir <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                          Evento vinculado não encontrado
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Métricas Reais do Evento */}
                  <div className="space-y-3 pt-3 border-t border-border">
                    {/* 1. Visitas */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                          <Eye className="w-3.5 h-3.5 text-sky-500" />
                          <span>Visitas na Página</span>
                        </span>
                        <span className="font-mono font-bold text-foreground tabular-nums">
                          {metrics.visitas}{" "}
                          <span className="text-muted-foreground font-normal">
                            / {alvoVisitas}
                          </span>
                          <span className="ml-1.5 text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                            ({pctVisitas}%)
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            alvoVisitas > 0 && metrics.visitas >= alvoVisitas
                              ? "bg-emerald-500"
                              : "bg-sky-500"
                          )}
                          style={{ width: `${pctVisitas}%` }}
                        />
                      </div>
                    </div>

                    {/* 2. Leads / Agendamentos */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                          <Users className="w-3.5 h-3.5 text-orange-500" />
                          <span>Leads Agendados</span>
                        </span>
                        <span className="font-mono font-bold text-foreground tabular-nums">
                          {metrics.leadsCount}{" "}
                          <span className="text-muted-foreground font-normal">
                            / {alvoLeads}
                          </span>
                          <span className="ml-1.5 text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                            ({pctLeads}%)
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            alvoLeads > 0 && metrics.leadsCount >= alvoLeads
                              ? "bg-emerald-500"
                              : "bg-orange-500"
                          )}
                          style={{ width: `${pctLeads}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                        <span>Visita → Lead: {metrics.taxaVisitaLeadPct}%</span>
                        <span>Atendidos (Realizado): {metrics.atendidosCount}</span>
                      </div>
                    </div>

                    {/* 3. Conversão no Funil */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                          <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Conversão (Agendados)</span>
                        </span>
                        <span className="font-mono font-bold text-foreground tabular-nums">
                          {metrics.conversaoPct}%{" "}
                          <span className="text-muted-foreground font-normal">
                            / {alvoConversao}%
                          </span>
                          <span className="ml-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                            ({pctConversao}%)
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            alvoConversao > 0 && metrics.conversaoPct >= alvoConversao
                              ? "bg-emerald-500"
                              : "bg-indigo-500"
                          )}
                          style={{ width: `${pctConversao}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                        <span>
                          {metrics.totalFunil > 0 ? metrics.totalFunil : metrics.agendamentosCount}{" "}
                          no funil · {metrics.ganhosFunil} ganho(s)
                        </span>
                        {metrics.atendidosCount > 0 && (
                          <span>s/ Atendidos: {metrics.conversaoAtendidosPct}%</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            // Metas Gerais: DINHEIRO | NUMERO | CUSTOM
            const atual = calcularValorAtual(meta);
            const progresso = Math.min(100, Math.round((atual / (meta.meta_alvo || 1)) * 100));
            const isEditingInline = editingMetaId === meta.id_meta;

            return (
              <div
                key={meta.id_meta}
                className="p-5 bg-card border border-border rounded-2xl shadow-xs space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-bold uppercase">
                        {meta.tipo === "DINHEIRO"
                          ? "Financeiro (Auto)"
                          : meta.tipo === "NUMERO"
                          ? "Numérico (Auto)"
                          : "Manual (Custom)"}
                      </span>
                      {meta.periodo && (
                        <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-mono">
                          {meta.periodo}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(meta)}
                        className="p-1 text-muted-foreground hover:text-orange-600 cursor-pointer"
                        title="Editar meta"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteGoal(meta.id_meta);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(meta.id_meta)}
                          className="p-1 text-muted-foreground hover:text-rose-600 cursor-pointer"
                          title="Excluir meta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-foreground leading-tight">{meta.titulo}</h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      Responsável: <strong className="text-foreground">{ownerLabel}</strong>
                    </span>
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-border">
                  <div className="flex items-baseline justify-between text-xs gap-2">
                    <span className="text-muted-foreground">Progresso ({progresso}%)</span>
                    <span className="font-bold text-foreground font-mono text-right tabular-nums">
                      {meta.tipo === "DINHEIRO"
                        ? `${formatCurrencyBRL(atual)} / ${formatCurrencyBRL(meta.meta_alvo)}`
                        : `${atual} / ${meta.meta_alvo}`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        progresso >= 100 ? "bg-emerald-500" : "bg-orange-600"
                      )}
                      style={{ width: `${progresso}%` }}
                    />
                  </div>

                  {meta.tipo === "CUSTOM" && (
                    <div className="pt-1 flex items-center justify-between gap-2">
                      {isEditingInline ? (
                        <div className="flex items-center gap-1.5 w-full">
                          <input
                            type="number"
                            value={editingValor}
                            onChange={(e) => setEditingValor(Number(e.target.value))}
                            className="flex-1 px-2.5 py-1 bg-background border border-orange-500 rounded-lg text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateManualValue(meta.id_meta, Number(editingValor) || 0);
                              setEditingMetaId(null);
                            }}
                            className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                            title="Salvar"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMetaId(null)}
                            className="p-1.5 rounded-lg bg-muted text-muted-foreground cursor-pointer"
                            title="Cancelar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMetaId(meta.id_meta);
                            setEditingValor(meta.valor_manual || 0);
                          }}
                          className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Atualizar valor manualmente</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Criar / Editar Meta */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                {tipo === "EVENTO" ? (
                  <Calendar className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                ) : (
                  <Target className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                )}
                <span>
                  {editingGoal
                    ? tipo === "EVENTO"
                      ? "Editar Meta de Evento"
                      : "Editar Meta"
                    : tipo === "EVENTO"
                    ? "Nova Meta de Evento"
                    : "Cadastrar Nova Meta"}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingGoal(null);
                }}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formErro && (
              <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formErro}</span>
              </div>
            )}

            <form onSubmit={handleSaveMeta} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-muted-foreground">
                  Tipo de Meta
                </label>
                <select
                  value={tipo}
                  onChange={(e) => {
                    const nextTipo = e.target.value as AgendaGoalType;
                    setTipo(nextTipo);
                    setFormErro(null);
                    if (nextTipo === "EVENTO" && !idEvento && events.length > 0) {
                      handleSelectEventInModal(events[0].id_evento);
                    }
                  }}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs"
                >
                  <option value="EVENTO">Meta de Evento (Visitas, Leads e Conversão %)</option>
                  <option value="DINHEIRO">Financeiro (R$ Automático do Funil Ganho)</option>
                  <option value="NUMERO">Numérico (Automático de Agendamentos)</option>
                  <option value="CUSTOM">Manual (Preenchida manualmente)</option>
                </select>
              </div>

              {tipo === "EVENTO" && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">
                    Evento Vinculado
                  </label>
                  {events.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs">
                      Nenhum evento cadastrado. Crie um evento na aba Eventos primeiro.
                    </div>
                  ) : (
                    <select
                      value={idEvento}
                      onChange={(e) => handleSelectEventInModal(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs"
                    >
                      <option value="">Selecione um evento...</option>
                      {events.map((ev) => (
                        <option key={ev.id_evento} value={ev.id_evento}>
                          {ev.nome} ({ev.status})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-muted-foreground">
                  Título da Meta
                </label>
                <input
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder={
                    tipo === "EVENTO"
                      ? "Ex: Meta · Workshop Comercial"
                      : "Ex: Fechamento de Vendas do Mês"
                  }
                  required
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">
                    Responsável
                  </label>
                  <select
                    value={responsavelId}
                    onChange={(e) => setResponsavelId(e.target.value)}
                    disabled={!isAdmin}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs disabled:opacity-60"
                  >
                    <option value="GERAL">Geral (Equipe)</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">
                    Período (Mês/Ano)
                  </label>
                  <input
                    type="month"
                    value={periodo}
                    onChange={(e) => setPeriodo(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {tipo === "EVENTO" ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-border bg-muted/20">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Meta Visitas
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={metaVisitas}
                      onChange={(e) => setMetaVisitas(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Meta Leads
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={metaLeads}
                      onChange={(e) => setMetaLeads(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Meta Conversão (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={metaConversao}
                      onChange={(e) => setMetaConversao(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      {tipo === "DINHEIRO" ? "Meta Alvo (R$)" : "Meta Alvo (Qtd)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={tipo === "DINHEIRO" ? "0.01" : "1"}
                      value={metaAlvo}
                      onChange={(e) => setMetaAlvo(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs font-mono tabular-nums"
                    />
                  </div>
                  {tipo === "CUSTOM" && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Valor Atual Inicial
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={valorManual}
                        onChange={(e) => setValorManual(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs font-mono tabular-nums"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingGoal(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {editingGoal ? "Salvar Alterações" : "Criar Meta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
