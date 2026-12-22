import React, { useMemo, useState } from "react";
import {
  FileJson,
  Search,
  Copy,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Download,
  Phone,
  Mail,
  MapPin,
  Clock,
  Calendar,
} from "lucide-react";
import type { AgendaBooking, AgendaEvent, AgendaFormResponse } from "@/types/agenda";
import { formatDateBR } from "@/lib/agenda-engine";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ProtocolAuditModalProps {
  evento: AgendaEvent | null;
  bookings: AgendaBooking[];
  formResponses: AgendaFormResponse[];
  onClose: () => void;
}

export const ProtocolAuditModal: React.FC<ProtocolAuditModalProps> = ({
  evento,
  bookings,
  formResponses,
  onClose,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("TODOS");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copiedProt, setCopiedProt] = useState<string | null>(null);

  const eventBookings = useMemo(() => {
    if (!evento) return [];
    const q = search.trim().toLowerCase();
    return bookings
      .filter((b) => b.id_evento === evento.id_evento)
      .filter((b) => statusFilter === "TODOS" || b.status === statusFilter)
      .filter((b) => {
        if (!q) return true;
        return `${b.protocolo} ${b.lead_nome} ${b.lead_whatsapp} ${b.lead_email || ""} ${
          b.lead_local || ""
        } ${b.aluno_ganhador || ""}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        `${b.data_agendamento} ${b.hora_inicio}`.localeCompare(
          `${a.data_agendamento} ${a.hora_inicio}`
        )
      );
  }, [evento, bookings, search, statusFilter]);

  if (!evento) return null;

  const handleCopy = async (protocolo: string) => {
    try {
      await navigator.clipboard.writeText(protocolo);
      setCopiedProt(protocolo);
      toast.success(`Protocolo ${protocolo} copiado!`);
      setTimeout(() => setCopiedProt((cur) => (cur === protocolo ? null : cur)), 1800);
    } catch {
      toast.error("Não foi possível copiar o protocolo.");
    }
  };

  const handleExportJson = () => {
    const payload = eventBookings.map((b) => ({
      ...b,
      respostas: formResponses.filter((r) => r.id_agendamento === b.id_agendamento),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `protocolos-${evento.slug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Arquivo JSON de protocolos exportado!");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4 bg-muted/30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 grid place-items-center shrink-0">
              <FileJson className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Cofre &amp; Auditoria de Protocolos
              </div>
              <h3 className="text-base font-bold text-foreground truncate">
                {evento.nome} ({eventBookings.length})
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {eventBookings.length > 0 && (
              <button
                type="button"
                onClick={handleExportJson}
                className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Exportar JSON
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className="px-6 py-3 border-b border-border bg-muted/10 flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por protocolo, nome, telefone ou local..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border bg-background text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-medium"
          >
            <option value="TODOS">Todos os Status</option>
            <option value="CONFIRMADO">Confirmados</option>
            <option value="REALIZADO">Realizados</option>
            <option value="NO_SHOW">Não Compareceu</option>
            <option value="CANCELADO">Cancelados</option>
          </select>
        </div>

        <div className="p-5 flex-1 overflow-y-auto space-y-2.5">
          {eventBookings.length === 0 ? (
            <div className="p-10 text-center border border-dashed border-border rounded-xl text-xs text-muted-foreground">
              Nenhum protocolo encontrado para este filtro.
            </div>
          ) : (
            eventBookings.map((b) => {
              const isOpen = Boolean(expanded[b.protocolo]);
              const respostas = formResponses.filter(
                (r) => r.id_agendamento === b.id_agendamento
              );

              return (
                <div
                  key={b.id_agendamento}
                  className="rounded-xl border border-border bg-background overflow-hidden"
                >
                  <div
                    onClick={() =>
                      setExpanded((prev) => ({
                        ...prev,
                        [b.protocolo]: !prev[b.protocolo],
                      }))
                    }
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className="px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 font-mono text-xs font-bold text-orange-600 dark:text-orange-400">
                        {b.protocolo}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopy(b.protocolo);
                        }}
                        className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Copiar protocolo"
                      >
                        {copiedProt === b.protocolo ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <span className="font-semibold text-xs text-foreground">
                        {b.lead_nome}
                      </span>

                      {b.tipo_atendimento === "ENCAIXE" && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase">
                          Encaixe Extra
                        </span>
                      )}
                      {b.tipo_atendimento === "AVULSO" && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[9px] font-bold uppercase">
                          Avulso
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {formatDateBR(b.data_agendamento)} · {b.hora_inicio}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border",
                          b.status === "REALIZADO"
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                            : b.status === "CANCELADO" || b.status === "NO_SHOW"
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                            : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {b.status === "CONFIRMADO"
                          ? "Agendado"
                          : b.status === "REALIZADO"
                          ? "Realizado"
                          : b.status === "NO_SHOW"
                          ? "Não Compareceu"
                          : "Cancelado"}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-border bg-muted/15 space-y-2.5 text-xs">
                      <div className="flex flex-wrap gap-4 text-muted-foreground">
                        {b.lead_whatsapp && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3.5 h-3.5" /> {b.lead_whatsapp}
                          </span>
                        )}
                        {b.lead_email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5" /> {b.lead_email}
                          </span>
                        )}
                        {b.lead_local && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> {b.lead_local}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar className="w-3.5 h-3.5" /> {formatDateBR(b.data_agendamento)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="w-3.5 h-3.5" /> {b.hora_inicio} – {b.hora_fim}
                        </span>
                      </div>

                      {b.aluno_ganhador && (
                        <p className="text-xs">
                          <strong className="text-muted-foreground">Aluno / Ganhador:</strong>{" "}
                          {b.aluno_ganhador}
                        </p>
                      )}

                      {b.observacoes && (
                        <p className="text-xs">
                          <strong className="text-muted-foreground">Observações:</strong>{" "}
                          {b.observacoes}
                        </p>
                      )}

                      {respostas.length > 0 && (
                        <div className="pt-2 border-t border-border/60 space-y-1">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">
                            Respostas do Formulário
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {respostas.map((r) => (
                              <div
                                key={r.id_resposta}
                                className="px-2.5 py-1.5 rounded-lg bg-background border border-border"
                              >
                                <span className="text-[10px] text-muted-foreground block">
                                  {r.label}
                                </span>
                                <span className="font-medium text-foreground">{r.valor}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
