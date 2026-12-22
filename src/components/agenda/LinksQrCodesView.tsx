import React, { useEffect, useState } from "react";
import {
  QrCode,
  Link2,
  Copy,
  Check,
  ExternalLink,
  Globe,
  MessageCircle,
  Save,
} from "lucide-react";
import type {
  AgendaBlock,
  AgendaBooking,
  AgendaEvent,
  AgendaEventStatus,
  AgendaSchedule,
  AgendaUnavailableReason,
} from "@/types/agenda";
import {
  buildPublicAgendaPath,
  getDefaultUnavailableMessage,
  getEventAvailabilitySummary,
} from "@/lib/agenda-engine";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface LinksQrCodesViewProps {
  events: AgendaEvent[];
  schedules: AgendaSchedule[];
  blocks: AgendaBlock[];
  bookings: AgendaBooking[];
  onOpenQRCode: (ev: AgendaEvent) => void;
  onUpdatePublicConfig: (idEvento: string, patch: Partial<AgendaEvent>) => Promise<any>;
}

interface DraftPublicState {
  status: AgendaEventStatus;
  agenda_publica_ativa: boolean;
  motivo_indisponivel: AgendaUnavailableReason;
  mensagem_indisponivel: string;
  permitir_lista_espera: boolean;
}

function buildDraftFromEvento(ev: AgendaEvent): DraftPublicState {
  const status: AgendaEventStatus = ev.status || "PUBLICADO";
  return {
    status,
    agenda_publica_ativa:
      ev.agenda_publica_ativa !== false && status === "PUBLICADO",
    motivo_indisponivel:
      ev.motivo_indisponivel ||
      (status === "ENCERRADO" ? "ENCERRADO" : "AGENDA_FECHADA"),
    mensagem_indisponivel: ev.mensagem_indisponivel || "",
    permitir_lista_espera: ev.permitir_lista_espera !== false,
  };
}

export const LinksQrCodesView: React.FC<LinksQrCodesViewProps> = ({
  events,
  schedules,
  blocks,
  bookings,
  onOpenQRCode,
  onUpdatePublicConfig,
}) => {
  const [drafts, setDrafts] = useState<Record<string, DraftPublicState>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const next: Record<string, DraftPublicState> = {};
    events.forEach((ev) => {
      next[ev.id_evento] = buildDraftFromEvento(ev);
    });
    setDrafts(next);
  }, [events]);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://salead-app.vercel.app";
  const portalUrl = `${origin}/agendar`;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Link copiado!");
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  const updateDraft = (idEvento: string, patch: Partial<DraftPublicState>) => {
    setDrafts((prev) => {
      const ev = events.find((e) => e.id_evento === idEvento);
      const base = prev[idEvento] || (ev ? buildDraftFromEvento(ev) : {
        status: "PUBLICADO" as AgendaEventStatus,
        agenda_publica_ativa: true,
        motivo_indisponivel: "AGENDA_FECHADA" as AgendaUnavailableReason,
        mensagem_indisponivel: "",
        permitir_lista_espera: true,
      });
      return { ...prev, [idEvento]: { ...base, ...patch } };
    });
  };

  const handleSavePublicConfig = async (ev: AgendaEvent) => {
    const draft = drafts[ev.id_evento] || buildDraftFromEvento(ev);
    setSavingId(ev.id_evento);
    try {
      await onUpdatePublicConfig(ev.id_evento, {
        status: draft.status,
        agenda_publica_ativa: draft.status === "PUBLICADO" && draft.agenda_publica_ativa,
        motivo_indisponivel: draft.motivo_indisponivel,
        mensagem_indisponivel: draft.mensagem_indisponivel.trim() || undefined,
        permitir_lista_espera: draft.permitir_lista_espera,
      });
      toast.success("Configuração pública atualizada!");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Portal Geral */}
      <div className="p-5 sm:p-6 bg-card border border-border rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-foreground tracking-tight">
              Links, QR Codes &amp; Controle da Página Pública
            </h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
              Gerencie os links públicos de cada evento, gere QR Codes em PNG, pause/reabra agendas e personalize avisos de indisponibilidade ou lista de espera.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy("portal", portalUrl)}
              className="px-3.5 py-2 bg-muted hover:bg-muted/80 border border-border text-foreground rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedId === "portal" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Link Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Link do Portal</span>
                </>
              )}
            </button>
            <a
              href="/agendar"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Abrir Portal Público</span>
            </a>
          </div>
        </div>

        <div className="px-3.5 py-2.5 bg-muted/30 border border-border rounded-xl flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-orange-500 shrink-0" />
            <span className="font-mono text-foreground/80 truncate select-all">
              {portalUrl}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground whitespace-nowrap hidden sm:inline">
            Catálogo de eventos + Consulta de protocolo
          </span>
        </div>
      </div>

      {/* Cards de Eventos */}
      {events.length === 0 ? (
        <div className="p-10 bg-card border border-dashed border-border rounded-2xl text-center space-y-2">
          <QrCode className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">
            Nenhum evento cadastrado ainda
          </p>
          <p className="text-xs text-muted-foreground">
            Crie um evento na aba &quot;Eventos&quot; para gerar seu link público, QR Code e controles.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {events.map((ev) => {
            const draft = drafts[ev.id_evento] || buildDraftFromEvento(ev);
            const resumo = getEventAvailabilitySummary(
              {
                agendaEvents: events,
                agendaSchedules: schedules,
                agendaBlocks: blocks,
                agendaBookings: bookings,
              },
              ev
            );
            const eventPath = buildPublicAgendaPath(ev.slug);
            const eventFullUrl = `${origin}${eventPath}`;
            const storedDraft = buildDraftFromEvento(ev);
            const hasChanges =
              draft.status !== storedDraft.status ||
              draft.agenda_publica_ativa !== storedDraft.agenda_publica_ativa ||
              draft.motivo_indisponivel !== storedDraft.motivo_indisponivel ||
              draft.mensagem_indisponivel !== storedDraft.mensagem_indisponivel ||
              draft.permitir_lista_espera !== storedDraft.permitir_lista_espera;

            const waShare = `https://wa.me/?text=${encodeURIComponent(
              `Olá! Agende seu horário para ${ev.nome} através deste link:\n${eventFullUrl}`
            )}`;

            return (
              <div
                key={ev.id_evento}
                className="p-5 bg-card border border-border rounded-2xl shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  {/* Topo do Card */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {ev.imagem_url && !imgErrors[ev.id_evento] ? (
                        <img
                          src={ev.imagem_url}
                          alt={ev.nome}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setImgErrors((prev) => ({ ...prev, [ev.id_evento]: true }))
                          }
                          className="w-11 h-11 rounded-xl object-cover border border-border shrink-0 bg-background"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-orange-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                          {ev.nome.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-foreground truncate">
                          {ev.nome}
                        </h3>
                        <p className="text-xs text-muted-foreground font-mono truncate">
                          /agendar/{ev.slug}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          resumo.disponivel
                            ? "text-emerald-600 dark:text-emerald-400"
                            : resumo.motivo === "ENCERRADO"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {resumo.disponivel
                          ? "Aberto na LP"
                          : resumo.motivo === "ENCERRADO"
                          ? "Encerrado"
                          : resumo.motivo === "SEM_VAGAS"
                          ? "Sem vagas"
                          : "Fechado"}
                      </span>
                      <p className="text-[11px] font-mono tabular-nums text-muted-foreground">
                        {resumo.disponivel
                          ? `${resumo.vagasTotais} vagas · ${Number(ev.visitas || 0)} visitas`
                          : `${Number(ev.visitas || 0)} visitas`}
                      </p>
                    </div>
                  </div>

                  {/* Link + Ações Rápidas */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(ev.id_evento, eventFullUrl)}
                      className="px-3 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === ev.id_evento ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === ev.id_evento ? "Copiado" : "Copiar Link"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenQRCode(ev)}
                      className="px-3 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-orange-500" />
                      <span>QR Code PNG</span>
                    </button>

                    <a
                      href={eventPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-semibold flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                      <span>Abrir</span>
                    </a>

                    <a
                      href={waShare}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/20"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  {/* Controles de Estado Público */}
                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <label className="block text-[11px] font-bold uppercase text-muted-foreground">
                      Situação na Página Pública
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "PUBLICADO", label: "Publicada" },
                          { id: "PAUSADO", label: "Agenda Fechada" },
                          { id: "ENCERRADO", label: "Encerrada" },
                        ] as Array<{ id: AgendaEventStatus; label: string }>
                      ).map((opt) => {
                        const selected =
                          opt.id === "PUBLICADO"
                            ? draft.status === "PUBLICADO" && draft.agenda_publica_ativa
                            : draft.status === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateDraft(ev.id_evento, {
                                status: opt.id,
                                agenda_publica_ativa: opt.id === "PUBLICADO",
                                motivo_indisponivel:
                                  opt.id === "ENCERRADO"
                                    ? "ENCERRADO"
                                    : opt.id === "PAUSADO"
                                    ? "AGENDA_FECHADA"
                                    : draft.motivo_indisponivel,
                              })
                            }
                            className={cn(
                              "px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                              selected
                                ? "border-orange-500 bg-orange-500/15 text-orange-600 dark:text-orange-400"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {!(draft.status === "PUBLICADO" && draft.agenda_publica_ativa) && (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={draft.mensagem_indisponivel}
                          onChange={(e) =>
                            updateDraft(ev.id_evento, {
                              mensagem_indisponivel: e.target.value,
                            })
                          }
                          placeholder={getDefaultUnavailableMessage(draft.motivo_indisponivel)}
                          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs resize-y"
                        />
                      </div>
                    )}

                    <label className="flex items-center justify-between text-xs cursor-pointer pt-1">
                      <span className="text-muted-foreground">
                        Permitir Lista de Espera quando lotado ou fechado
                      </span>
                      <input
                        type="checkbox"
                        checked={draft.permitir_lista_espera}
                        onChange={(e) =>
                          updateDraft(ev.id_evento, {
                            permitir_lista_espera: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-border accent-orange-600"
                      />
                    </label>
                  </div>
                </div>

                {hasChanges && (
                  <div className="pt-2 border-t border-border flex justify-end">
                    <button
                      type="button"
                      disabled={savingId === ev.id_evento}
                      onClick={() => handleSavePublicConfig(ev)}
                      className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {savingId === ev.id_evento ? "Salvando..." : "Salvar Alterações"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
