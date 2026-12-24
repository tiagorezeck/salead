import { type SLA } from "@/data/mock";

// Configuração de tempos (em horas) para cada nível de SLA
export const SLA_THRESHOLDS = {
  alerta: 24,   // 24h sem interação
  critico: 48,  // 48h sem interação
  vencido: 72,  // 72h sem interação
};

/**
 * Converte strings reais de última interação (ISO, dd/mm/aaaa, relativa em PT-BR)
 * em quantidade de horas decorridas. Retorna null se não houver data identificável.
 */
export function getHoursSinceInteraction(
  lastInteractionStr?: string | null,
  fallbackIso?: string | null
): number | null {
  const tryParse = (raw?: string | null): number | null => {
    if (!raw || typeof raw !== "string") return null;
    const text = raw.trim();
    if (!text) return null;

    const lower = text.toLowerCase();

    // Palavras-chave imediatas
    if (
      lower === "agora" ||
      lower === "agora mesmo" ||
      lower === "hoje" ||
      lower.includes("instante") ||
      lower.includes("há pouco") ||
      lower.includes("ha pouco")
    ) {
      return 0;
    }

    // Formato relativo em português (ex: "15 min atrás", "2h atrás", "3 dias atrás")
    const minMatch = lower.match(/^(\d+)\s*(min|minuto|minutos)\b/);
    if (minMatch) return parseInt(minMatch[1], 10) / 60;

    const hourMatch = lower.match(/^(\d+)\s*(h|hr|hora|horas)\b/);
    if (hourMatch) return parseInt(hourMatch[1], 10);

    const dayMatch = lower.match(/^(\d+)\s*(d|dia|dias)\b/);
    if (dayMatch) return parseInt(dayMatch[1], 10) * 24;

    if (lower === "ontem") return 24;

    // Formato ISO 8601 (ex: 2026-12-23T14:30:00.000Z ou 2026-12-23)
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
      const parsed = Date.parse(text);
      if (!Number.isNaN(parsed)) {
        return Math.max(0, (Date.now() - parsed) / 3600000);
      }
    }

    // Formato brasileiro dd/mm/aaaa [hh:mm[:ss]]
    const brMatch = text.match(
      /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[\s,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (brMatch) {
      const day = parseInt(brMatch[1], 10);
      const month = parseInt(brMatch[2], 10) - 1;
      const year = parseInt(brMatch[3], 10);
      const hour = brMatch[4] ? parseInt(brMatch[4], 10) : 0;
      const minute = brMatch[5] ? parseInt(brMatch[5], 10) : 0;
      const second = brMatch[6] ? parseInt(brMatch[6], 10) : 0;
      const dt = new Date(year, month, day, hour, minute, second);
      if (!Number.isNaN(dt.getTime())) {
        return Math.max(0, (Date.now() - dt.getTime()) / 3600000);
      }
    }

    return null;
  };

  const fromPrimary = tryParse(lastInteractionStr);
  if (fromPrimary !== null) return fromPrimary;

  return tryParse(fallbackIso);
}

export function calculateSLA(
  lastInteractionStr?: string | null,
  fallbackIso?: string | null
): SLA {
  const hours = getHoursSinceInteraction(lastInteractionStr, fallbackIso);
  if (hours === null) return "ok";

  if (hours >= SLA_THRESHOLDS.vencido) return "vencido";
  if (hours >= SLA_THRESHOLDS.critico) return "critico";
  if (hours >= SLA_THRESHOLDS.alerta) return "alerta";

  return "ok";
}

export function formatLastInteractionTimestamp(date: Date = new Date()): string {
  return date.toISOString();
}