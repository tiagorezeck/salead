import { cloudStore, type CloudDatabase } from "@/services/cloudStorageService";
import type {
  AgendamentoEntity,
  BloqueioEntity,
  CampoFormularioEntity,
  ConfigEntity,
  CrmOportunidadeEntity,
  EstagioCrm,
  EventoEntity,
  HistoricoCrmEntity,
  HorarioEntity,
  LeadEntity,
  MetaEntity,
  NotificacaoEntity,
  PerfilUsuario,
  RespostaEntity,
  SheetDatabase,
  TarefaEntity,
  UsuarioEntity,
} from "../types/database";
import { createCleanDatabase, storage } from "./storageService";
import { getDefaultPermissoesForPerfil } from "./authService";
import { toast } from "sonner";

/**
 * Bidirectional single-source-of-truth bridge between SALEAD's cloudStore
 * and Agenda Ativa's SheetDatabase.
 *
 * - All leads live inside SALEAD's `leads` collection (deduplicated by email / normalized WhatsApp).
 * - Origins are strictly preserved:
 *     - Direct Agenda Ativa: "Agenda Ativa · <Evento>" / "Agenda Ativa · Manual"
 *     - Via LP link: "LP → Agenda Ativa · <LP>"
 *     - Native SALEAD: original `source` unchanged
 * - Only leads belonging to Agenda Ativa CRM use `pipelineId: "agenda-ativa"`;
 *   all other SALEAD pipelines remain untouched.
 */

const CURRENT_USER_KEY = "agenda_ativa_current_user";

export const AGENDA_STAGE_TO_SALEAD: Record<EstagioCrm, string> = {
  ENTRADA: "1. Entrada",
  REUNIAO: "2. Reunião",
  FOLLOW_UP: "3. Follow-up / Stand By",
  STAND_BY: "3. Follow-up / Stand By",
  FOLLOW_UP_STAND_BY: "3. Follow-up / Stand By",
  GANHO: "4. Ganho",
  PERDIDO: "5. Perdido",
  CANCELADO: "6. Cancelado",
};

export const SALEAD_STAGE_TO_AGENDA: Record<string, EstagioCrm> = {
  "1. Entrada": "ENTRADA",
  "2. Reunião": "REUNIAO",
  "3. Follow-up / Stand By": "FOLLOW_UP_STAND_BY",
  "4. Ganho": "GANHO",
  "5. Perdido": "PERDIDO",
  "6. Cancelado": "CANCELADO",
};

function digits(val?: string): string {
  return String(val || "").replace(/\D/g, "");
}

function normEmail(val?: string): string {
  return String(val || "").trim().toLowerCase();
}

function roleToAgendaPerfil(role?: string): PerfilUsuario {
  const r = String(role || "").toLowerCase();
  if (r.includes("admin") || r.includes("head")) return "ADMIN";
  if (r.includes("leader") || r.includes("gestor")) return "GESTOR";
  if (r.includes("closer") || r.includes("seller") || r.includes("sdr") || r.includes("bdr") || r.includes("ldr")) {
    return "COMERCIAL";
  }
  return "ADMIN";
}

/**
 * Auto-syncs the currently authenticated SALEAD user into Agenda Ativa's
 * local session so the user never hits a redundant login screen inside SALEAD.
 */
export function syncSaleadUserToAgendaAtiva(): UsuarioEntity {
  let saleadUser: any = null;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("comet_local_session");
      if (raw) {
        const parsed = JSON.parse(raw);
        saleadUser = parsed?.user || parsed;
      }
    } catch {}
  }

  const state = cloudStore.getState();
  const matched =
    saleadUser?.email
      ? (state.users || []).find(
          (u: any) => String(u?.email || "").toLowerCase() === String(saleadUser.email).toLowerCase()
        )
      : null;

  const baseUser = matched || saleadUser;
  const perfil = roleToAgendaPerfil(baseUser?.role);
  const mapped: UsuarioEntity = {
    id_usuario: baseUser?.id || "USR-001",
    nome: baseUser?.name || baseUser?.email || "Administrador",
    email: baseUser?.email || "admin@salead.com",
    senha: "",
    cargo: baseUser?.role || "Admin Geral",
    departamento: "Comercial",
    perfil,
    permissoes: getDefaultPermissoesForPerfil(perfil),
    ativo: true,
    criado_em: baseUser?.createdAt || new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(mapped));
      window.dispatchEvent(new Event("auth_user_changed"));
    } catch {}
  }

  return mapped;
}

function mapSaleadToSheetDatabase(state: CloudDatabase): SheetDatabase {
  const clean = createCleanDatabase();

  const eventos: EventoEntity[] = (state.agendaEvents || []).map((ev: any) => ({
    ...ev,
    id_evento: ev.id_evento || `EVT-${Date.now()}`,
    nome: ev.nome || "Evento",
    slug: ev.slug || ev.id_evento || "evento",
    descricao: ev.descricao || "",
    local_evento: ev.local_evento || "Online",
    duracao_minutos: Number(ev.duracao_minutos) || 60,
    capacidade_padrao: Number(ev.capacidade_padrao) || 10,
    dias_semana: Array.isArray(ev.dias_semana) ? ev.dias_semana : ["SEG", "TER", "QUA", "QUI", "SEX"],
    dias_antecedencia_max: Number(ev.dias_antecedencia_max) || 30,
    status: ev.status || "PUBLICADO",
    mensagem_confirmacao: ev.mensagem_confirmacao || "Agendamento confirmado com sucesso!",
    permite_cancelamento: ev.permite_cancelamento !== false,
    horas_antecedencia_cancelamento: Number(ev.horas_antecedencia_cancelamento) || 2,
    criado_em: ev.criado_em || new Date().toISOString(),
    atualizado_em: ev.atualizado_em || ev.criado_em || new Date().toISOString(),
  }));

  const horarios: HorarioEntity[] = (state.agendaSchedules || []).map((h: any) => ({
    ...h,
    id_horario: h.id_horario,
    id_evento: h.id_evento,
    hora_inicio: h.hora_inicio || "09:00",
    hora_fim: h.hora_fim || "10:00",
    capacidade: Number(h.capacidade) || 10,
    dias_aplicaveis: Array.isArray(h.dias_aplicaveis) ? h.dias_aplicaveis : ["SEG", "TER", "QUA", "QUI", "SEX"],
    ativo: h.ativo !== false,
  }));

  const bloqueios: BloqueioEntity[] = (state.agendaBlocks || []).map((b: any) => ({ ...b }));

  const agendamentos: AgendamentoEntity[] = (state.agendaBookings || []).map((b: any) => ({
    id_agendamento: b.id_agendamento,
    protocolo: b.protocolo,
    id_evento: b.id_evento,
    id_lead: b.id_lead,
    data_agendamento: b.data_agendamento,
    hora_inicio: b.hora_inicio,
    hora_fim: b.hora_fim,
    status: b.status || "CONFIRMADO",
    tipo_atendimento: b.tipo_atendimento || "NORMAL",
    local: b.lead_local || b.local,
    aluno_ganhador: b.aluno_ganhador,
    fase_numero: b.fase_numero,
    motivo_cancelamento: b.motivo_cancelamento,
    cancelado_em: b.cancelado_em,
    criado_em: b.criado_em || new Date().toISOString(),
  }));

  const campos_formulario: CampoFormularioEntity[] = (state.agendaFormFields || []).map((f: any) => ({
    ...f,
    ativo: f.ativo !== false,
  }));

  const respostas: RespostaEntity[] = (state.agendaFormResponses || []).map((r: any) => ({
    id_resposta: r.id_resposta,
    id_agendamento: r.id_agendamento,
    id_lead: r.id_lead,
    id_campo: r.id_campo,
    valor: String(r.valor ?? ""),
    criado_em: r.criado_em || new Date().toISOString(),
  }));

  const metas: MetaEntity[] = (state.agendaGoals || []).map((m: any) => ({
    ...m,
  }));

  // Map ALL shared leads from SALEAD so both modules share the exact same database
  const bookingCountByLead = new Map<string, { count: number; lastDate: string; firstEventId: string }>();
  for (const ag of agendamentos) {
    if (!ag.id_lead) continue;
    const prev = bookingCountByLead.get(ag.id_lead);
    const dt = ag.data_agendamento || "";
    if (!prev) {
      bookingCountByLead.set(ag.id_lead, { count: 1, lastDate: dt, firstEventId: ag.id_evento });
    } else {
      bookingCountByLead.set(ag.id_lead, {
        count: prev.count + 1,
        lastDate: dt > prev.lastDate ? dt : prev.lastDate,
        firstEventId: prev.firstEventId || ag.id_evento,
      });
    }
  }

  const leads: LeadEntity[] = (state.leads || [])
    .filter((l: any) => l && l.id)
    .map((l: any) => {
      const stats = bookingCountByLead.get(l.id);
      const isExcluded = String(l.status || "").toLowerCase() === "excluido";
      const isCustomer =
        Boolean(l.isCustomer) ||
        l.classification === "Cliente" ||
        l.classification === "VIP" ||
        l.stage === "4. Ganho" ||
        l.stage === "Ganho";

      // Preserve origin label so users see whether lead came from LP, Agenda Ativa, or Manual
      const originLabel =
        l.metadata?.eventId ||
        stats?.firstEventId ||
        l.source ||
        l.landingPage ||
        "SALEAD";

      const obsParts: string[] = [];
      if (l.metadata?.notes) obsParts.push(String(l.metadata.notes));
      if (l.source && !obsParts.some((p) => p.includes(l.source))) {
        obsParts.unshift(`Origem: ${l.source}`);
      }

      return {
        id_lead: l.id,
        nome: l.name || "Sem nome",
        whatsapp: l.whatsapp || "",
        email: l.email || "",
        empresa: l.company || "",
        cargo: l.role || "",
        local: l.metadata?.leadLocal || l.metadata?.local || "",
        aluno_ganhador: l.metadata?.alunoGanhador || l.metadata?.aluno_ganhador || "",
        status_cliente: isCustomer ? "CLIENTE" : "LEAD",
        origem_primeiro_evento: l.metadata?.eventId || stats?.firstEventId || String(originLabel),
        total_agendamentos: stats?.count || (l.metadata?.bookingId ? 1 : 0),
        data_ultimo_agendamento: stats?.lastDate || l.metadata?.calendarEvent?.date || l.createdAt || "",
        responsavel_id: l.metadata?.responsavelId || "USR-001",
        observacoes: l.metadata?.agendaObservacoes ?? obsParts.join(" · "),
        excluido: isExcluded,
        excluido_em: l.metadata?.excluido_em,
        criado_em: l.createdAt || new Date().toISOString(),
        atualizado_em: l.dataMovimentacao || l.lastInteraction || l.createdAt || new Date().toISOString(),
      };
    });

  // Load persisted Agenda Ativa CRM cards and merge any leads already in pipeline "agenda-ativa"
  const rawCrm: CrmOportunidadeEntity[] = Array.isArray(state.agendaCrm) ? [...state.agendaCrm] : [];
  const crmByLead = new Set(rawCrm.map((c) => c.id_lead));

  for (const l of state.leads || []) {
    if (!l || !l.id) continue;
    const belongsToAgenda =
      l.pipelineId === "agenda-ativa" ||
      Boolean(l.metadata?.bookingId) ||
      Boolean(l.metadata?.originSystem === "agenda-ativa");
    if (!belongsToAgenda || crmByLead.has(l.id)) continue;

    const latestBooking = agendamentos.find((a) => a.id_lead === l.id);
    const ev = latestBooking ? eventos.find((e) => e.id_evento === latestBooking.id_evento) : undefined;
    const mappedStage: EstagioCrm =
      SALEAD_STAGE_TO_AGENDA[l.stage] ||
      (l.stage === "Ganho" ? "GANHO" : l.stage === "Perdido" ? "PERDIDO" : l.stage === "Cancelado" ? "CANCELADO" : "ENTRADA");

    rawCrm.push({
      id_oportunidade: l.metadata?.agendaCrmId || `CRM-${l.id}`,
      id_lead: l.id,
      id_agendamento_origem: latestBooking?.id_agendamento || l.metadata?.bookingId,
      titulo: ev?.nome || l.metadata?.eventName || l.name || "Oportunidade Agenda Ativa",
      produto_nome: ev?.produto_nome || l.metadata?.produtoNome,
      produto_valor_mensal: ev?.produto_valor_mensal,
      produto_parcelas: ev?.produto_parcelas,
      produto_matricula_isenta: ev?.produto_matricula_isenta,
      produto_matricula_valor: ev?.produto_matricula_valor,
      produto_outros_custos: ev?.produto_outros_custos,
      pagamento_ganho: l.metadata?.pagamentoGanho,
      estagio: mappedStage,
      sub_status: l.metadata?.agendaSubStatus,
      repick: Boolean(l.metadata?.repick),
      repick_fase: l.metadata?.repick_fase,
      motivo_followup: l.metadata?.motivoFollowup,
      motivo_standby: l.metadata?.motivoStandby,
      valor_estimado: Number(l.value) || Number(ev?.produto_valor) || 0,
      valor_fechado: mappedStage === "GANHO" ? Number(l.value) || undefined : undefined,
      responsavel_id: l.metadata?.responsavelId || "USR-001",
      motivo_perda: l.metadata?.motivoPerda,
      data_fechamento: l.wonAt,
      ordem_coluna: 0,
      criado_em: l.createdAt || new Date().toISOString(),
      atualizado_em: l.dataMovimentacao || l.createdAt || new Date().toISOString(),
    });
  }

  // Map SALEAD users + any extra Agenda Ativa users
  const existingAgendaUsers: UsuarioEntity[] = Array.isArray(state.agendaUsuarios)
    ? state.agendaUsuarios
    : [];
  const usuariosMap = new Map<string, UsuarioEntity>();
  for (const u of existingAgendaUsers) {
    if (u?.id_usuario) usuariosMap.set(u.id_usuario, u);
  }
  for (const su of state.users || []) {
    if (!su?.id) continue;
    if (!usuariosMap.has(su.id)) {
      const perfil = roleToAgendaPerfil(su.role);
      usuariosMap.set(su.id, {
        id_usuario: su.id,
        nome: su.name || su.email,
        email: su.email || "",
        senha: "",
        cargo: su.role || "Comercial",
        departamento: "Comercial",
        perfil,
        permissoes: getDefaultPermissoesForPerfil(perfil),
        ativo: String(su.status || "Ativo").toLowerCase() !== "inativo",
        criado_em: su.createdAt || new Date().toISOString(),
      });
    }
  }
  const usuarios = usuariosMap.size > 0 ? Array.from(usuariosMap.values()) : clean.usuarios;

  // Map company info into Agenda Ativa config
  let config: ConfigEntity[] =
    Array.isArray(state.agendaConfig) && state.agendaConfig.length > 0
      ? [...state.agendaConfig]
      : [...clean.config];

  if (state.company?.name) {
    const upsertCfg = (chave: string, valor: string, desc: string) => {
      const idx = config.findIndex((c) => c.chave === chave);
      if (idx >= 0) {
        if (!config[idx].valor) config[idx] = { ...config[idx], valor };
      } else {
        config.push({ chave, valor, descricao: desc });
      }
    };
    upsertCfg("EMPRESA_NOME", state.company.name, "Nome da empresa");
    if (state.company.whatsapp) upsertCfg("EMPRESA_WHATSAPP", state.company.whatsapp, "WhatsApp oficial");
    if (state.company.email) upsertCfg("EMPRESA_EMAIL", state.company.email, "E-mail oficial");
  }

  return {
    config,
    usuarios,
    eventos,
    horarios,
    bloqueios,
    agendamentos,
    leads,
    campos_formulario,
    respostas,
    crm: rawCrm,
    historico_crm: Array.isArray(state.agendaHistoricoCrm) ? state.agendaHistoricoCrm : [],
    tarefas: Array.isArray(state.agendaTarefas) ? state.agendaTarefas : [],
    logs: [],
    notificacoes: Array.isArray(state.agendaNotificacoes) ? state.agendaNotificacoes : [],
    notificacoes_arquivo: [],
    notificacoes_backups: [],
    metas,
  };
}

let isPushingFromBridge = false;

function pushAgendaAtivaToSalead(nextDb: SheetDatabase) {
  if (isPushingFromBridge) return;
  isPushingFromBridge = true;
  try {
    cloudStore.mutate((draft) => {
      draft.agendaEvents = nextDb.eventos || [];
      draft.agendaSchedules = nextDb.horarios || [];
      draft.agendaBlocks = nextDb.bloqueios || [];
      draft.agendaFormFields = nextDb.campos_formulario || [];
      draft.agendaFormResponses = nextDb.respostas || [];
      draft.agendaGoals = nextDb.metas || [];
      draft.agendaCrm = nextDb.crm || [];
      draft.agendaHistoricoCrm = nextDb.historico_crm || [];
      draft.agendaNotificacoes = nextDb.notificacoes || [];
      draft.agendaTarefas = nextDb.tarefas || [];
      draft.agendaConfig = nextDb.config || [];
      draft.agendaUsuarios = nextDb.usuarios || [];

      const eventMap = new Map<string, EventoEntity>();
      for (const ev of nextDb.eventos || []) {
        eventMap.set(ev.id_evento, ev);
      }

      const leadMap = new Map<string, LeadEntity>();
      for (const l of nextDb.leads || []) {
        leadMap.set(l.id_lead, l);
      }

      draft.agendaBookings = (nextDb.agendamentos || []).map((ag) => {
        const ev = eventMap.get(ag.id_evento);
        const ld = leadMap.get(ag.id_lead);
        return {
          ...ag,
          evento_nome: ev?.nome || "",
          lead_nome: ld?.nome || "",
          lead_whatsapp: ld?.whatsapp || "",
          lead_email: ld?.email || "",
          lead_local: ag.local || ld?.local || "",
          aluno_ganhador: ag.aluno_ganhador || ld?.aluno_ganhador || "",
          origem: (ag as any).origem || "CRM_MANUAL",
        };
      });

      // Merge leads into SALEAD's unified `leads` table (deduplicate by id / email / phone)
      const currentLeads: any[] = Array.isArray(draft.leads) ? [...draft.leads] : [];
      const crmByLead = new Map<string, CrmOportunidadeEntity>();
      for (const c of nextDb.crm || []) {
        crmByLead.set(c.id_lead, c);
      }
      const userMap = new Map<string, UsuarioEntity>();
      for (const u of nextDb.usuarios || []) {
        userMap.set(u.id_usuario, u);
      }

      for (const al of nextDb.leads || []) {
        const alEmail = normEmail(al.email);
        const alPhone = digits(al.whatsapp);

        let idx = currentLeads.findIndex((sl) => sl?.id === al.id_lead);
        if (idx < 0 && alEmail) {
          idx = currentLeads.findIndex((sl) => normEmail(sl?.email) === alEmail);
        }
        if (idx < 0 && alPhone.length >= 10) {
          idx = currentLeads.findIndex((sl) => {
            const sp = digits(sl?.whatsapp);
            return sp.length >= 10 && sp.slice(-9) === alPhone.slice(-9);
          });
        }

        const crmCard = crmByLead.get(al.id_lead);
        const ev =
          eventMap.get(al.origem_primeiro_evento) ||
          (() => {
            const ag = (nextDb.agendamentos || []).find((b) => b.id_lead === al.id_lead);
            return ag ? eventMap.get(ag.id_evento) : undefined;
          })();
        const ownerUser = userMap.get(crmCard?.responsavel_id || al.responsavel_id);
        const saleadStage = crmCard ? AGENDA_STAGE_TO_SALEAD[crmCard.estagio] || "1. Entrada" : undefined;

        if (idx >= 0) {
          const existing = currentLeads[idx];
          const isAgendaLead =
            existing.pipelineId === "agenda-ativa" ||
            existing.metadata?.originSystem === "agenda-ativa" ||
            Boolean(crmCard);

          currentLeads[idx] = {
            ...existing,
            name: al.nome || existing.name,
            email: al.email || existing.email,
            whatsapp: al.whatsapp || existing.whatsapp,
            company: al.empresa || existing.company,
            role: al.cargo || existing.role,
            status: al.excluido ? "Excluido" : existing.status === "Excluido" ? "Ativo" : existing.status || "Ativo",
            classification: al.status_cliente === "CLIENTE" ? "Cliente" : existing.classification || "Lead",
            isCustomer: al.status_cliente === "CLIENTE" || existing.isCustomer,
            // Preserve pipeline for non-Agenda leads; sync stage for Agenda Ativa funnel leads
            ...(existing.pipelineId === "agenda-ativa" && saleadStage
              ? { stage: saleadStage, wonAt: crmCard?.data_fechamento || existing.wonAt }
              : {}),
            value:
              crmCard && (crmCard.valor_fechado || crmCard.valor_estimado)
                ? Number(crmCard.valor_fechado || crmCard.valor_estimado)
                : existing.value,
            dataMovimentacao: al.atualizado_em || new Date().toISOString(),
            metadata: {
              ...(existing.metadata || {}),
              ...(isAgendaLead ? { originSystem: "agenda-ativa" } : {}),
              leadLocal: al.local || existing.metadata?.leadLocal,
              alunoGanhador: al.aluno_ganhador || existing.metadata?.alunoGanhador,
              agendaObservacoes: al.observacoes,
              responsavelId: al.responsavel_id,
              excluido_em: al.excluido_em,
              ...(ev ? { eventId: ev.id_evento, eventSlug: ev.slug, eventName: ev.nome } : {}),
              ...(crmCard
                ? {
                    agendaCrmId: crmCard.id_oportunidade,
                    agendaSubStatus: crmCard.sub_status,
                    repick: crmCard.repick,
                    repick_fase: crmCard.repick_fase,
                    motivoFollowup: crmCard.motivo_followup,
                    motivoStandby: crmCard.motivo_standby,
                    motivoPerda: crmCard.motivo_perda,
                    pagamentoGanho: crmCard.pagamento_ganho,
                  }
                : {}),
            },
          };
        } else {
          // Brand new lead created inside Agenda Ativa -> insert into shared SALEAD leads table!
          const originSource = ev
            ? `Agenda Ativa · ${ev.nome}`
            : "Agenda Ativa · Manual";

          currentLeads.unshift({
            id: al.id_lead,
            name: al.nome || "Sem nome",
            company: al.empresa || al.local || "",
            email: al.email || "",
            whatsapp: al.whatsapp || "",
            value: Number(crmCard?.valor_fechado || crmCard?.valor_estimado || ev?.produto_valor || 0),
            stage: saleadStage || "1. Entrada",
            pipelineId: "agenda-ativa",
            owner: ownerUser?.nome || "Administrador",
            source: originSource,
            captureType: "Manual",
            classification: al.status_cliente === "CLIENTE" ? "Cliente" : "Lead",
            temperature: "Morno",
            type: "Novo",
            strategy: "Nenhuma",
            decisionRole: "Decisor",
            minScore: "Nenhum",
            status: al.excluido ? "Excluido" : "Ativo",
            tags: ["agenda-ativa", ...(ev?.slug ? [ev.slug] : [])],
            score: 50,
            sla: "ok",
            role: al.cargo || "",
            lastInteraction: al.atualizado_em || new Date().toISOString(),
            createdAt: al.criado_em || new Date().toISOString(),
            dataMovimentacao: al.atualizado_em || new Date().toISOString(),
            activities: [
              {
                id: `act-aa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: "system",
                description: `Lead cadastrado via ${originSource}.`,
                timestamp: new Date().toISOString(),
              },
            ],
            isCustomer: al.status_cliente === "CLIENTE",
            metadata: {
              originSystem: "agenda-ativa",
              bookingChannel: "direct",
              leadLocal: al.local || "",
              alunoGanhador: al.aluno_ganhador || "",
              agendaObservacoes: al.observacoes || "",
              responsavelId: al.responsavel_id || "USR-001",
              ...(ev ? { eventId: ev.id_evento, eventSlug: ev.slug, eventName: ev.nome } : {}),
              ...(crmCard
                ? {
                    agendaCrmId: crmCard.id_oportunidade,
                    agendaSubStatus: crmCard.sub_status,
                    repick: crmCard.repick,
                    repick_fase: crmCard.repick_fase,
                    motivoFollowup: crmCard.motivo_followup,
                    motivoStandby: crmCard.motivo_standby,
                    motivoPerda: crmCard.motivo_perda,
                    pagamentoGanho: crmCard.pagamento_ganho,
                  }
                : {}),
            },
          });
        }
      }

      draft.leads = currentLeads;
    });

    // Also sync to Node server disk cache for zero-latency public booking pages
    cloudStore.syncAgendaToServer().catch(() => {});
  } finally {
    setTimeout(() => {
      isPushingFromBridge = false;
    }, 50);
  }
}

let bridgeUnsubscribe: (() => void) | null = null;
let bridgeHydratedOnce = false;

export function mountAgendaAtivaSaleadBridge(options: { readOnly: boolean }) {
  syncSaleadUserToAgendaAtiva();

  storage.setReadOnly(options.readOnly);
  storage.setOnReadOnlyBlocked(() => {
    toast.info("Modo leitura", {
      description: "Abra o módulo Agenda Ativa individual para fazer alterações.",
    });
  });

  storage.setExternalBridge(true, (nextDb) => {
    if (options.readOnly) return;
    pushAgendaAtivaToSalead(nextDb);
  });

  const hydrateNow = () => {
    if (isPushingFromBridge) return;
    const mapped = mapSaleadToSheetDatabase(cloudStore.getState());
    storage.hydrateFromExternal(mapped);
    bridgeHydratedOnce = true;
  };

  hydrateNow();

  // Also pull latest disk cache from /api/public/agenda once on mount if cloud isn't populated yet
  if (!bridgeHydratedOnce || (cloudStore.getState().agendaEvents || []).length === 0) {
    cloudStore
      .fetchPublicAgendaFromServer()
      .then((res) => {
        if (res && !isPushingFromBridge) {
          hydrateNow();
        }
      })
      .catch(() => {});
  }

  if (bridgeUnsubscribe) {
    bridgeUnsubscribe();
  }
  bridgeUnsubscribe = cloudStore.subscribe(() => {
    if (isPushingFromBridge) return;
    hydrateNow();
  });

  return () => {
    if (bridgeUnsubscribe) {
      bridgeUnsubscribe();
      bridgeUnsubscribe = null;
    }
  };
}

export function refreshAgendaAtivaFromSalead() {
  const mapped = mapSaleadToSheetDatabase(cloudStore.getState());
  storage.hydrateFromExternal(mapped);
}
