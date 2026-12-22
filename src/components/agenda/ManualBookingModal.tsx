import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Calendar,
  Clock,
  AlertCircle,
  Sparkles,
  UserCheck,
  Search,
  Check,
  Users,
} from "lucide-react";
import type {
  AgendaBlock,
  AgendaBooking,
  AgendaBookingAttendanceType,
  AgendaBookingStatus,
  AgendaEvent,
  AgendaSchedule,
  ManualBookingInput,
} from "@/types/agenda";
import type { Lead } from "@/data/mock";
import {
  computeEndTime,
  formatDateBR,
  getAdminSlotsForEventDate,
  getBrazilNowDateTime,
  getEventSuggestedDates,
  getWeekdayKey,
  normalizeIsoDate,
  normalizeTimeHHMM,
} from "@/lib/agenda-engine";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ManualBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: AgendaEvent[];
  schedules: AgendaSchedule[];
  blocks: AgendaBlock[];
  bookings: AgendaBooking[];
  leads: Lead[];
  users: Array<{ id: string; name: string }>;
  currentUserName?: string;
  prefill?: Partial<ManualBookingInput> | null;
  onSave: (input: ManualBookingInput) => Promise<any>;
}

export const ManualBookingModal: React.FC<ManualBookingModalProps> = ({
  isOpen,
  onClose,
  events,
  schedules,
  blocks,
  bookings,
  leads,
  users,
  currentUserName,
  prefill,
  onSave,
}) => {
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [idEvento, setIdEvento] = useState("");
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [local, setLocal] = useState("");
  const [alunoGanhador, setAlunoGanhador] = useState("");
  const [responsavelNome, setResponsavelNome] = useState("");
  const [dataAgendamento, setDataAgendamento] = useState("");
  const [mode, setMode] = useState<"AGENDA" | "AVULSO">("AGENDA");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [status, setStatus] = useState<AgendaBookingStatus>("CONFIRMADO");
  const [tipoAtendimento, setTipoAtendimento] =
    useState<AgendaBookingAttendanceType>("NORMAL");
  const [observacoes, setObservacoes] = useState("");
  const [waitlistId, setWaitlistId] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const todayIso = getBrazilNowDateTime().dateIso;
    const defaultEvId =
      (prefill?.id_evento && events.some((e) => e.id_evento === prefill.id_evento)
        ? prefill.id_evento
        : events[0]?.id_evento) || "";
    setIdEvento(defaultEvId);
    setSelectedLeadId(prefill?.id_lead || "");
    setLeadSearch("");
    setNome(prefill?.nome || "");
    setWhatsapp(prefill?.whatsapp || "");
    setEmail(prefill?.email || "");
    setLocal(prefill?.local || "");
    setAlunoGanhador(prefill?.aluno_ganhador || "");
    setResponsavelNome(prefill?.responsavel_nome || currentUserName || users[0]?.name || "");
    setDataAgendamento(normalizeIsoDate(prefill?.data_agendamento) || todayIso);
    const initialMode = prefill?.tipo_atendimento === "AVULSO" ? "AVULSO" : "AGENDA";
    setMode(initialMode);
    setHoraInicio(normalizeTimeHHMM(prefill?.hora_inicio) || "");
    setHoraFim(normalizeTimeHHMM(prefill?.hora_fim) || "");
    setStatus(prefill?.status || "CONFIRMADO");
    setTipoAtendimento(prefill?.tipo_atendimento || "NORMAL");
    setObservacoes(prefill?.observacoes || "");
    setWaitlistId(prefill?.waitlist_id);
  }, [isOpen, prefill, events, currentUserName, users]);

  const eventoAtual = useMemo(
    () => events.find((e) => e.id_evento === idEvento) || null,
    [events, idEvento]
  );

  const suggestedDates = useMemo(() => {
    if (!idEvento) return [];
    return getEventSuggestedDates(
      { agendaEvents: events, agendaBookings: bookings },
      idEvento
    );
  }, [events, bookings, idEvento]);

  const adminSlots = useMemo(() => {
    if (!idEvento || !dataAgendamento) return [];
    return getAdminSlotsForEventDate(
      {
        agendaEvents: events,
        agendaSchedules: schedules,
        agendaBlocks: blocks,
        agendaBookings: bookings,
      },
      idEvento,
      dataAgendamento
    );
  }, [events, schedules, blocks, bookings, idEvento, dataAgendamento]);

  const selectedSlotInfo = useMemo(() => {
    if (!horaInicio) return null;
    const hiNorm = normalizeTimeHHMM(horaInicio) || horaInicio;
    return adminSlots.find((s) => s.hora_inicio === hiNorm) || null;
  }, [adminSlots, horaInicio]);

  const filteredLeads = useMemo(() => {
    const activeLeads = leads.filter((l) => l && !(l as any).excluido);
    const q = leadSearch.trim().toLowerCase();
    if (!q) return activeLeads.slice(0, 40);
    return activeLeads
      .filter((l) =>
        `${l.name || ""} ${l.whatsapp || ""} ${l.email || ""} ${l.company || ""}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 40);
  }, [leads, leadSearch]);

  if (!isOpen) return null;

  const handlePickLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    if (!leadId) return;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    setNome(lead.name || "");
    setWhatsapp(lead.whatsapp || "");
    setEmail(lead.email || "");
    if (!local && (lead.metadata?.local || lead.company)) {
      setLocal(String(lead.metadata?.local || lead.company || ""));
    }
    if (!responsavelNome && lead.owner) {
      setResponsavelNome(lead.owner);
    }
  };

  const handleSelectSlot = (slot: (typeof adminSlots)[number]) => {
    setHoraInicio(slot.hora_inicio);
    setHoraFim(slot.hora_fim);
    setMode("AGENDA");
    setTipoAtendimento(slot.lotado || slot.bloqueado ? "ENCAIXE" : "NORMAL");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idEvento) {
      toast.error("Selecione um evento para registrar o agendamento.");
      return;
    }
    if (!nome.trim() || !whatsapp.trim()) {
      toast.error("Informe ao menos o nome e WhatsApp do participante.");
      return;
    }
    if (!dataAgendamento || !horaInicio) {
      toast.error("Selecione a data e o horário do atendimento.");
      return;
    }
    const duracao = Number(eventoAtual?.duracao_minutos || 30);
    const hf = horaFim || computeEndTime(horaInicio, duracao);

    setSubmitting(true);
    try {
      const saved = await onSave({
        id_evento: idEvento,
        id_lead: selectedLeadId || undefined,
        nome: nome.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim(),
        local: local.trim(),
        aluno_ganhador: alunoGanhador.trim() || undefined,
        responsavel_nome: responsavelNome.trim() || undefined,
        data_agendamento: dataAgendamento,
        hora_inicio: horaInicio,
        hora_fim: hf,
        status,
        tipo_atendimento: mode === "AVULSO" ? "AVULSO" : tipoAtendimento,
        observacoes: observacoes.trim(),
        waitlist_id: waitlistId,
      });
      toast.success(
        saved?.protocolo
          ? `Agendamento registrado! Protocolo ${saved.protocolo}`
          : "Agendamento registrado com sucesso!"
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível registrar o agendamento.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4 bg-muted/30 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              {waitlistId ? "Converter Lista de Espera" : "Agendamento Manual / Encaixe"}
            </div>
            <h3 className="text-base font-bold text-foreground truncate">
              {waitlistId
                ? `Agendar ${nome || "Interessado"}`
                : "Novo Agendamento, Encaixe ou Avulso"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {waitlistId && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0" />
              <span>
                Convertendo interessado da <strong>Lista de Espera</strong>. Ao confirmar, o registro será removido da espera automaticamente.
              </span>
            </div>
          )}

          {/* Evento & Vincular Lead */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground uppercase mb-1">
                Evento *
              </label>
              <select
                value={idEvento}
                onChange={(e) => {
                  setIdEvento(e.target.value);
                  setHoraInicio("");
                  setHoraFim("");
                }}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold"
              >
                {events.map((ev) => (
                  <option key={ev.id_evento} value={ev.id_evento}>
                    {ev.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-muted-foreground uppercase mb-1">
                Vincular Lead do CRM (Opcional)
              </label>
              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Buscar lead por nome ou WhatsApp..."
                    className="w-full rounded-lg border border-border bg-background pl-8 pr-2.5 py-1.5 text-[11px]"
                  />
                </div>
                <select
                  value={selectedLeadId}
                  onChange={(e) => handlePickLead(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <option value="">Novo participante / Preencher manualmente</option>
                  {filteredLeads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} {l.whatsapp ? `· ${l.whatsapp}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Dados do Participante */}
          <div className="rounded-xl border border-border bg-muted/15 p-3.5 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Dados do Participante
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome do participante"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  WhatsApp *
                </label>
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  E-mail
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@exemplo.com"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  {eventoAtual?.label_local?.trim() || "Local / Unidade / Bairro"}
                </label>
                <input
                  type="text"
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                  placeholder="Ex: Matriz / Escola / Bairro"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Responsável
                </label>
                <div className="relative">
                  <UserCheck className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <select
                    value={responsavelNome}
                    onChange={(e) => setResponsavelNome(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs"
                  >
                    <option value="">Roteamento Automático</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Indicação / Aluno Ganhador (Opcional)
                </label>
                <input
                  type="text"
                  value={alunoGanhador}
                  onChange={(e) => setAlunoGanhador(e.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Modo de Encaixe / Grade / Avulso */}
          <div className="rounded-xl border border-border bg-muted/15 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Calendar className="h-3.5 w-3.5 text-orange-500" />
                <span>Data, Horário e Tipo de Atendimento</span>
              </div>
              {horaInicio && (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-bold border",
                    (mode === "AVULSO" || tipoAtendimento === "AVULSO")
                      ? "bg-purple-500/10 text-purple-600 dark:text-purple-300 border-purple-500/30"
                      : tipoAtendimento === "ENCAIXE"
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30"
                      : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/30"
                  )}
                >
                  {mode === "AVULSO" || tipoAtendimento === "AVULSO"
                    ? "AVULSO (HORÁRIO LIVRE)"
                    : tipoAtendimento === "ENCAIXE"
                    ? "ENCAIXE (EXTRA)"
                    : "NORMAL"}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode("AGENDA");
                  setTipoAtendimento(
                    selectedSlotInfo?.lotado || selectedSlotInfo?.bloqueado
                      ? "ENCAIXE"
                      : "NORMAL"
                  );
                }}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                  mode === "AGENDA"
                    ? "bg-orange-600 text-white border-orange-600"
                    : "bg-background text-foreground border-border hover:border-orange-400"
                )}
              >
                Grade do Evento (Normal / Encaixe)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("AVULSO");
                  setTipoAtendimento("AVULSO");
                }}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                  mode === "AVULSO"
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-background text-foreground border-border hover:border-purple-400"
                )}
              >
                Avulso (Horário Livre)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Data do Atendimento *
                </label>
                <input
                  type="date"
                  required
                  value={dataAgendamento}
                  onChange={(e) => setDataAgendamento(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Status Inicial
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AgendaBookingStatus)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="CONFIRMADO">Confirmado (Agendado)</option>
                  <option value="REALIZADO">Realizado (Já atendido)</option>
                  <option value="NO_SHOW">No-Show (Faltou)</option>
                </select>
              </div>
            </div>

            {suggestedDates.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {suggestedDates.slice(0, 10).map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => setDataAgendamento(dt)}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors cursor-pointer",
                      dt === dataAgendamento
                        ? "bg-orange-500/15 border-orange-500 text-orange-600 dark:text-orange-300 font-bold"
                        : "bg-background border-border text-muted-foreground hover:border-orange-400"
                    )}
                  >
                    {getWeekdayKey(dt)} {formatDateBR(dt).slice(0, 5)}
                  </button>
                ))}
              </div>
            )}

            {mode === "AGENDA" ? (
              <div className="space-y-2">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-orange-500" />
                  <span>
                    Horários em {formatDateBR(dataAgendamento)} (horários lotados ou bloqueados entram como Encaixe Extra)
                  </span>
                </div>

                {adminSlots.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-background p-3 text-xs text-muted-foreground flex items-center justify-between gap-2">
                    <span>Nenhum horário configurado para este dia da semana.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("AVULSO");
                        setTipoAtendimento("AVULSO");
                      }}
                      className="text-purple-600 dark:text-purple-400 font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      Usar Avulso →
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {adminSlots.map((slot) => {
                      const selected = normalizeTimeHHMM(horaInicio) === slot.hora_inicio;
                      const isExtra = slot.lotado || slot.bloqueado;
                      return (
                        <button
                          key={slot.hora_inicio}
                          type="button"
                          onClick={() => handleSelectSlot(slot)}
                          className={cn(
                            "p-2 rounded-lg border text-left transition-all cursor-pointer",
                            selected
                              ? isExtra
                                ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                                : "bg-orange-600 text-white border-orange-600 shadow-xs"
                              : isExtra
                              ? "bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-200 hover:border-amber-500"
                              : "bg-background border-border text-foreground hover:border-orange-400"
                          )}
                        >
                          <div className="font-mono font-bold text-xs flex items-center justify-between gap-1 tabular-nums">
                            <span>{slot.hora_inicio}</span>
                            <span
                              className={cn(
                                "text-[9px] font-semibold px-1 rounded tabular-nums",
                                selected
                                  ? "bg-white/20 text-white"
                                  : isExtra
                                  ? "bg-amber-500/20 text-amber-700 dark:text-amber-200"
                                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              )}
                            >
                              {slot.ocupados}/{slot.capacidade}
                            </span>
                          </div>
                          <div
                            className={cn(
                              "text-[9px] mt-0.5 truncate",
                              selected
                                ? "text-white/90"
                                : isExtra
                                ? "text-amber-700 dark:text-amber-300 font-semibold"
                                : "text-muted-foreground"
                            )}
                          >
                            {slot.bloqueado
                              ? "Bloqueado · Encaixe"
                              : slot.lotado
                              ? "Lotado · Encaixe extra"
                              : `${slot.vagas_restantes} vaga(s)`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {horaInicio && (selectedSlotInfo?.lotado || selectedSlotInfo?.bloqueado) && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Horário <strong>{horaInicio}</strong> já atingiu o limite ({selectedSlotInfo.ocupados}/{selectedSlotInfo.capacidade}) — será registrado como <strong>Encaixe (Extra)</strong>.
                    </span>
                  </div>
                )}

                {horaInicio && selectedSlotInfo && !selectedSlotInfo.lotado && !selectedSlotInfo.bloqueado && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={tipoAtendimento === "ENCAIXE"}
                      onChange={(e) =>
                        setTipoAtendimento(e.target.checked ? "ENCAIXE" : "NORMAL")
                      }
                      className="accent-amber-600"
                    />
                    <span>Marcar manualmente como Encaixe (Extra)</span>
                  </label>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground mb-1">
                      Hora Início *
                    </label>
                    <input
                      type="time"
                      required
                      value={horaInicio}
                      onChange={(e) => {
                        const hi = e.target.value;
                        setHoraInicio(hi);
                        setHoraFim(
                          hi ? computeEndTime(hi, Number(eventoAtual?.duracao_minutos || 30)) : ""
                        );
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground mb-1">
                      Hora Término
                    </label>
                    <input
                      type="time"
                      value={horaFim}
                      onChange={(e) => setHoraFim(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-purple-600 dark:text-purple-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Atendimento avulso entra fora da grade padrão com protocolo próprio e sem bloquear vagas regulares.
                  </span>
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-muted-foreground uppercase mb-1">
              Observações Internas
            </label>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Notas sobre o encaixe, origem ou instruções de atendimento..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? "Salvando..." : "Confirmar Agendamento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
