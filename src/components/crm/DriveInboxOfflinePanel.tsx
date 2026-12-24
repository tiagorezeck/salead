import React, { useEffect, useState, useCallback } from "react";
import {
  Inbox,
  RefreshCw,
  Zap,
  HardDrive,
  Download,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  FolderCheck,
  Trash2,
  Play,
  Archive,
  ExternalLink,
  FolderOpen,
} from "lucide-react";
import {
  flushOfflineDriveQueue,
  getArchiveStatus,
  getInboxStatus,
  processInboxNow,
  rotateHeavySheetsNow,
  setupInboxTrigger,
  setupSlaAutomationTrigger,
  type ArchiveStatusResult,
  type InboxQueueStatusResult,
} from "@/services/googleDriveDatabaseService";
import {
  clearOfflineQueue,
  connectLocalBackupFolder,
  disconnectLocalBackupFolder,
  downloadOfflineReceipt,
  getConnectedLocalFolderName,
  isLocalFolderBackupSupported,
  subscribeOfflineQueue,
  writeBackupFileToLocalFolder,
  type OfflineQueueItem,
} from "@/services/offlineSyncQueue";
import { cloudStore } from "@/services/cloudStorageService";
import { resolveShardById, type DriveShard } from "@/services/driveShardsService";
import { toast } from "sonner";

export const DriveInboxOfflinePanel: React.FC = () => {
  const [offlineItems, setOfflineItems] = useState<OfflineQueueItem[]>([]);
  const [inboxStatus, setInboxStatus] = useState<InboxQueueStatusResult | null>(null);
  const [archiveStatus, setArchiveStatus] = useState<ArchiveStatusResult | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [activatingTrigger, setActivatingTrigger] = useState(false);
  const [activatingSlaTrigger, setActivatingSlaTrigger] = useState(false);
  const [localFolderName, setLocalFolderName] = useState<string | null>(() =>
    getConnectedLocalFolderName()
  );
  const folderSupported = isLocalFolderBackupSupported();

  const getActiveShardOverride = useCallback(() => {
    const shards = cloudStore.getState().driveShards as DriveShard[] | undefined;
    const active = resolveShardById(shards);
    return active ? { targetUrl: active.gasUrl, apiToken: active.apiToken, name: active.name } : undefined;
  }, []);

  const refreshInboxStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const ov = getActiveShardOverride();
      const [info, arch] = await Promise.all([
        getInboxStatus(ov),
        getArchiveStatus(ov),
      ]);
      setInboxStatus(info);
      setArchiveStatus(arch);
    } finally {
      setLoadingStatus(false);
    }
  }, [getActiveShardOverride]);

  useEffect(() => {
    const unsub = subscribeOfflineQueue(setOfflineItems);
    void refreshInboxStatus();
    const onShard = () => void refreshInboxStatus();
    window.addEventListener("salead_active_shard_changed", onShard);
    return () => {
      unsub();
      window.removeEventListener("salead_active_shard_changed", onShard);
    };
  }, [refreshInboxStatus]);

  const handleConsolidateNow = async () => {
    setConsolidating(true);
    try {
      const res = await processInboxNow(100, getActiveShardOverride());
      toast.success(
        res?.message || `Lote consolidado! ${res?.processed ?? 0} registro(s) processado(s).`
      );
      await refreshInboxStatus();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível consolidar o Inbox.");
    } finally {
      setConsolidating(false);
    }
  };

  const handleActivateTrigger = async () => {
    setActivatingTrigger(true);
    try {
      const res = await setupInboxTrigger(getActiveShardOverride());
      toast.success(res?.message || "Gatilho automático de 1 minuto ativado!");
      await refreshInboxStatus();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível ativar o gatilho automático.");
    } finally {
      setActivatingTrigger(false);
    }
  };

  const handleActivateSlaTrigger = async () => {
    setActivatingSlaTrigger(true);
    try {
      const res = await setupSlaAutomationTrigger(getActiveShardOverride());
      toast.success(res?.message || "Monitoramento automático de SLA (15 min) ativado no servidor!");
      await refreshInboxStatus();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível ativar o monitor de SLA no servidor.");
    } finally {
      setActivatingSlaTrigger(false);
    }
  };

  const handleRotateHeavySheets = async () => {
    setRotating(true);
    try {
      const ov = getActiveShardOverride();
      const res = await rotateHeavySheetsNow({
        threshold: 50000,
        force: false,
        targetUrl: ov?.targetUrl,
        apiToken: ov?.apiToken,
      });
      toast.success(res?.message || "Verificação de rotação concluída.");
      await refreshInboxStatus();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível executar a rotação de abas.");
    } finally {
      setRotating(false);
    }
  };

  const handleFlushOffline = async () => {
    setFlushing(true);
    try {
      const res = await flushOfflineDriveQueue();
      if (res.sent > 0) {
        toast.success(`${res.sent} registro(s) enviado(s) da fila offline para o Inbox!`);
      } else if (res.remaining === 0) {
        toast.info("A fila offline já está vazia.");
      } else {
        toast.warning(`${res.remaining} item(ns) continuam na fila — nova tentativa automática agendada.`);
      }
      await refreshInboxStatus();
    } finally {
      setFlushing(false);
    }
  };

  const handleConnectFolder = async () => {
    try {
      const res = await connectLocalBackupFolder();
      if (res) {
        setLocalFolderName(res.name);
        toast.success(`Pasta local conectada: ${res.name}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível conectar a pasta local.");
    }
  };

  const handleDisconnectFolder = async () => {
    await disconnectLocalBackupFolder();
    setLocalFolderName(null);
    toast.info("Pasta local desconectada.");
  };

  const handleExportFullBackup = async () => {
    const state = cloudStore.getState();
    const fileName = `salead_backup_offline_${new Date().toISOString().slice(0, 10)}.json`;
    const wroteFolder = localFolderName
      ? await writeBackupFileToLocalFolder(fileName, state)
      : false;
    downloadOfflineReceipt(fileName, state);
    toast.success(
      wroteFolder
        ? `Backup salvo na pasta ${localFolderName} e baixado!`
        : "Backup offline baixado com sucesso!"
    );
  };

  return (
    <div className="space-y-5">
      {/* Resumo visual: Inbox no Google Drive */}
      <div className="p-4 rounded-2xl border border-border bg-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary border border-primary/20 grid place-items-center shrink-0">
              <Inbox className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Caixa de Entrada (Inbox v4.3) — Escala 100+ simultâneos
              </h3>
              <p className="text-xs text-muted-foreground">
                Envios públicos (LPs, leads, pesquisas e agenda) gravam sem lock e sobem em lote no Sheets.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={refreshInboxStatus}
            disabled={loadingStatus}
            className="h-8 px-3 rounded-lg border border-border bg-muted/50 hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? "animate-spin" : ""}`} />
            Atualizar
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl border border-border bg-muted/20">
            <p className="text-[11px] font-medium text-muted-foreground">Na fila (Inbox/)</p>
            <p className="text-xl font-black text-foreground tabular-nums mt-0.5">
              {inboxStatus ? inboxStatus.pending : "—"}
            </p>
          </div>
          <div className="p-3 rounded-xl border border-border bg-muted/20">
            <p className="text-[11px] font-medium text-muted-foreground">Processados/</p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {inboxStatus ? inboxStatus.processed : "—"}
            </p>
          </div>
          <div className="p-3 rounded-xl border border-border bg-muted/20">
            <p className="text-[11px] font-medium text-muted-foreground">Erros/</p>
            <p className="text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {inboxStatus ? inboxStatus.errors : "—"}
            </p>
          </div>
          <div className="p-3 rounded-xl border border-border bg-muted/20">
            <p className="text-[11px] font-medium text-muted-foreground">Gatilho automático</p>
            <p className="text-sm font-bold mt-1 flex items-center gap-1.5">
              {inboxStatus?.triggerActive ? (
                <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ativo (1 min)
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> Não ativo
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleConsolidateNow}
            disabled={consolidating}
            className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Play className={`h-3.5 w-3.5 ${consolidating ? "animate-pulse" : ""}`} />
            {consolidating ? "Consolidando lote..." : "Consolidar Agora"}
          </button>
          <button
            type="button"
            onClick={handleActivateTrigger}
            disabled={activatingTrigger}
            className="h-9 px-4 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            {activatingTrigger ? "Ativando..." : "Ativar Gatilho Inbox (1 min)"}
          </button>
          <button
            type="button"
            onClick={handleActivateSlaTrigger}
            disabled={activatingSlaTrigger}
            className="h-9 px-4 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5 text-emerald-500" />
            {activatingSlaTrigger ? "Ativando..." : "Ativar Monitor SLA (15 min)"}
          </button>
        </div>
        {!inboxStatus && !loadingStatus && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            Reaplique o Code.gs v4.3 (aba <strong>Código Apps Script</strong>) no seu projeto Google Apps Script para ativar Inbox, Mídia, Rotação, novas abas e Monitor de SLA server-side.
          </p>
        )}
      </div>

      {/* Checklist de Implantação & Ponte Agenda Ativa */}
      <div className="p-4 rounded-2xl border border-border bg-muted/15 space-y-2.5 text-xs">
        <h3 className="text-sm font-bold text-foreground">
          Checklist de Implantação & Arquitetura Unificada (v4.3)
        </h3>
        <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
          <li>Cole o <strong>Code.gs v4.3</strong> em <span className="font-mono">script.google.com</span> e publique como <strong>App da Web → Qualquer pessoa</strong> (URL <span className="font-mono">/exec</span>).</li>
          <li>Conecte essa URL <span className="font-mono">/exec</span> aqui e ative a chave de segurança (<strong>API Secret</strong>) para proteger gravações.</li>
          <li>Clique em <strong>Ativar Gatilho Inbox (1 min)</strong> e <strong>Ativar Monitor SLA (15 min)</strong> para rodar mesmo com o notebook desligado.</li>
          <li><strong>Agenda Ativa:</strong> quando integrada ao SALEAD, os agendamentos já gravam no mesmo banco (<span className="font-mono">APP_DATABASE_SHEETS</span>). Use o script separado <span className="font-mono">agenda-ativa/gas/Code.gs</span> apenas se for rodar o módulo de agenda de forma independente.</li>
        </ol>
      </div>

      {/* Mídia Organizada (SALEAD/Midia) & Rotação de Abas Pesadas */}
      <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 grid place-items-center shrink-0">
              <Archive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Mídia no Drive & Rotação por Volume (50.000 linhas)
              </h3>
              <p className="text-xs text-muted-foreground">
                Imagens salvas em <span className="font-mono">SALEAD/Midia/</span> (LPs, Logos, Produtos, Cadastros) e histórico arquivado automaticamente em <span className="font-mono">Arquivo_Historico/</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRotateHeavySheets}
            disabled={rotating}
            className="h-8 px-3 rounded-lg border border-border bg-muted/50 hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <Archive className={`h-3.5 w-3.5 ${rotating ? "animate-pulse" : ""}`} />
            {rotating ? "Verificando..." : "Verificar / Arquivar"}
          </button>
        </div>

        {archiveStatus && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {archiveStatus.sheets.map((s) => (
              <div
                key={s.name}
                className="px-3 py-2 rounded-xl border border-border bg-muted/20 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-muted-foreground truncate">{s.label}</span>
                <span
                  className={`font-bold tabular-nums shrink-0 ${
                    s.nearLimit ? "text-amber-600 dark:text-amber-400" : "text-foreground"
                  }`}
                >
                  {s.rows.toLocaleString("pt-BR")}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {archiveStatus?.mediaFolderUrl && (
            <a
              href={archiveStatus.mediaFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1.5"
            >
              <FolderOpen className="h-3.5 w-3.5 text-sky-500" />
              Abrir Pasta Midia/
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
          {archiveStatus?.archiveFolderUrl && (
            <a
              href={archiveStatus.archiveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1.5"
            >
              <FolderOpen className="h-3.5 w-3.5 text-emerald-500" />
              Abrir Arquivo_Historico/
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
        </div>
      </div>

      {/* Fila Offline Persistente (IndexedDB) */}
      <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 grid place-items-center shrink-0">
              <WifiOff className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Fila Offline Persistente (IndexedDB) · {offlineItems.length} pendente(s)
              </h3>
              <p className="text-xs text-muted-foreground">
                Se a internet cair ou houver pico, os envios ficam salvos neste dispositivo mesmo após fechar a aba.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleFlushOffline}
              disabled={flushing}
              className="h-8 px-3 rounded-lg bg-foreground text-background hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${flushing ? "animate-spin" : ""}`} />
              Reenviar agora
            </button>
            {offlineItems.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearOfflineQueue();
                  toast.info("Fila offline limpa.");
                }}
                className="h-8 px-2.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-destructive text-xs cursor-pointer"
                title="Limpar fila offline"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {offlineItems.length > 0 ? (
          <div className="max-h-40 overflow-y-auto divide-y divide-border rounded-xl border border-border">
            {offlineItems.map((item) => (
              <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs bg-muted/10">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {item.lastError || "Aguardando reenvio"} · Tentativas: {item.attempts}
                  </p>
                </div>
                <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                  {new Date(item.createdAt).toLocaleTimeString("pt-BR")}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Todos os envios deste dispositivo já foram sincronizados.
          </p>
        )}
      </div>

      {/* Backup Local em Pasta (Chrome/Edge Desktop) + Download Universal */}
      <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 grid place-items-center shrink-0">
            <HardDrive className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">Backup Local no Dispositivo</h3>
            <p className="text-xs text-muted-foreground">
              {folderSupported
                ? "Conecte uma pasta (ex.: Documentos/Downloads) para salvar cópias locais automáticas ou baixe o arquivo JSON."
                : "No celular, Safari e Firefox, o backup funciona pelo download direto em JSON abaixo."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {folderSupported && !localFolderName && (
            <button
              type="button"
              onClick={handleConnectFolder}
              className="h-9 px-4 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderCheck className="h-3.5 w-3.5 text-emerald-500" />
              Conectar Pasta Local
            </button>
          )}
          {localFolderName && (
            <div className="h-9 px-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-2">
              <FolderCheck className="h-3.5 w-3.5" />
              <span>Pasta conectada: {localFolderName}</span>
              <button
                type="button"
                onClick={handleDisconnectFolder}
                className="underline hover:opacity-80 cursor-pointer ml-1"
              >
                Desconectar
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleExportFullBackup}
            className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar Backup Offline Agora
          </button>
        </div>
      </div>
    </div>
  );
};
