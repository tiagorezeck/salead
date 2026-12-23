// =========================================================================
// SHARDING POR EMPRESA / UNIDADE / CLIENTE (Zero-Cost Scale)
// Permite vincular um Google Apps Script + Drive próprio a cada empresa
// grande diretamente no cadastro, sem editar código nem trocar URLs na mão.
// =========================================================================

import { normalizeGasUrl } from "@/config/gasConfig";

export interface DriveShard {
  id: string;
  name: string;
  gasUrl: string;
  apiToken?: string;
  ownerEmail?: string;
  notes?: string;
  enabled: boolean;
  lastPingAt?: string;
  lastStatus?: "ok" | "error";
  lastMessage?: string;
  createdAt: string;
  updatedAt: string;
}

const ACTIVE_SHARD_STORAGE_KEY = "salead_active_drive_shard_id";

export function getActiveShardId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = localStorage.getItem(ACTIVE_SHARD_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function setActiveShardId(shardId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (shardId && shardId.trim()) {
      localStorage.setItem(ACTIVE_SHARD_STORAGE_KEY, shardId.trim());
    } else {
      localStorage.removeItem(ACTIVE_SHARD_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent("salead_active_shard_changed", { detail: { shardId } }));
  } catch {}
}

export function createDriveShardRecord(input: {
  name: string;
  gasUrl: string;
  apiToken?: string;
  ownerEmail?: string;
  notes?: string;
  enabled?: boolean;
}): DriveShard {
  const now = new Date().toISOString();
  const cleanUrl = normalizeGasUrl(input.gasUrl);
  if (!cleanUrl) {
    throw new Error("Informe uma URL válida do Google Apps Script terminada em /exec.");
  }
  return {
    id: `shard_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim() || "Empresa / Unidade",
    gasUrl: cleanUrl,
    apiToken: input.apiToken?.trim() || undefined,
    ownerEmail: input.ownerEmail?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    enabled: input.enabled !== false,
    createdAt: now,
    updatedAt: now,
  };
}

export function resolveShardById(
  shards: DriveShard[] | undefined | null,
  shardId?: string | null
): DriveShard | null {
  if (!Array.isArray(shards) || shards.length === 0) return null;
  const targetId = shardId ?? getActiveShardId();
  if (!targetId) return null;
  return shards.find((s) => s && s.id === targetId && s.enabled) || null;
}
