import React, { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Calendar,
  Clock,
  Users,
  QrCode,
  Pencil,
  Copy,
  Trash2,
  ExternalLink,
  Pause,
  Play,
  FileSpreadsheet,
  MapPin,
  Tag,
  Repeat,
  Sparkles,
  X,
  Eye,
  Target,
  FileJson,
} from "lucide-react";
import type {
  AgendaBooking,
  AgendaBookingStatus,
  AgendaEvent,
  AgendaEventStatus,
  AgendaFormField,
  AgendaSchedule,
} from "@/types/agenda";
import type { EventModalTab } from "@/components/agenda/EventModal";
import {
  buildPublicAgendaPath,
  computeEventPricingSummary,
  formatCurrencyBRL,
  formatDateBR,
} from "@/lib/agenda-engine";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface EventListViewProps {
  events: AgendaEvent[];
  schedules: AgendaSchedule[];
  bookings: AgendaBooking[];
  formFields: AgendaFormField[];
  products?: Array<{ id: string; name: string; salePrice?: number; installments?: number }>;
  onCreateEvent: () => void;
  onEditEvent: (ev: AgendaEvent, initialTab?: EventModalTab) => void;
  onOpenFormBuilder: (ev: AgendaEvent) => void;
  onOpenAvailability: (ev: AgendaEvent) => void;
  onOpenQRCode: (ev: AgendaEvent) => void;
  onOpenGoals?: (ev: AgendaEvent) => void;
  onOpenProtocols?: (ev: AgendaEvent) => void;
  onDuplicateEvent: (idEvento: string) => Promise<any>;
  onDeleteEvent: (idEvento: string) => Promise<any>;
  onToggleStatus: (ev: AgendaEvent) => Promise<any>;
  onUpdateBookingStatus?: (
    idAgendamento: string,
    novoStatus: AgendaBookingStatus,
    motivo?: string
  ) => Promise<any>;
  onDeleteBooking?: (idAgendamento: string) => Promise<any>;
  onLoadStarterEvent?: () => Promise<any>;
}

function getStatusBadge(status: AgendaEventStatus) {
  if (status === "PUBLICADO") {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900">
        PUBLICADO
      </span>
    );
  }
  if (status === "PAUSADO") {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900">
        PAUSADO
      </span>
    );
  }
  if (status === "ENCERRADO") {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
        ENCERRADO
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700">
      RASCUNHO
    </span>
  );
}

export const EventListView: React.FC<EventListViewProps> = ({
  events,
  schedules,
  bookings,
  formFields,
  products = [],
  onCreateEvent,
  onEditEvent,
  onOpenFormBuilder,
  onOpenAvailability,
  onOpenQRCode,
  onOpenGoals,
  onOpenProtocols,
  onDuplicateEvent,
  onDeleteEvent,
  onToggleStatus,
  onUpdateBookingStatus,
  onDeleteBooking,
  onLoadStarterEvent,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [agendadosModalEvent, setAgendadosModalEvent] = useState<AgendaEvent | null>(null);
  const [confirmDeleteBookingId, setConfirmDeleteBookingId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const agendadosDoModal = useMemo(() => {
    if (!agendadosModalEvent) return [];
    return [...bookings]
      .filter((b) => b.id_evento === agendadosModalEvent.id_evento)
      .sort((a, b) =>
        `${a.data_agendamento} ${a.hora_inicio}`.localeCompare(
          `${b.data_agendamento} ${b.hora_inicio}`
        )
      );
  }, [agendadosModalEvent, bookings]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
      if (q) {
        const hay = `${e.nome} ${e.slug} ${e.local_evento} ${e.descricao}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar evento, slug ou local..."
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 pl-9 pr-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex items-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-900 p-1 text-xs">
            {[
              { id: "ALL", label: "Todos" },
              { id: "PUBLICADO", label: "Publicados" },
              { id: "PAUSADO", label: "Pausados" },
              { id: "ENCERRADO", label: "Encerrados" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "px-3 py-1 rounded-lg transition-colors cursor-pointer",
                  statusFilter === tab.id
                    ? "bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white font-semibold shadow-2xs"
                    : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onCreateEvent}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer shrink-0 shadow-sm"
        >
          <Plus className="h-4 w-4" /> Criar Evento
        </button>
      </div>

      {/* Empty State */}
      {events.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-neutral-900 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-2xl space-y-3">
          <Calendar className="w-10 h-10 text-neutral-400 mx-auto" />
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
            Nenhum evento criado ainda
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            Crie o primeiro evento para começar a gerar links públicos com escolha de dia, horário disponível e questionário.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onCreateEvent}
              className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar Primeiro Evento
            </button>
            {onLoadStarterEvent && (
              <button
                type="button"
                onClick={onLoadStarterEvent}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                Carregar Evento Exemplo
              </button>
            )}
          </div>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-10 text-center text-xs text-neutral-500">
          Nenhum evento corresponde aos filtros selecionados.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredEvents.map((ev) => {
            const horariosDoEvento = schedules.filter(
              (h) => h.id_evento === ev.id_evento && h.ativo !== false
            );
            const totalAgendamentos = bookings.filter(
              (a) => a.id_evento === ev.id_evento && a.status !== "CANCELADO"
            ).length;
            const camposCount = formFields.filter(
              (c) => c.id_evento === ev.id_evento && c.ativo !== false
            ).length;
            const linkedProduct = ev.product_id
              ? products.find((p) => p.id === ev.product_id)
              : undefined;
            const pricing = computeEventPricingSummary(ev, linkedProduct);
            const publicPath = buildPublicAgendaPath(ev.slug);

            return (
              <div
                key={ev.id_evento}
                className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl hover:border-neutral-300 dark:hover:border-neutral-700 transition-all flex flex-col gap-2.5 shadow-sm"
              >
                {/* Linha 1: Identidade do Evento + Ações de Controle Rápido */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    {ev.imagem_url && !brokenImages[ev.id_evento] && (
                      <img
                        src={ev.imagem_url}
                        alt={ev.nome}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [ev.id_evento]: true }))
                        }
                        className="w-10 h-10 rounded-xl object-cover border border-neutral-200 dark:border-neutral-800 shrink-0 bg-neutral-100 dark:bg-neutral-800"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white tracking-tight truncate">
                          {ev.nome}
                        </h3>
                        {getStatusBadge(ev.status)}
                        <span className="text-neutral-300 dark:text-neutral-600 text-xs">·</span>
                        <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                          {ev.id_evento}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                        {ev.descricao || "Sem descrição cadastrada."}
                      </p>
                    </div>
                  </div>

                  {/* Controles de Estado e Edição */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(ev)}
                      title={
                        ev.status === "PUBLICADO"
                          ? "Pausar agendamentos"
                          : "Publicar e abrir agendamentos"
                      }
                      className={cn(
                        "p-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-neutral-600 dark:text-neutral-400 transition-colors cursor-pointer",
                        ev.status === "PUBLICADO"
                          ? "hover:text-amber-500"
                          : "hover:text-emerald-500"
                      )}
                    >
                      {ev.status === "PUBLICADO" ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDuplicateEvent(ev.id_evento)}
                      title="Duplicar Evento"
                      className="p-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditEvent(ev)}
                      title="Editar Evento"
                      className="p-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === ev.id_evento ? (
                      <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1 text-[11px]">
                        <span className="text-rose-700 dark:text-rose-300 font-semibold">
                          Excluir?
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteEvent(ev.id_evento);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded font-semibold cursor-pointer"
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ev.id_evento)}
                        title="Excluir Evento"
                        className="p-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Linha 2: Metadados, Preço & Campo Obrigatório distribuídos horizontalmente */}
                <div className="flex flex-wrap items-center gap-y-1.5 gap-x-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {ev.modo_datas === "DATAS_ESPECIFICAS" ? (
                    <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 font-medium">
                      <Calendar className="w-3.5 h-3.5" />
                      Datas específicas ({(ev.datas_especificas || []).length} dia
                      {(ev.datas_especificas || []).length !== 1 ? "s" : ""})
                    </span>
                  ) : ev.modo_datas === "SEMANAL" ||
                    ev.modo_datas === "MENSAL" ||
                    ev.modo_datas === "TOTAL" ||
                    ev.recorrencia_ativa ||
                    !ev.data_fim ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <Repeat className="w-3.5 h-3.5" />
                      {ev.modo_datas === "SEMANAL"
                        ? "Semanal"
                        : ev.modo_datas === "MENSAL"
                        ? "Mensal"
                        : ev.modo_datas === "TOTAL"
                        ? "Anual / Total"
                        : "Recorrente"}{" "}
                      ({(ev.dias_semana || []).join(", ")})
                      {ev.data_inicio ? ` · a partir de ${formatDateBR(ev.data_inicio)}` : " · Contínuo"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-300">
                      <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                      {formatDateBR(ev.data_inicio)} até {formatDateBR(ev.data_fim)} (
                      {(ev.dias_semana || []).join(", ")})
                    </span>
                  )}

                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-300 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-neutral-400" />
                    {ev.duracao_minutos} min
                  </span>

                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-300">
                    <Users className="w-3.5 h-3.5 text-neutral-400" />
                    <strong className="text-orange-600 dark:text-orange-400 font-mono tabular-nums">
                      {ev.capacidade_padrao} vagas
                    </strong>
                    /horário
                  </span>

                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {horariosDoEvento.length} horário{horariosDoEvento.length !== 1 ? "s" : ""} ativo
                    {horariosDoEvento.length !== 1 ? "s" : ""}
                  </span>

                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                    <Eye className="w-3.5 h-3.5 text-neutral-400" />
                    {Number(ev.visitas || 0)} visita{Number(ev.visitas || 0) !== 1 ? "s" : ""}
                  </span>

                  {pricing.hasPricing && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-medium">
                      <Tag className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>{pricing.nome || "Produto"}</span>
                      {pricing.valorFinal > 0 && (
                        <strong className="font-mono tabular-nums">
                          {pricing.parcelas > 1 && pricing.valorMensal > 0
                            ? `· ${pricing.parcelas}x ${formatCurrencyBRL(pricing.valorMensal)}`
                            : `· ${formatCurrencyBRL(pricing.valorFinal)}`}
                        </strong>
                      )}
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 text-orange-800 dark:text-orange-300 font-medium">
                    <MapPin className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                    <span>{ev.label_local?.trim() || "Bairro / Escola / Local"}</span>
                  </span>
                </div>

                {/* Linha 3: Barra de Ações do Evento */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-neutral-100 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAgendadosModalEvent(ev);
                        setConfirmDeleteBookingId(null);
                      }}
                      title="Ver lista de pessoas agendadas neste evento"
                      className="px-2.5 py-1.5 bg-neutral-50 hover:bg-orange-50 dark:bg-neutral-950 dark:hover:bg-orange-950/40 border border-neutral-200 dark:border-neutral-800 hover:border-orange-300 dark:hover:border-orange-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-orange-500" />
                      <span>Agendados</span>
                      <span className="px-1.5 py-0.5 rounded bg-neutral-200/80 dark:bg-neutral-800 text-[10px] font-mono font-bold tabular-nums">
                        {totalAgendamentos}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenAvailability(ev)}
                      title="Gerenciar Vagas e Bloqueios (Disponibilidade)"
                      className="px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-orange-500" />
                      <span>Disponibilidade</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenFormBuilder(ev)}
                      title={`Editar formulário de captação (${camposCount} campos)`}
                      className="px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Formulário ({camposCount})</span>
                    </button>

                    {onOpenGoals && (
                      <button
                        type="button"
                        onClick={() => onOpenGoals(ev)}
                        title="Abrir metas e métricas deste evento"
                        className="px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Target className="w-3.5 h-3.5 text-amber-500" />
                        <span>Metas</span>
                      </button>
                    )}

                    {onOpenProtocols && (
                      <button
                        type="button"
                        onClick={() => onOpenProtocols(ev)}
                        title="Consultar e restaurar protocolos deste evento"
                        className="px-2.5 py-1.5 bg-neutral-50 hover:bg-emerald-50 dark:bg-neutral-950 dark:hover:bg-emerald-950/40 border border-neutral-200 dark:border-neutral-800 hover:border-emerald-300 dark:hover:border-emerald-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Protocolos</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenQRCode(ev)}
                      title="Ver QR Code e Compartilhar Link"
                      className="px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-orange-500" />
                      <span>QR Code</span>
                    </button>

                    <a
                      href={publicPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abrir página pública independente (1. Data -> 2. Horário -> 3. Dados)"
                      className="px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-950 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                      <span>Página Pública</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Lista de Pessoas Agendadas (Nome, Telefone, Dia, Hora, Status e Excluir) */}
      {agendadosModalEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-neutral-900 dark:text-neutral-100">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="w-5 h-5 text-orange-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold truncate">
                    Agendados — {agendadosModalEvent.nome}
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {agendadosDoModal.length} registro{agendadosDoModal.length !== 1 ? "s" : ""}{" "}
                    neste evento
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAgendadosModalEvent(null);
                  setConfirmDeleteBookingId(null);
                }}
                className="p-1.5 text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {agendadosDoModal.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-500 dark:text-neutral-400">
                  Nenhuma pessoa agendada neste evento até o momento.
                </div>
              ) : (
                <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 font-semibold uppercase tracking-wider">
                        <th className="py-3 px-4">Nome</th>
                        <th className="py-3 px-4">Telefone</th>
                        <th className="py-3 px-4">Dia</th>
                        <th className="py-3 px-4">Hora</th>
                        <th className="py-3 px-4">Status</th>
                        {onDeleteBooking && <th className="py-3 px-4 text-right">Ação</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {agendadosDoModal.map((pessoa) => {
                        const statusStyle =
                          pessoa.status === "REALIZADO"
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                            : pessoa.status === "CANCELADO" || pessoa.status === "NO_SHOW"
                            ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                            : "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200";

                        return (
                          <tr
                            key={pessoa.id_agendamento}
                            className={cn(
                              "transition-colors",
                              pessoa.status === "CANCELADO"
                                ? "bg-neutral-50/70 dark:bg-neutral-950/40 opacity-80"
                                : "hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                            )}
                          >
                            <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-white">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{pessoa.lead_nome || "Participante"}</span>
                                {pessoa.tipo_atendimento === "ENCAIXE" && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase">
                                    Encaixe Extra
                                  </span>
                                )}
                                {pessoa.tipo_atendimento === "AVULSO" && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[9px] font-bold uppercase">
                                    Avulso
                                  </span>
                                )}
                              </div>
                              {pessoa.protocolo && (
                                <div className="text-[10px] font-mono text-neutral-400 mt-0.5">
                                  {pessoa.protocolo}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                              {pessoa.lead_whatsapp || "Sem telefone"}
                            </td>
                            <td className="py-3 px-4 font-mono text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                              {formatDateBR(pessoa.data_agendamento)}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                              {pessoa.hora_inicio}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              {onUpdateBookingStatus ? (
                                <select
                                  value={pessoa.status}
                                  onChange={async (e) => {
                                    await onUpdateBookingStatus(
                                      pessoa.id_agendamento,
                                      e.target.value as AgendaBookingStatus
                                    );
                                    toast.success("Status atualizado.");
                                  }}
                                  aria-label={`Status de ${pessoa.lead_nome || "participante"}`}
                                  className={cn(
                                    "px-2.5 py-1 rounded-lg border text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-orange-500 cursor-pointer",
                                    statusStyle
                                  )}
                                >
                                  <option value="CONFIRMADO">Agendado</option>
                                  <option value="REALIZADO">Realizado</option>
                                  <option value="NO_SHOW">Não Compareceu</option>
                                  <option value="CANCELADO">Cancelado</option>
                                </select>
                              ) : (
                                <span className="font-mono text-[11px]">{pessoa.status}</span>
                              )}
                            </td>
                            {onDeleteBooking && (
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                {confirmDeleteBookingId === pessoa.id_agendamento ? (
                                  <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteBooking(pessoa.id_agendamento);
                                        setConfirmDeleteBookingId(null);
                                        toast.success("Agendamento excluído.");
                                      }}
                                      className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded font-semibold cursor-pointer"
                                    >
                                      Excluir
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteBookingId(null)}
                                      className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded cursor-pointer"
                                    >
                                      Não
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteBookingId(pessoa.id_agendamento)}
                                    title="Excluir agendamento"
                                    className="p-1.5 bg-neutral-50 hover:bg-rose-50 dark:bg-neutral-950 dark:hover:bg-rose-950/40 border border-neutral-200 dark:border-neutral-800 hover:border-rose-300 dark:hover:border-rose-800 rounded-lg text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setAgendadosModalEvent(null);
                  setConfirmDeleteBookingId(null);
                }}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
