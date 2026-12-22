import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Calendar,
  CalendarDays,
  Clock,
  Plus,
  Trash2,
  Save,
  Package,
  ListChecks,
  Sparkles,
  Repeat,
  Copy,
  Globe,
  Lock,
  ArrowUp,
  ArrowDown,
  MapPin,
  AlertCircle,
  Image as ImageIcon,
  Tag,
} from "lucide-react";
import type {
  AgendaBlock,
  AgendaDateMode,
  AgendaEvent,
  AgendaEventCost,
  AgendaEventStatus,
  AgendaEventType,
  AgendaFormField,
  AgendaSchedule,
  AgendaUnavailableReason,
} from "@/types/agenda";
import {
  compressImageFileToDataUrl,
  DIAS_SEMANA_MAP,
  formatCurrencyBRL,
  formatDateBR,
  generateRandomCode,
  getDefaultUnavailableMessage,
  getWeekdayKey,
  normalizeTimeHHMM,
  slugifyText,
  WEEKDAY_OPTIONS,
} from "@/lib/agenda-engine";
import { FormBuilderEditor } from "@/components/agenda/FormBuilderView";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export type EventModalTab = "geral" | "disponibilidade" | "formulario" | "publico";

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventoToEdit?: AgendaEvent | null;
  initialTab?: EventModalTab;
  initialSchedules?: AgendaSchedule[];
  initialFields?: AgendaFormField[];
  blocks?: AgendaBlock[];
  products?: Array<{ id: string; name: string; salePrice?: number; installments?: number }>;
  onSave: (
    evento: AgendaEvent,
    horarios: AgendaSchedule[],
    campos: AgendaFormField[]
  ) => Promise<any>;
  onToggleBlock?: (
    idEvento: string,
    data: string,
    horaInicio: string,
    motivo?: string
  ) => Promise<any>;
}

function calcEndTime(startHHMM: string, durationMinutes: number): string {
  const [h, m] = startHHMM.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return "10:00";
  const total = h * 60 + m + (durationMinutes || 30);
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTwoWeeksLaterIso(): string {
  const dt = new Date(Date.now() + 14 * 86400000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  eventoToEdit,
  initialTab = "geral",
  initialSchedules = [],
  initialFields = [],
  blocks = [],
  products = [],
  onSave,
  onToggleBlock,
}) => {
  const [activeTab, setActiveTab] = useState<EventModalTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [formErro, setFormErro] = useState<string | null>(null);

  // Aba 1: Dados Gerais, Produto & Local
  const [eventId, setEventId] = useState("");
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [descricao, setDescricao] = useState("");
  const [tipoEvento, setTipoEvento] = useState<AgendaEventType>("ONLINE");
  const [localEvento, setLocalEvento] = useState("Reunião Online (Videochamada)");
  const [labelLocal, setLabelLocal] = useState("Bairro / Escola / Local");
  const [localOpcoes, setLocalOpcoes] = useState<string[]>([]);
  const [novaLocalOpcao, setNovaLocalOpcao] = useState("");
  const [imagemUrl, setImagemUrl] = useState("");
  const [imgBroken, setImgBroken] = useState(false);
  const [productId, setProductId] = useState("");
  const [produtoNome, setProdutoNome] = useState("");
  const [produtoValorMensal, setProdutoValorMensal] = useState("");
  const [produtoParcelas, setProdutoParcelas] = useState(1);
  const [matriculaIsenta, setMatriculaIsenta] = useState(false);
  const [matriculaValor, setMatriculaValor] = useState("");
  const [outrosCustos, setOutrosCustos] = useState<Array<{ id: string; nome: string; valor: string }>>([]);
  const [exibirProdutoPublico, setExibirProdutoPublico] = useState(true);
  const [duracaoMinutos, setDuracaoMinutos] = useState(30);
  const [intervaloMinutos, setIntervaloMinutos] = useState(15);
  const [capacidadePadrao, setCapacidadePadrao] = useState(1);
  const [diasAntecedenciaMax, setDiasAntecedenciaMax] = useState(30);
  const [status, setStatus] = useState<AgendaEventStatus>("PUBLICADO");
  const [permiteCancelamento, setPermiteCancelamento] = useState(true);
  const [horasCancelamento, setHorasCancelamento] = useState(4);
  const [mensagemConfirmacao, setMensagemConfirmacao] = useState(
    "Seu horário está confirmado! Nossa equipe entrará em contato pelo WhatsApp para enviar os detalhes."
  );

  // Aba 2: Disponibilidade, Modo de Datas & Horários por Dia
  const [modoDatas, setModoDatas] = useState<AgendaDateMode>("SEMANAL");
  const [datasEspecificas, setDatasEspecificas] = useState<string[]>([]);
  const [novaDataEspecifica, setNovaDataEspecifica] = useState(getTodayIso());
  const [dataInicio, setDataInicio] = useState(getTodayIso());
  const [dataFim, setDataFim] = useState(getTwoWeeksLaterIso());
  const [diasSemana, setDiasSemana] = useState<string[]>(["SEG", "TER", "QUA", "QUI", "SEX"]);
  const [schedules, setSchedules] = useState<AgendaSchedule[]>([]);
  const [diaFiltroHorario, setDiaFiltroHorario] = useState<string>("TODOS");
  const [newStart, setNewStart] = useState("09:00");
  const [newEnd, setNewEnd] = useState("09:30");
  const [newCap, setNewCap] = useState(1);
  const [diasNovoHorario, setDiasNovoHorario] = useState<string[]>([
    "SEG",
    "TER",
    "QUA",
    "QUI",
    "SEX",
  ]);
  const [bloqueioData, setBloqueioData] = useState(getTodayIso());
  const [bloqueioMotivo, setBloqueioMotivo] = useState("");

  // Aba 3: Formulário do Evento
  const [fields, setFields] = useState<AgendaFormField[]>([]);

  // Aba 4: Página Pública & Lista de Espera
  const [agendaPublicaAtiva, setAgendaPublicaAtiva] = useState(true);
  const [motivoIndisponivel, setMotivoIndisponivel] =
    useState<AgendaUnavailableReason>("AGENDA_FECHADA");
  const [permitirListaEspera, setPermitirListaEspera] = useState(true);
  const [mensagemIndisponivel, setMensagemIndisponivel] = useState("");

  const lastInitKeyRef = React.useRef<string>("");
  const slotsCustomizedRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      lastInitKeyRef.current = "";
      slotsCustomizedRef.current = false;
      return;
    }

    const initKey = eventoToEdit
      ? `edit:${eventoToEdit.id_evento}:${initialTab}`
      : `create:new:${initialTab}`;
    if (lastInitKeyRef.current === initKey) {
      return;
    }
    lastInitKeyRef.current = initKey;
    slotsCustomizedRef.current = Boolean(eventoToEdit);

    setActiveTab(initialTab || "geral");
    setFormErro(null);

    if (eventoToEdit) {
      const evDays =
        Array.isArray(eventoToEdit.dias_semana) && eventoToEdit.dias_semana.length > 0
          ? eventoToEdit.dias_semana
          : ["SEG", "TER", "QUA", "QUI", "SEX"];

      const resolvedMode: AgendaDateMode =
        eventoToEdit.modo_datas ||
        (eventoToEdit.recorrencia_ativa
          ? "TOTAL"
          : eventoToEdit.data_inicio && eventoToEdit.data_fim
          ? "PERIODO"
          : "RECORRENTE");

      setEventId(eventoToEdit.id_evento);
      setNome(eventoToEdit.nome);
      setSlug(eventoToEdit.slug);
      setSlugTouched(true);
      setDescricao(eventoToEdit.descricao || "");
      setTipoEvento(eventoToEdit.tipo_evento || "ONLINE");
      setLocalEvento(eventoToEdit.local_evento || "");
      setLabelLocal(eventoToEdit.label_local?.trim() || "Bairro / Escola / Local");
      setLocalOpcoes(
        Array.isArray(eventoToEdit.local_opcoes)
          ? eventoToEdit.local_opcoes.map((s) => String(s).trim()).filter(Boolean)
          : []
      );
      setNovaLocalOpcao("");
      setImagemUrl(eventoToEdit.imagem_url || "");
      setImgBroken(false);
      setProductId(eventoToEdit.product_id || "");
      const linkedProdEdit = eventoToEdit.product_id
        ? products.find((p) => p.id === eventoToEdit.product_id)
        : undefined;
      setProdutoNome(eventoToEdit.produto_nome || linkedProdEdit?.name || "");
      const editParcelas = Math.max(
        1,
        Math.floor(Number(eventoToEdit.produto_parcelas || linkedProdEdit?.installments) || 1)
      );
      setProdutoParcelas(editParcelas);
      const editMensal = Number(eventoToEdit.produto_valor_mensal) || 0;
      const editMatVal = Number(eventoToEdit.produto_matricula_valor) || 0;
      const editIsento = Boolean(eventoToEdit.produto_matricula_isenta);
      setMatriculaIsenta(editIsento);
      setMatriculaValor(editIsento || editMatVal <= 0 ? "" : String(editMatVal));
      const editCustos = Array.isArray(eventoToEdit.produto_outros_custos)
        ? eventoToEdit.produto_outros_custos
        : [];
      setOutrosCustos(
        editCustos.map((c, idx) => ({
          id: c.id || `CST-${idx + 1}`,
          nome: c.nome || "",
          valor: Number(c.valor) > 0 ? String(c.valor) : "",
        }))
      );
      if (editMensal > 0) {
        setProdutoValorMensal(String(editMensal));
      } else {
        const legacyTotal = Number(eventoToEdit.produto_valor || linkedProdEdit?.salePrice) || 0;
        const sumCustos = editCustos.reduce((acc, c) => acc + (Number(c.valor) || 0), 0);
        const rest = Math.max(0, legacyTotal - (editIsento ? 0 : editMatVal) - sumCustos);
        const fallbackPer = editParcelas > 1 ? Number((rest / editParcelas).toFixed(2)) : rest;
        setProdutoValorMensal(fallbackPer > 0 ? String(fallbackPer) : "");
      }
      setExibirProdutoPublico(eventoToEdit.exibir_produto_publico !== false);
      setDuracaoMinutos(Number(eventoToEdit.duracao_minutos || 30));
      setIntervaloMinutos(
        eventoToEdit.intervalo_minutos !== undefined
          ? Number(eventoToEdit.intervalo_minutos)
          : 15
      );
      setCapacidadePadrao(Number(eventoToEdit.capacidade_padrao || 1));
      setDiasAntecedenciaMax(Number(eventoToEdit.dias_antecedencia_max || 30));
      setDiasSemana(evDays);
      setDiasNovoHorario(evDays);
      setDiaFiltroHorario("TODOS");
      setModoDatas(resolvedMode);
      setDatasEspecificas(
        Array.isArray(eventoToEdit.datas_especificas)
          ? [...eventoToEdit.datas_especificas].sort()
          : []
      );
      setNovaDataEspecifica(getTodayIso());
      setDataInicio(eventoToEdit.data_inicio || getTodayIso());
      setDataFim(eventoToEdit.data_fim || getTwoWeeksLaterIso());
      setStatus(eventoToEdit.status || "PUBLICADO");
      setAgendaPublicaAtiva(eventoToEdit.agenda_publica_ativa !== false);
      setMotivoIndisponivel(
        eventoToEdit.motivo_indisponivel ||
          (eventoToEdit.status === "ENCERRADO" ? "ENCERRADO" : "AGENDA_FECHADA")
      );
      setPermitirListaEspera(eventoToEdit.permitir_lista_espera !== false);
      setPermiteCancelamento(eventoToEdit.permite_cancelamento !== false);
      setHorasCancelamento(Number(eventoToEdit.horas_antecedencia_cancelamento || 4));
      setMensagemConfirmacao(
        eventoToEdit.mensagem_confirmacao ||
          "Seu horário está confirmado! Nossa equipe entrará em contato pelo WhatsApp."
      );
      setMensagemIndisponivel(eventoToEdit.mensagem_indisponivel || "");
      setSchedules(
        initialSchedules.map((s) => ({
          ...s,
          dias_aplicaveis:
            Array.isArray(s.dias_aplicaveis) && s.dias_aplicaveis.length > 0
              ? [...s.dias_aplicaveis]
              : [...evDays],
        }))
      );
      setFields(initialFields.map((f) => ({ ...f, opcoes: f.opcoes ? [...f.opcoes] : undefined })));
      setNewStart("09:00");
      setNewCap(Number(eventoToEdit.capacidade_padrao || 1));
      setNewEnd(calcEndTime("09:00", Number(eventoToEdit.duracao_minutos || 30)));
      setBloqueioData(getTodayIso());
      setBloqueioMotivo("");
    } else {
      const freshId = `EVT-${generateRandomCode(5)}`;
      const defaultDays = ["SEG", "TER", "QUA", "QUI", "SEX"];
      setEventId(freshId);
      setNome("");
      setSlug("");
      setSlugTouched(false);
      setDescricao("");
      setTipoEvento("ONLINE");
      setLocalEvento("Reunião Online (Google Meet / WhatsApp)");
      setLabelLocal("Bairro / Escola / Local");
      setLocalOpcoes([]);
      setNovaLocalOpcao("");
      setImagemUrl("");
      setImgBroken(false);
      setProductId("");
      setProdutoNome("");
      setProdutoValorMensal("");
      setProdutoParcelas(1);
      setMatriculaIsenta(false);
      setMatriculaValor("");
      setOutrosCustos([]);
      setExibirProdutoPublico(true);
      setDuracaoMinutos(30);
      setIntervaloMinutos(15);
      setCapacidadePadrao(1);
      setDiasAntecedenciaMax(30);
      setDiasSemana(defaultDays);
      setDiasNovoHorario(defaultDays);
      setDiaFiltroHorario("TODOS");
      setModoDatas("RECORRENTE");
      setDatasEspecificas([]);
      setNovaDataEspecifica(getTodayIso());
      setDataInicio(getTodayIso());
      setDataFim(getTwoWeeksLaterIso());
      setStatus("PUBLICADO");
      setAgendaPublicaAtiva(true);
      setMotivoIndisponivel("AGENDA_FECHADA");
      setPermitirListaEspera(true);
      setPermiteCancelamento(true);
      setHorasCancelamento(4);
      setMensagemConfirmacao(
        "Seu horário está confirmado! Nossa equipe entrará em contato pelo WhatsApp para enviar os detalhes."
      );
      setMensagemIndisponivel("");
      setSchedules([
        {
          id_horario: `SCH-${generateRandomCode(5)}`,
          id_evento: freshId,
          hora_inicio: "09:00",
          hora_fim: "09:30",
          capacidade: 1,
          dias_aplicaveis: [...defaultDays],
          ativo: true,
        },
        {
          id_horario: `SCH-${generateRandomCode(5)}`,
          id_evento: freshId,
          hora_inicio: "10:00",
          hora_fim: "10:30",
          capacidade: 1,
          dias_aplicaveis: [...defaultDays],
          ativo: true,
        },
        {
          id_horario: `SCH-${generateRandomCode(5)}`,
          id_evento: freshId,
          hora_inicio: "14:00",
          hora_fim: "14:30",
          capacidade: 1,
          dias_aplicaveis: [...defaultDays],
          ativo: true,
        },
        {
          id_horario: `SCH-${generateRandomCode(5)}`,
          id_evento: freshId,
          hora_inicio: "16:00",
          hora_fim: "16:30",
          capacidade: 1,
          dias_aplicaveis: [...defaultDays],
          ativo: true,
        },
      ]);
      setFields([]);
      setNewStart("09:00");
      setNewEnd("09:30");
      setNewCap(1);
      setBloqueioData(getTodayIso());
      setBloqueioMotivo("");
    }
  }, [isOpen, eventoToEdit, initialTab, initialSchedules, initialFields]);

  const diasVisiveisAgenda = useMemo(() => {
    if (modoDatas === "DATAS_ESPECIFICAS") {
      const diasPresentes = Array.from(
        new Set(datasEspecificas.map((iso) => getWeekdayKey(iso)))
      );
      if (diasPresentes.length > 0) {
        return WEEKDAY_OPTIONS.filter((d) => diasPresentes.includes(d.id));
      }
      return WEEKDAY_OPTIONS;
    }
    return WEEKDAY_OPTIONS.filter((d) => diasSemana.includes(d.id));
  }, [modoDatas, datasEspecificas, diasSemana]);

  const horariosExibidos = useMemo(() => {
    const sorted = [...schedules].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
    if (diaFiltroHorario === "TODOS") return sorted;
    return sorted.filter((h) => (h.dias_aplicaveis || []).includes(diaFiltroHorario));
  }, [schedules, diaFiltroHorario]);

  const bloqueiosDoEvento = useMemo(() => {
    if (!eventoToEdit) return [];
    return blocks.filter((b) => b.id_evento === eventoToEdit.id_evento);
  }, [blocks, eventoToEdit]);

  const valorMensalNum = Math.max(0, Number(String(produtoValorMensal).replace(",", ".")) || 0);
  const parcelasNum = Math.max(1, Math.floor(Number(produtoParcelas) || 1));
  const parcelasTotalCalculado = Number((valorMensalNum * parcelasNum).toFixed(2));
  const matriculaValorNum = matriculaIsenta
    ? 0
    : Number(Math.max(0, Number(String(matriculaValor).replace(",", ".")) || 0).toFixed(2));
  const outrosCustosNormalizados: AgendaEventCost[] = outrosCustos
    .map((c) => ({
      id: c.id,
      nome: c.nome.trim(),
      valor: Number(Math.max(0, Number(String(c.valor).replace(",", ".")) || 0).toFixed(2)),
    }))
    .filter((c) => c.nome.length > 0 || c.valor > 0);
  const outrosCustosTotalCalculado = Number(
    outrosCustosNormalizados.reduce((acc, c) => acc + c.valor, 0).toFixed(2)
  );
  const valorTotalCalculado = Number(
    (matriculaValorNum + parcelasTotalCalculado + outrosCustosTotalCalculado).toFixed(2)
  );

  const handleAdicionarOutroCusto = (nomeSugerido: string = "") => {
    setOutrosCustos((prev) => [
      ...prev,
      { id: `CST-${generateRandomCode(4)}`, nome: nomeSugerido, valor: "" },
    ]);
  };

  const handleAtualizarOutroCusto = (id: string, campo: "nome" | "valor", val: string) => {
    setOutrosCustos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [campo]: val } : item))
    );
  };

  const handleRemoverOutroCusto = (id: string) => {
    setOutrosCustos((prev) => prev.filter((item) => item.id !== id));
  };

  if (!isOpen) return null;

  // Handlers de opções de local
  const handleAddLocalOpcao = () => {
    const raw = novaLocalOpcao.trim();
    if (!raw) return;
    const novosItens = raw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (novosItens.length === 0) return;

    setLocalOpcoes((prev) => {
      const existingLower = new Set(prev.map((item) => item.toLowerCase()));
      const next = [...prev];
      for (const item of novosItens) {
        if (!existingLower.has(item.toLowerCase())) {
          existingLower.add(item.toLowerCase());
          next.push(item);
        }
      }
      return next;
    });
    setNovaLocalOpcao("");
  };

  const handleRemoveLocalOpcao = (index: number) => {
    setLocalOpcoes((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMoveLocalOpcao = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= localOpcoes.length) return;
    setLocalOpcoes((prev) => {
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  // Handlers Aba 2 (Dias da semana e Horários por dia)
  const applyDiasAtivosPreset = (novosDias: string[]) => {
    setDiasSemana(novosDias);
    if (diaFiltroHorario !== "TODOS" && !novosDias.includes(diaFiltroHorario)) {
      setDiaFiltroHorario("TODOS");
    }
    setDiasNovoHorario(novosDias);
    setSchedules((prev) =>
      prev.map((h) => ({
        ...h,
        dias_aplicaveis: (h.dias_aplicaveis || []).filter((d) => novosDias.includes(d)),
      }))
    );
    setFormErro(null);
  };

  const toggleWeekday = (dayId: string) => {
    const isRemoving = diasSemana.includes(dayId);
    const nextDays = isRemoving
      ? diasSemana.filter((d) => d !== dayId)
      : [...diasSemana, dayId];
    setDiasSemana(nextDays);

    if (isRemoving) {
      if (diaFiltroHorario === dayId) setDiaFiltroHorario("TODOS");
      setDiasNovoHorario((prev) => prev.filter((d) => d !== dayId));
      setSchedules((prev) =>
        prev.map((h) => ({
          ...h,
          dias_aplicaveis: (h.dias_aplicaveis || []).filter((d) => d !== dayId),
        }))
      );
    } else {
      setDiasNovoHorario((prev) => (prev.includes(dayId) ? prev : [...prev, dayId]));
    }
    setFormErro(null);
  };

  const handleSelectDiaFiltro = (dia: string) => {
    setDiaFiltroHorario(dia);
    if (dia === "TODOS") {
      setDiasNovoHorario(
        modoDatas === "DATAS_ESPECIFICAS"
          ? WEEKDAY_OPTIONS.map((d) => d.id)
          : [...diasSemana]
      );
    } else {
      setDiasNovoHorario([dia]);
      if (modoDatas !== "DATAS_ESPECIFICAS" && !diasSemana.includes(dia)) {
        setDiasSemana((prev) => [...prev, dia]);
      }
    }
  };

  const handleAddDataEspecifica = () => {
    if (!novaDataEspecifica) return;
    if (!datasEspecificas.includes(novaDataEspecifica)) {
      setDatasEspecificas([...datasEspecificas, novaDataEspecifica].sort());
    }
    setFormErro(null);
  };

  const handleRemoveDataEspecifica = (iso: string) => {
    setDatasEspecificas((prev) => prev.filter((d) => d !== iso));
  };

  const toggleDiaNovoHorario = (dia: string) => {
    setDiasNovoHorario((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    );
  };

  const handleAddSlot = () => {
    setFormErro(null);
    if (!newStart || !newEnd) {
      toast.error("Informe início e fim do horário.");
      return;
    }
    if (newEnd <= newStart) {
      toast.error("O horário final precisa ser maior que o horário inicial.");
      return;
    }

    const diasParaAdicionar =
      diasNovoHorario.length > 0
        ? [...diasNovoHorario]
        : diaFiltroHorario !== "TODOS"
        ? [diaFiltroHorario]
        : modoDatas === "DATAS_ESPECIFICAS"
        ? WEEKDAY_OPTIONS.map((d) => d.id)
        : [...diasSemana];

    if (diasParaAdicionar.length === 0) {
      toast.error("Selecione pelo menos 1 dia da semana para este horário.");
      return;
    }

    if (modoDatas !== "DATAS_ESPECIFICAS") {
      const missingDays = diasParaAdicionar.filter((d) => !diasSemana.includes(d));
      if (missingDays.length > 0) {
        setDiasSemana((prev) => [...prev, ...missingDays]);
      }
    }

    slotsCustomizedRef.current = true;
    setSchedules((prev) =>
      [
        ...prev,
        {
          id_horario: `SCH-${generateRandomCode(5)}`,
          id_evento: eventId,
          hora_inicio: newStart,
          hora_fim: newEnd,
          capacidade: Math.max(1, Number(newCap) || 1),
          dias_aplicaveis: diasParaAdicionar,
          ativo: true,
        },
      ].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
    );
  };

  const handleGenerateCommercialGrid = () => {
    const hours = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"];
    const targetDays =
      diaFiltroHorario !== "TODOS"
        ? [diaFiltroHorario]
        : diasSemana.length > 0
        ? diasSemana
        : WEEKDAY_OPTIONS.map((d) => d.id);

    slotsCustomizedRef.current = true;
    const next: AgendaSchedule[] = hours.map((h) => ({
      id_horario: `SCH-${generateRandomCode(5)}`,
      id_evento: eventId,
      hora_inicio: h,
      hora_fim: calcEndTime(h, duracaoMinutos),
      capacidade: Math.max(1, Number(capacidadePadrao) || 1),
      dias_aplicaveis: [...targetDays],
      ativo: true,
    }));
    setSchedules(next);
    toast.success("Grade comercial gerada!");
  };

  const handleToggleDiaSlot = (idHorario: string, dia: string) => {
    slotsCustomizedRef.current = true;
    setSchedules((prev) =>
      prev.map((h) => {
        if (h.id_horario !== idHorario) return h;
        const currentDays = Array.isArray(h.dias_aplicaveis) ? h.dias_aplicaveis : [];
        const exists = currentDays.includes(dia);
        const next = exists ? currentDays.filter((d) => d !== dia) : [...currentDays, dia];
        return { ...h, dias_aplicaveis: next };
      })
    );
    if (modoDatas !== "DATAS_ESPECIFICAS" && !diasSemana.includes(dia)) {
      setDiasSemana((prev) => [...prev, dia]);
    }
  };

  const handleUpdateSlotField = (
    idHorario: string,
    field: "hora_inicio" | "hora_fim" | "capacidade",
    value: string | number
  ) => {
    slotsCustomizedRef.current = true;
    setSchedules((prev) =>
      prev.map((h) => {
        if (h.id_horario !== idHorario) return h;
        if (field === "capacidade") {
          return { ...h, capacidade: Math.max(1, Number(value) || 1) };
        }
        return { ...h, [field]: String(value) };
      })
    );
  };

  const handleRemoveSlot = (idHorario: string) => {
    slotsCustomizedRef.current = true;
    if (diaFiltroHorario !== "TODOS") {
      const alvo = schedules.find((h) => h.id_horario === idHorario);
      if (alvo && (alvo.dias_aplicaveis || []).length > 1) {
        setSchedules((prev) =>
          prev.map((h) =>
            h.id_horario === idHorario
              ? {
                  ...h,
                  dias_aplicaveis: (h.dias_aplicaveis || []).filter(
                    (d) => d !== diaFiltroHorario
                  ),
                }
              : h
          )
        );
        return;
      }
    }
    setSchedules((prev) => prev.filter((s) => s.id_horario !== idHorario));
  };

  const handleCopiarHorariosParaOutrosDias = (diaOrigem: string) => {
    const destinos = (
      modoDatas === "DATAS_ESPECIFICAS" ? WEEKDAY_OPTIONS.map((d) => d.id) : diasSemana
    ).filter((d) => d !== diaOrigem);
    if (destinos.length === 0) {
      toast.info("Selecione outros dias da semana antes de copiar.");
      return;
    }

    slotsCustomizedRef.current = true;
    setSchedules((prev) =>
      prev.map((h) => {
        if (!(h.dias_aplicaveis || []).includes(diaOrigem)) return h;
        const merged = Array.from(new Set([...(h.dias_aplicaveis || []), ...destinos]));
        return { ...h, dias_aplicaveis: merged };
      })
    );
    toast.success(`Horários de ${DIAS_SEMANA_MAP[diaOrigem] || diaOrigem} copiados!`);
  };

  const handleToggleBloqueioData = async (horaInicio: string) => {
    if (!eventoToEdit || !bloqueioData || !onToggleBlock) return;
    await onToggleBlock(
      eventoToEdit.id_evento,
      bloqueioData,
      horaInicio,
      bloqueioMotivo.trim() || "Bloqueio administrativo"
    );
    setBloqueioMotivo("");
    toast.success("Bloqueio atualizado.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErro(null);

    if (!nome.trim()) {
      setActiveTab("geral");
      setFormErro("Informe o nome do evento.");
      toast.error("Informe o nome do evento.");
      return;
    }

    const isDatasEspecificas = modoDatas === "DATAS_ESPECIFICAS";
    if (isDatasEspecificas && datasEspecificas.length === 0) {
      setActiveTab("disponibilidade");
      setFormErro("Adicione pelo menos uma data específica no calendário.");
      toast.error("Adicione pelo menos uma data específica.");
      return;
    }

    if (!isDatasEspecificas && diasSemana.length === 0) {
      setActiveTab("disponibilidade");
      setFormErro("Selecione pelo menos um dia da semana.");
      toast.error("Selecione pelo menos um dia da semana.");
      return;
    }

    if (modoDatas === "PERIODO" && dataFim < dataInicio) {
      setActiveTab("disponibilidade");
      setFormErro("A data final precisa ser igual ou posterior à data inicial.");
      toast.error("A data final deve ser igual ou maior que a inicial.");
      return;
    }

    const activeSchedules = schedules.filter((s) => s.ativo !== false);
    if (activeSchedules.length === 0) {
      setActiveTab("disponibilidade");
      setFormErro("Adicione pelo menos 1 horário ativo na grade.");
      toast.error("Adicione pelo menos 1 horário ativo na grade.");
      return;
    }

    for (const s of activeSchedules) {
      const hi = normalizeTimeHHMM(s.hora_inicio) || s.hora_inicio;
      const hf = normalizeTimeHHMM(s.hora_fim) || s.hora_fim;
      if (!hi || !hf || hf <= hi) {
        setActiveTab("disponibilidade");
        setFormErro(`Horário inválido (${hi || "--"} às ${hf || "--"}). O horário final deve ser maior que o inicial.`);
        toast.error("Corrija os horários inválidos.");
        return;
      }
    }

    const validSchedules = schedules
      .map((s) => ({
        ...s,
        id_evento: eventId,
        hora_inicio: normalizeTimeHHMM(s.hora_inicio) || s.hora_inicio,
        hora_fim: normalizeTimeHHMM(s.hora_fim) || s.hora_fim,
        dias_aplicaveis: Array.isArray(s.dias_aplicaveis) ? s.dias_aplicaveis : [],
      }))
      .filter((s) => s.dias_aplicaveis.length > 0);

    if (validSchedules.length === 0) {
      setActiveTab("disponibilidade");
      setFormErro("Vincule os horários a pelo menos um dia da semana.");
      toast.error("Vincule os horários a pelo menos um dia da semana.");
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanedSlug = slugifyText(slug || nome);

    const payload: AgendaEvent = {
      id_evento: eventId,
      nome: nome.trim(),
      slug: cleanedSlug,
      descricao: descricao.trim(),
      local_evento: localEvento.trim() || "Online",
      tipo_evento: tipoEvento,
      duracao_minutos: Math.max(5, Number(duracaoMinutos) || 30),
      intervalo_minutos: Math.max(0, Number(intervaloMinutos) || 0),
      capacidade_padrao: Math.max(1, Number(capacidadePadrao) || 1),
      modo_datas: modoDatas,
      recorrencia_ativa:
        modoDatas === "SEMANAL" ||
        modoDatas === "MENSAL" ||
        modoDatas === "TOTAL" ||
        modoDatas === "RECORRENTE",
      data_inicio: !isDatasEspecificas ? dataInicio : undefined,
      data_fim: modoDatas === "PERIODO" ? dataFim : undefined,
      datas_especificas: isDatasEspecificas ? [...datasEspecificas].sort() : undefined,
      dias_semana: isDatasEspecificas
        ? Array.from(new Set(datasEspecificas.map((iso) => getWeekdayKey(iso))))
        : diasSemana,
      dias_antecedencia_max:
        modoDatas === "TOTAL"
          ? 365
          : modoDatas === "MENSAL"
          ? 31
          : Math.max(1, Number(diasAntecedenciaMax) || 30),
      imagem_url: imagemUrl.trim() || undefined,
      product_id: productId || undefined,
      produto_nome: produtoNome.trim() || undefined,
      produto_valor_mensal: valorMensalNum,
      produto_parcelas: parcelasNum,
      produto_matricula_isenta: matriculaIsenta || matriculaValorNum <= 0,
      produto_matricula_valor: matriculaIsenta ? 0 : matriculaValorNum,
      produto_outros_custos: outrosCustosNormalizados,
      produto_valor: valorTotalCalculado,
      exibir_produto_publico: exibirProdutoPublico,
      label_local: labelLocal.trim() || undefined,
      local_opcoes: localOpcoes.length > 0 ? localOpcoes : undefined,
      solicitar_local: true,
      status,
      agenda_publica_ativa: agendaPublicaAtiva,
      motivo_indisponivel: motivoIndisponivel,
      mensagem_indisponivel: mensagemIndisponivel.trim() || undefined,
      permitir_lista_espera: permitirListaEspera,
      mensagem_confirmacao: mensagemConfirmacao.trim(),
      permite_cancelamento: permiteCancelamento,
      horas_antecedencia_cancelamento: Math.max(0, Number(horasCancelamento) || 0),
      visitas: eventoToEdit?.visitas || 0,
      criado_em: eventoToEdit?.criado_em || nowIso,
      atualizado_em: nowIso,
    };

    setSaving(true);
    try {
      await Promise.resolve(onSave(payload, validSchedules, fields));
      toast.success(
        eventoToEdit ? "Evento atualizado com sucesso!" : "Evento criado e publicado na agenda!"
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar evento.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4 bg-muted/30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl border border-primary/20 bg-primary/10 text-primary grid place-items-center shrink-0">
              <Calendar className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Configuração de Evento de Agendamento
              </div>
              <h3 className="text-base font-bold text-foreground truncate">
                {eventoToEdit ? eventoToEdit.nome : "Novo Evento Agendável"}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Abas */}
        <div className="px-6 pt-2 border-b border-border flex items-center gap-1 overflow-x-auto bg-muted/10 shrink-0">
          {[
            { id: "geral" as const, label: "1. Dados do Evento", icon: Calendar },
            {
              id: "disponibilidade" as const,
              label: `2. Disponibilidade & Horários (${schedules.length})`,
              icon: Clock,
            },
            {
              id: "formulario" as const,
              label: `3. Formulário (${fields.length})`,
              icon: ListChecks,
            },
            { id: "publico" as const, label: "4. Página Pública", icon: Globe },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0",
                  activeTab === tab.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 flex-1 overflow-y-auto space-y-5">
            {/* =============================================================== */}
            {/* ABA 1: DADOS GERAIS, PRODUTO, LOCAL & CONFIRMAÇÃO               */}
            {/* =============================================================== */}
            {activeTab === "geral" && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Nome do Evento *
                    </label>
                    <input
                      type="text"
                      required
                      value={nome}
                      onChange={(e) => {
                        setNome(e.target.value);
                        if (!slugTouched) setSlug(slugifyText(e.target.value));
                      }}
                      placeholder="Ex: Sessão Estratégica High-Ticket"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Slug Público (/agendar/...)
                    </label>
                    <div className="flex items-center rounded-lg border border-border bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/20">
                      <span className="px-2.5 text-xs text-muted-foreground font-mono bg-muted/40 py-2 border-r border-border">
                        /agendar/
                      </span>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setSlug(slugifyText(e.target.value));
                        }}
                        placeholder="sessao-estrategica"
                        className="w-full px-3 py-2 bg-transparent text-sm font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">
                    Descrição (exibida para o visitante na página pública)
                  </label>
                  <textarea
                    rows={6}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Explique o objetivo deste atendimento, tópicos abordados e orientações aos participantes..."
                    className="w-full min-h-[156px] rounded-lg border border-border bg-background px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y leading-relaxed"
                  />
                </div>

                {/* Logo / Imagem do Evento (URL ou Upload comprimido) */}
                <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-2.5">
                  <label className="block text-xs font-semibold text-foreground">
                    Logo / Imagem do Evento (fica à frente do nome na página pública)
                  </label>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    {imagemUrl && !imgBroken ? (
                      <div className="relative group shrink-0">
                        <img
                          src={imagemUrl}
                          alt="Logo do Evento"
                          referrerPolicy="no-referrer"
                          onError={() => setImgBroken(true)}
                          className="w-14 h-14 rounded-xl object-cover border border-border shadow-xs bg-background"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setImagemUrl("");
                            setImgBroken(false);
                          }}
                          className="absolute -top-1.5 -right-1.5 p-1 bg-rose-600 hover:bg-rose-500 text-white rounded-full shadow-xs cursor-pointer"
                          title="Remover imagem"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-14 h-14 rounded-xl border border-dashed border-border flex flex-col items-center justify-center text-muted-foreground shrink-0 bg-background">
                        <ImageIcon className="w-5 h-5 opacity-60" />
                        <span className="text-[9px] mt-0.5">{imgBroken ? "URL inválida" : "Sem logo"}</span>
                      </div>
                    )}
                    <div className="flex-1 w-full space-y-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={imagemUrl}
                          onChange={(e) => {
                            setImagemUrl(e.target.value);
                            setImgBroken(false);
                          }}
                          placeholder="Cole a URL da imagem (https://...) ou escolha um arquivo..."
                          className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                        <label className="px-3 py-2 rounded-lg border border-border bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold cursor-pointer shrink-0 transition-colors">
                          <span>Escolher Arquivo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              try {
                                const compressed = await compressImageFileToDataUrl(file, 256, 0.82);
                                setImagemUrl(compressed);
                                setImgBroken(false);
                                toast.success("Imagem carregada!");
                              } catch (err: any) {
                                toast.error(err?.message || "Erro ao processar a imagem.");
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Modalidade
                    </label>
                    <select
                      value={tipoEvento}
                      onChange={(e) => setTipoEvento(e.target.value as AgendaEventType)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium"
                    >
                      <option value="ONLINE">Online (Meet / Zoom / WhatsApp)</option>
                      <option value="PRESENCIAL">Presencial</option>
                      <option value="HIBRIDO">Híbrido (Online ou Presencial)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Local / Link de Atendimento
                    </label>
                    <input
                      type="text"
                      value={localEvento}
                      onChange={(e) => setLocalEvento(e.target.value)}
                      placeholder="Ex: Google Meet ou Endereço"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                      <Package className="h-3 w-3 text-primary" /> Produto Salead (Opcional)
                    </label>
                    <select
                      value={productId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setProductId(nextId);
                        if (nextId) {
                          const found = products.find((p) => p.id === nextId);
                          if (found) {
                            if (!produtoNome.trim()) setProdutoNome(found.name);
                            const inst = Math.max(1, Math.floor(Number(found.installments) || 1));
                            if (found.installments && produtoParcelas === 1) {
                              setProdutoParcelas(inst);
                            }
                            if (!produtoValorMensal && Number(found.salePrice || 0) > 0) {
                              const per = Number((Number(found.salePrice) / inst).toFixed(2));
                              setProdutoValorMensal(String(per));
                            }
                          }
                        }
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                    >
                      <option value="">Sem vínculo direto</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Produto, Parcelamento & Custos (CRM) */}
                <div className="space-y-3.5 p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-emerald-500" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Produto, Parcelamento &amp; Valor Final (CRM)
                      </h4>
                    </div>
                    {valorTotalCalculado > 0 && (
                      <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        Total: {formatCurrencyBRL(valorTotalCalculado)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5 space-y-1">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Produto / Serviço Atrelado
                      </label>
                      <input
                        type="text"
                        value={produtoNome}
                        onChange={(e) => setProdutoNome(e.target.value)}
                        placeholder="Ex: Mentoria Comercial 90 Dias"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Valor Mensal / Parcela (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={produtoValorMensal}
                        onChange={(e) => setProdutoValorMensal(e.target.value)}
                        placeholder="1000.00"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Parcelas (x)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={produtoParcelas}
                        onChange={(e) => setProdutoParcelas(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Valor Final
                      </label>
                      <div
                        title="Matrícula + Total de Parcelas + Outros Custos"
                        className="w-full rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 truncate tabular-nums"
                      >
                        {formatCurrencyBRL(valorTotalCalculado)}
                      </div>
                    </div>
                  </div>

                  {/* Matrícula + Outros Custos */}
                  <div className="p-3 rounded-xl border border-border bg-background/80 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">Matrícula</span>
                        <div className="inline-flex rounded-lg border border-border overflow-hidden text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setMatriculaIsenta(false)}
                            className={cn(
                              "px-2.5 py-1 transition-colors cursor-pointer",
                              !matriculaIsenta
                                ? "bg-emerald-600 text-white"
                                : "bg-background text-muted-foreground hover:bg-muted"
                            )}
                          >
                            Tem matrícula
                          </button>
                          <button
                            type="button"
                            onClick={() => setMatriculaIsenta(true)}
                            className={cn(
                              "px-2.5 py-1 border-l border-border transition-colors cursor-pointer",
                              matriculaIsenta
                                ? "bg-foreground text-background"
                                : "bg-background text-muted-foreground hover:bg-muted"
                            )}
                          >
                            Isento
                          </button>
                        </div>
                      </div>
                      {matriculaIsenta ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-muted text-muted-foreground text-xs font-semibold font-mono tabular-nums">
                          ISENTO (R$ 0,00)
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                            Valor (R$):
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={matriculaValor}
                            onChange={(e) => setMatriculaValor(e.target.value)}
                            placeholder="150.00"
                            className="w-32 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono tabular-nums"
                          />
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-border/60 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Outros Custos <span className="font-normal text-muted-foreground">(opcional)</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {["Material", "Certificação", "Uniforme"].map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => handleAdicionarOutroCusto(sug)}
                              className="px-2 py-0.5 rounded-md bg-muted/60 border border-border hover:border-orange-400 text-[10px] font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                            >
                              + {sug}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleAdicionarOutroCusto("")}
                            className="px-2.5 py-1 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-orange-600 dark:text-orange-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Adicionar custo</span>
                          </button>
                        </div>
                      </div>

                      {outrosCustos.length > 0 && (
                        <div className="space-y-2">
                          {outrosCustos.map((custo) => (
                            <div
                              key={custo.id}
                              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                            >
                              <input
                                type="text"
                                value={custo.nome}
                                onChange={(e) =>
                                  handleAtualizarOutroCusto(custo.id, "nome", e.target.value)
                                }
                                placeholder="Ex: Material didático, Certificação..."
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                              />
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={custo.valor}
                                  onChange={(e) =>
                                    handleAtualizarOutroCusto(custo.id, "valor", e.target.value)
                                  }
                                  placeholder="0.00"
                                  className="w-28 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoverOutroCusto(custo.id)}
                                  className="p-1.5 text-muted-foreground hover:text-destructive cursor-pointer"
                                  title="Remover custo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Vagas Padrão / Horário
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={capacidadePadrao}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setCapacidadePadrao(val);
                        setNewCap(val);
                        if (!slotsCustomizedRef.current) {
                          setSchedules((prev) => prev.map((s) => ({ ...s, capacidade: val })));
                        }
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as AgendaEventStatus;
                        setStatus(nextStatus);
                        if (nextStatus === "PUBLICADO") {
                          setAgendaPublicaAtiva(true);
                        } else if (nextStatus === "ENCERRADO") {
                          setAgendaPublicaAtiva(false);
                          setMotivoIndisponivel("ENCERRADO");
                        } else if (nextStatus === "PAUSADO") {
                          setAgendaPublicaAtiva(false);
                          setMotivoIndisponivel("AGENDA_FECHADA");
                        } else {
                          setAgendaPublicaAtiva(false);
                        }
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                    >
                      <option value="PUBLICADO">Publicado (Ativo)</option>
                      <option value="PAUSADO">Pausado / Fechado</option>
                      <option value="ENCERRADO">Encerrado</option>
                      <option value="RASCUNHO">Rascunho</option>
                    </select>
                  </div>
                </div>

                {/* Campo Obrigatório de Local / Origem do Lead (Construtor de Lista Ordenada) */}
                <div className="p-4 rounded-xl border border-orange-500/25 bg-orange-500/5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-orange-500" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Campo de Local / Escola / Bairro na Inscrição Pública
                      </h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Rótulo do Campo (exibido ao participante)
                      </label>
                      <input
                        type="text"
                        value={labelLocal}
                        onChange={(e) => setLabelLocal(e.target.value)}
                        placeholder="Ex: Bairro / Escola / Local"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-end gap-1.5 pb-1">
                      <span className="text-[10px] font-semibold text-muted-foreground mr-1">
                        Sugestões:
                      </span>
                      {["Bairro", "Escola", "Unidade", "Cidade", "Empresa"].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setLabelLocal(tag)}
                          className={cn(
                            "px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors",
                            labelLocal === tag
                              ? "border-orange-500 bg-orange-600 text-white"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-border/60">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Lista Suspensa Fechada (Opcional — deixe vazia para digitação livre)
                      </label>
                      {localOpcoes.length > 0 && (
                        <span className="text-[11px] font-mono font-bold text-orange-600 dark:text-orange-400">
                          {localOpcoes.length}{" "}
                          {localOpcoes.length === 1 ? "opção" : "opções"} na lista
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={novaLocalOpcao}
                        onChange={(e) => setNovaLocalOpcao(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddLocalOpcao();
                          }
                        }}
                        placeholder="Digite uma opção (ex: Unidade Centro ou Colégio Estadual) e pressione Enter"
                        className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                      <button
                        type="button"
                        onClick={handleAddLocalOpcao}
                        disabled={!novaLocalOpcao.trim()}
                        className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar
                      </button>
                    </div>

                    {localOpcoes.length > 0 ? (
                      <div className="rounded-xl border border-border bg-background divide-y divide-border max-h-48 overflow-y-auto">
                        {localOpcoes.map((opcao, idx) => (
                          <div
                            key={`${opcao}-${idx}`}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 h-5 rounded-md bg-orange-500/10 text-orange-600 dark:text-orange-400 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="font-medium text-foreground truncate">{opcao}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveLocalOpcao(idx, "up")}
                                title="Mover para cima"
                                className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === localOpcoes.length - 1}
                                onClick={() => handleMoveLocalOpcao(idx, "down")}
                                title="Mover para baixo"
                                className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveLocalOpcao(idx)}
                                title="Remover opção"
                                className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Nenhuma opção cadastrada: o visitante preencherá o campo digitando livremente.
                      </p>
                    )}
                  </div>
                </div>

                {/* Confirmação & Cancelamento */}
                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Mensagem Pós-Agendamento (Exibida na Confirmação)
                    </label>
                    <textarea
                      rows={3}
                      value={mensagemConfirmacao}
                      onChange={(e) => setMensagemConfirmacao(e.target.value)}
                      className="w-full min-h-[100px] rounded-lg border border-border bg-background px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {(productId || valorTotalCalculado > 0 || produtoNome.trim().length > 0) && (
                      <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={exibirProdutoPublico}
                          onChange={(e) => setExibirProdutoPublico(e.target.checked)}
                          className="h-4 w-4 rounded border-border"
                        />
                        <span className="font-medium">Exibir produto e valor na página pública</span>
                      </label>
                    )}

                    <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={permiteCancelamento}
                        onChange={(e) => setPermiteCancelamento(e.target.checked)}
                        className="h-4 w-4 rounded border-border"
                      />
                      <span className="font-medium">Permitir cancelamento/remarcação pelo cliente</span>
                    </label>

                    {permiteCancelamento && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>com até</span>
                        <input
                          type="number"
                          min={1}
                          max={72}
                          value={horasCancelamento}
                          onChange={(e) => setHorasCancelamento(Number(e.target.value) || 1)}
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground"
                        />
                        <span>horas de antecedência</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* =============================================================== */}
            {/* ABA 2: DISPONIBILIDADE, MODO DE DATAS & HORÁRIOS POR DIA        */}
            {/* =============================================================== */}
            {activeTab === "disponibilidade" && (
              <div className="space-y-6">
                {/* Recorrência, Duração, Intervalo & Modo de Datas */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Recorrência, Período &amp; Dias Ativos
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="flex items-center gap-1.5 text-muted-foreground">
                        <span>Duração (min):</span>
                        <input
                          type="number"
                          min={5}
                          max={480}
                          value={duracaoMinutos}
                          onChange={(e) => {
                            const val = Math.max(5, Number(e.target.value) || 30);
                            setDuracaoMinutos(val);
                            setNewEnd(calcEndTime(newStart, val));
                            if (!slotsCustomizedRef.current) {
                              setSchedules((prev) =>
                                prev.map((s) => ({
                                  ...s,
                                  hora_fim: calcEndTime(s.hora_inicio, val),
                                }))
                              );
                            }
                          }}
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground"
                        />
                      </label>

                      <label className="flex items-center gap-1.5 text-muted-foreground">
                        <span>Intervalo (min):</span>
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={intervaloMinutos}
                          onChange={(e) =>
                            setIntervaloMinutos(Math.max(0, Number(e.target.value) || 0))
                          }
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground"
                        />
                      </label>

                      {modoDatas !== "DATAS_ESPECIFICAS" &&
                        modoDatas !== "TOTAL" &&
                        modoDatas !== "MENSAL" && (
                          <label className="flex items-center gap-1.5 text-muted-foreground">
                            <span>Janela (dias):</span>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={diasAntecedenciaMax}
                              onChange={(e) =>
                                setDiasAntecedenciaMax(Math.max(1, Number(e.target.value) || 30))
                              }
                              className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground"
                            />
                          </label>
                        )}
                    </div>
                  </div>

                  {/* Cards de Modo de Datas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {[
                      {
                        id: "SEMANAL" as const,
                        label: "Semanal",
                        desc: "Datas da semana atual conforme dias marcados.",
                        icon: Repeat,
                      },
                      {
                        id: "MENSAL" as const,
                        label: "Mensal",
                        desc: "Datas do mês inteiro conforme dias da semana.",
                        icon: Calendar,
                      },
                      {
                        id: "TOTAL" as const,
                        label: "Total (Anual)",
                        desc: "Agenda recorrente durante todo o ano.",
                        icon: Repeat,
                      },
                      {
                        id: "PERIODO" as const,
                        label: "Período",
                        desc: "Intervalo definido com data inicial e final.",
                        icon: Calendar,
                      },
                      {
                        id: "DATAS_ESPECIFICAS" as const,
                        label: "Específicas",
                        desc: "Datas avulsas escolhidas no calendário.",
                        icon: CalendarDays,
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      const selected =
                        modoDatas === card.id ||
                        (modoDatas === "RECORRENTE" && card.id === "SEMANAL");
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => {
                            setModoDatas(card.id);
                            setFormErro(null);
                          }}
                          className={cn(
                            "p-3 rounded-xl border text-left transition-all cursor-pointer",
                            selected
                              ? "border-orange-500 bg-orange-500/10 text-foreground shadow-2xs"
                              : "border-border bg-muted/20 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Icon className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                            <span>{card.label}</span>
                          </div>
                          <p className="text-[11px] opacity-80 mt-1 leading-snug">{card.desc}</p>
                        </button>
                      );
                    })}
                  </div>

                  {modoDatas === "DATAS_ESPECIFICAS" ? (
                    <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-[180px]">
                          <label className="block text-xs font-medium text-foreground mb-1">
                            Adicionar Data Distinta
                          </label>
                          <input
                            type="date"
                            value={novaDataEspecifica}
                            onChange={(e) => setNovaDataEspecifica(e.target.value)}
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddDataEspecifica}
                          className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Adicionar Data</span>
                        </button>
                      </div>

                      {datasEspecificas.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Nenhuma data adicionada ainda.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {datasEspecificas.map((iso) => {
                            const abrev = getWeekdayKey(iso);
                            return (
                              <span
                                key={iso}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                              >
                                <span>{formatDateBR(iso)}</span>
                                <span className="text-[10px] text-orange-600 dark:text-orange-400 font-sans font-semibold">
                                  {DIAS_SEMANA_MAP[abrev]?.split("-")[0] || abrev}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDataEspecifica(iso)}
                                  className="text-muted-foreground hover:text-destructive cursor-pointer"
                                  title="Remover data"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold uppercase text-muted-foreground mb-1">
                            Data Inicial (a partir de)
                          </label>
                          <input
                            type="date"
                            value={dataInicio}
                            onChange={(e) => setDataInicio(e.target.value)}
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                          />
                        </div>

                        {modoDatas === "PERIODO" ? (
                          <div>
                            <label className="block text-[11px] font-bold uppercase text-muted-foreground mb-1">
                              Data Final
                            </label>
                            <input
                              type="date"
                              value={dataFim}
                              onChange={(e) => setDataFim(e.target.value)}
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                            />
                          </div>
                        ) : (
                          <div className="flex flex-col justify-end">
                            <div className="px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                              <Repeat className="h-4 w-4 shrink-0 text-emerald-500" />
                              <span>Sem data final — ativo continuamente até você pausar</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 1º Passo: Dias da semana + Presets */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-foreground">
                            1º Passo — Quais dias da semana este evento atende?
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { label: "Seg e Ter", days: ["SEG", "TER"] },
                              { label: "Ter e Qui", days: ["TER", "QUI"] },
                              { label: "Seg, Qua e Sex", days: ["SEG", "QUA", "SEX"] },
                              { label: "Seg a Sex", days: ["SEG", "TER", "QUA", "QUI", "SEX"] },
                              { label: "Limpar", days: [] },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => applyDiasAtivosPreset(preset.days)}
                                className="px-2 py-0.5 rounded bg-muted hover:bg-orange-500/15 text-[10px] font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {WEEKDAY_OPTIONS.map((d) => {
                            const active = diasSemana.includes(d.id);
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => toggleWeekday(d.id)}
                                className={cn(
                                  "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                                  active
                                    ? "border-orange-500 bg-orange-600 text-white"
                                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {d.fullLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* 2º Passo: Horários Personalizáveis por Dia da Semana */}
                <div className="space-y-4 pt-4 border-t border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        2º Passo — Horários por Dia da Semana (Personalizável por Dia)
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Escolha um dia abaixo para definir horários exclusivos (ex: Segunda de 10h às 12h, Terça de 14h às 16h).
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGenerateCommercialGrid}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Gerar Grade Comercial
                      </button>
                      <span className="text-xs font-mono text-muted-foreground">
                        {schedules.length} faixa{schedules.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>

                  {/* Barra de Filtro por Dia */}
                  <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-border bg-muted/20">
                    <button
                      type="button"
                      onClick={() => handleSelectDiaFiltro("TODOS")}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                        diaFiltroHorario === "TODOS"
                          ? "bg-foreground text-background"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      Todos ({schedules.length})
                    </button>

                    {(diasVisiveisAgenda.length > 0 ? diasVisiveisAgenda : WEEKDAY_OPTIONS).map(
                      (d) => {
                        const countDia = schedules.filter((h) =>
                          (h.dias_aplicaveis || []).includes(d.id)
                        ).length;
                        const isSel = diaFiltroHorario === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleSelectDiaFiltro(d.id)}
                            className={cn(
                              "px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer border",
                              isSel
                                ? "border-orange-500 bg-orange-600 text-white font-semibold"
                                : countDia === 0
                                ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : "border-border bg-background text-foreground hover:border-orange-500"
                            )}
                          >
                            <span>{d.fullLabel}</span>
                            <span
                              className={cn(
                                "text-[10px] font-mono px-1.5 py-0.2 rounded-full",
                                isSel
                                  ? "bg-orange-700 text-white"
                                  : countDia === 0
                                  ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              {countDia}
                            </span>
                          </button>
                        );
                      }
                    )}

                    {diaFiltroHorario !== "TODOS" && (
                      <button
                        type="button"
                        onClick={() => handleCopiarHorariosParaOutrosDias(diaFiltroHorario)}
                        title="Aplicar todos os horários deste dia para os outros dias ativos"
                        className="ml-auto px-2.5 py-1.5 rounded-lg bg-muted hover:bg-muted/80 border border-border text-[11px] font-medium text-foreground flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copiar para outros dias</span>
                      </button>
                    )}
                  </div>

                  {/* Lista dos Horários Filtrados com Edição Inline e Dias por Slot */}
                  {horariosExibidos.length === 0 ? (
                    <div className="p-5 text-center rounded-xl border border-dashed border-border bg-muted/15 text-xs text-muted-foreground">
                      {diaFiltroHorario === "TODOS"
                        ? "Nenhum horário configurado ainda. Adicione abaixo."
                        : `Nenhum horário cadastrado especificamente para ${
                            DIAS_SEMANA_MAP[diaFiltroHorario] || diaFiltroHorario
                          }. Adicione um horário abaixo!`}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {horariosExibidos.map((slot) => (
                        <div
                          key={slot.id_horario}
                          className={cn(
                            "p-3 rounded-xl border border-border bg-muted/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                            slot.ativo === false && "opacity-60"
                          )}
                        >
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Clock className="h-4 w-4 text-orange-500 shrink-0" />
                            <input
                              type="time"
                              aria-label="Hora de início"
                              value={slot.hora_inicio}
                              onChange={(e) =>
                                handleUpdateSlotField(
                                  slot.id_horario,
                                  "hora_inicio",
                                  e.target.value
                                )
                              }
                              className="px-2 py-1 rounded-lg border border-border bg-background text-xs font-mono font-semibold text-foreground"
                            />
                            <span className="text-xs text-muted-foreground">às</span>
                            <input
                              type="time"
                              aria-label="Hora de término"
                              value={slot.hora_fim}
                              onChange={(e) =>
                                handleUpdateSlotField(
                                  slot.id_horario,
                                  "hora_fim",
                                  e.target.value
                                )
                              }
                              className="px-2 py-1 rounded-lg border border-border bg-background text-xs font-mono font-semibold text-foreground"
                            />
                            <div className="flex items-center gap-1 ml-1">
                              <span className="text-[11px] text-muted-foreground">Vagas:</span>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                aria-label="Vagas"
                                value={slot.capacidade}
                                onChange={(e) =>
                                  handleUpdateSlotField(
                                    slot.id_horario,
                                    "capacidade",
                                    e.target.value
                                  )
                                }
                                className="w-14 px-2 py-1 rounded-lg border border-border bg-background text-xs font-mono font-bold text-foreground"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {WEEKDAY_OPTIONS.map((d) => {
                                const dayActiveInEvent =
                                  modoDatas === "DATAS_ESPECIFICAS" || diasSemana.includes(d.id);
                                const checked = (slot.dias_aplicaveis || []).includes(d.id);
                                if (!dayActiveInEvent && !checked) return null;
                                return (
                                  <button
                                    key={d.id}
                                    type="button"
                                    onClick={() => handleToggleDiaSlot(slot.id_horario, d.id)}
                                    title={`Ativar/desativar este horário na ${d.fullLabel}`}
                                    className={cn(
                                      "px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer border",
                                      checked
                                        ? "border-orange-600 bg-orange-600 text-white"
                                        : "border-border bg-background text-muted-foreground hover:border-orange-500"
                                    )}
                                  >
                                    {d.label}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setSchedules((prev) =>
                                  prev.map((s) =>
                                    s.id_horario === slot.id_horario
                                      ? { ...s, ativo: s.ativo === false }
                                      : s
                                  )
                                )
                              }
                              className={cn(
                                "px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer",
                                slot.ativo !== false
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-border text-muted-foreground"
                              )}
                            >
                              {slot.ativo !== false ? "Ativo" : "Pausado"}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemoveSlot(slot.id_horario)}
                              title={
                                diaFiltroHorario !== "TODOS" &&
                                (slot.dias_aplicaveis || []).length > 1
                                  ? `Remover apenas de ${DIAS_SEMANA_MAP[diaFiltroHorario]}`
                                  : "Excluir horário"
                              }
                              className="p-1.5 text-muted-foreground hover:text-destructive rounded cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Adicionar Novo Horário Selecionando os Dias */}
                  <div className="p-4 rounded-xl border border-dashed border-border bg-muted/15 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">De:</span>
                        <input
                          type="time"
                          value={newStart}
                          onChange={(e) => {
                            setNewStart(e.target.value);
                            setNewEnd(calcEndTime(e.target.value, duracaoMinutos));
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Até:</span>
                        <input
                          type="time"
                          value={newEnd}
                          onChange={(e) => setNewEnd(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Vagas:</span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={newCap}
                          onChange={(e) => setNewCap(Number(e.target.value) || 1)}
                          className="w-16 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddSlot}
                        className="ml-auto px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar Horário</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Aplicar este novo horário em:
                      </span>
                      {WEEKDAY_OPTIONS.map((d) => {
                        const checked = diasNovoHorario.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => toggleDiaNovoHorario(d.id)}
                            className={cn(
                              "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border",
                              checked
                                ? "border-orange-600 bg-orange-600 text-white"
                                : "border-border bg-background text-muted-foreground hover:border-orange-500"
                            )}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Resumo Visual da Grade Semanal */}
                  {diasVisiveisAgenda.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-border bg-background space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Resumo da Agenda por Dia
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {diasVisiveisAgenda.map((d) => {
                          const slotsDia = schedules
                            .filter(
                              (h) =>
                                h.ativo !== false &&
                                (h.dias_aplicaveis || []).includes(d.id)
                            )
                            .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
                          return (
                            <div
                              key={d.id}
                              onClick={() => handleSelectDiaFiltro(d.id)}
                              className={cn(
                                "p-2.5 rounded-lg border text-xs cursor-pointer transition-colors",
                                slotsDia.length === 0
                                  ? "border-rose-500/40 bg-rose-500/10"
                                  : "border-border bg-muted/20 hover:border-orange-500"
                              )}
                            >
                              <div className="flex items-center justify-between font-semibold text-foreground mb-1">
                                <span>{d.fullLabel}</span>
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {slotsDia.length} faixa{slotsDia.length !== 1 ? "s" : ""}
                                </span>
                              </div>
                              {slotsDia.length === 0 ? (
                                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                  Sem horário definido (clique para adicionar)
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {slotsDia.map((s) => (
                                    <span
                                      key={s.id_horario}
                                      className="px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-700 dark:text-orange-300 font-mono text-[10px]"
                                    >
                                      {s.hora_inicio}–{s.hora_fim} ({s.capacidade}v)
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bloqueios Pontuais (Somente ao editar evento existente) */}
                {eventoToEdit && onToggleBlock && (
                  <div className="space-y-3 pt-4 border-t border-border">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Bloqueios Pontuais em Datas Específicas
                      </h4>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {bloqueiosDoEvento.length} bloqueio(s) ativo(s)
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl border border-border bg-muted/20 flex flex-wrap items-end gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Data do Bloqueio
                        </label>
                        <input
                          type="date"
                          value={bloqueioData}
                          onChange={(e) => setBloqueioData(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                        />
                      </div>
                      <div className="flex-1 min-w-[180px]">
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Motivo (opcional)
                        </label>
                        <input
                          type="text"
                          value={bloqueioMotivo}
                          onChange={(e) => setBloqueioMotivo(e.target.value)}
                          placeholder="Ex: Feriado, Reunião interna..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBloqueioData("ALL_DAY")}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Bloquear / Desbloquear Dia Todo</span>
                      </button>
                    </div>

                    {bloqueiosDoEvento.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {bloqueiosDoEvento.map((b) => (
                          <span
                            key={b.id_bloqueio}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300"
                          >
                            <span className="font-mono font-semibold">{formatDateBR(b.data)}</span>
                            <span>
                              {b.hora_inicio === "ALL_DAY" ? "(Dia todo)" : b.hora_inicio}
                            </span>
                            {b.motivo && <span className="opacity-75">· {b.motivo}</span>}
                            <button
                              type="button"
                              onClick={() =>
                                onToggleBlock(b.id_evento, b.data, b.hora_inicio, b.motivo)
                              }
                              className="hover:text-destructive cursor-pointer"
                              title="Remover bloqueio"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* =============================================================== */}
            {/* ABA 3: FORMULÁRIO EXCLUSIVO DO EVENTO                           */}
            {/* =============================================================== */}
            {activeTab === "formulario" && (
              <FormBuilderEditor
                eventId={eventId}
                fields={fields}
                labelLocal={labelLocal}
                onChange={setFields}
              />
            )}

            {/* =============================================================== */}
            {/* ABA 4: PÁGINA PÚBLICA & LISTA DE ESPERA                         */}
            {/* =============================================================== */}
            {activeTab === "publico" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-orange-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Página Pública &amp; Lista de Espera
                    </h4>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agendaPublicaAtiva && status === "PUBLICADO"}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAgendaPublicaAtiva(checked);
                        if (checked && status !== "PUBLICADO") {
                          setStatus("PUBLICADO");
                        }
                      }}
                      className="h-4 w-4 rounded border-border accent-orange-600"
                    />
                    <span>Agendamentos abertos na Landing Page</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">
                      Motivo / Aviso quando indisponível ou sem vagas
                    </label>
                    <select
                      value={motivoIndisponivel}
                      onChange={(e) =>
                        setMotivoIndisponivel(e.target.value as AgendaUnavailableReason)
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium"
                    >
                      <option value="AGENDA_FECHADA">
                        Agenda Fechada (Aguardando reabertura)
                      </option>
                      <option value="ENCERRADO">Evento Finalizado / Encerrado</option>
                      <option value="SEM_VAGAS">Acabaram as Vagas (Turma Lotada)</option>
                      <option value="PERSONALIZADO">Mensagem Personalizada</option>
                    </select>
                  </div>

                  <div className="flex items-end pb-1.5">
                    <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={permitirListaEspera}
                        onChange={(e) => setPermitirListaEspera(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-orange-600"
                      />
                      <span>Permitir cadastro na lista de espera (avise-me quando abrir)</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">
                    Mensagem exibida ao visitante quando o evento estiver indisponível
                  </label>
                  <textarea
                    rows={4}
                    value={mensagemIndisponivel}
                    onChange={(e) => setMensagemIndisponivel(e.target.value)}
                    placeholder={getDefaultUnavailableMessage(motivoIndisponivel)}
                    className="w-full min-h-[104px] rounded-lg border border-border bg-background px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y leading-relaxed"
                  />
                </div>
              </div>
            )}

            {formErro && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-xs text-destructive flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formErro}</span>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-mono">
              <span>/agendar/{slug || slugifyText(nome || "evento")}</span>
              <span aria-hidden="true">·</span>
              <span>
                {schedules.length} horário{schedules.length !== 1 ? "s" : ""} · {fields.length}{" "}
                pergunta{fields.length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {saving
                  ? "Salvando..."
                  : eventoToEdit
                  ? "Salvar Alterações"
                  : "Publicar Evento"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
