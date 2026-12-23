import React, { useEffect, useState } from "react";
import {
  Building2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Globe,
} from "lucide-react";
import { cloudStore } from "@/services/cloudStorageService";
import {
  createDriveShardRecord,
  getActiveShardId,
  setActiveShardId,
  type DriveShard,
} from "@/services/driveShardsService";
import { testDriveConnection } from "@/services/googleDriveDatabaseService";
import { toast } from "sonner";

export const DriveShardsPanel: React.FC = () => {
  const [shards, setShards] = useState<DriveShard[]>(() =>
    Array.isArray(cloudStore.getState().driveShards)
      ? (cloudStore.getState().driveShards as DriveShard[])
      : []
  );
  const [activeId, setActiveId] = useState<string | null>(() => getActiveShardId());
  const [showForm, setShowForm] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [gasUrl, setGasUrl] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const unsub = cloudStore.subscribe((state) => {
      setShards(Array.isArray(state.driveShards) ? (state.driveShards as DriveShard[]) : []);
    });
    const onActive = () => setActiveId(getActiveShardId());
    window.addEventListener("salead_active_shard_changed", onActive);
    return () => {
      unsub();
      window.removeEventListener("salead_active_shard_changed", onActive);
    };
  }, []);

  const persistShards = (next: DriveShard[]) => {
    cloudStore.mutate((draft) => {
      draft.driveShards = next;
    });
    setShards(next);
  };

  const handleAddShard = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const record = createDriveShardRecord({
        name,
        gasUrl,
        apiToken,
        ownerEmail,
        notes,
      });
      persistShards([record, ...shards]);
      setName("");
      setGasUrl("");
      setApiToken("");
      setOwnerEmail("");
      setNotes("");
      setShowForm(false);
      toast.success(`Drive dedicado vinculado para "${record.name}"!`);
    } catch (err: any) {
      toast.error(err?.message || "Verifique os dados do shard.");
    }
  };

  const handleTestShard = async (shard: DriveShard) => {
    setTestingId(shard.id);
    try {
      const res = await testDriveConnection(shard.gasUrl, shard.apiToken);
      const updated = shards.map((s) =>
        s.id === shard.id
          ? {
              ...s,
              lastPingAt: new Date().toISOString(),
              lastStatus: (res.success ? "ok" : "error") as "ok" | "error",
              lastMessage: res.message,
              updatedAt: new Date().toISOString(),
            }
          : s
      );
      persistShards(updated);
      if (res.success) toast.success(`${shard.name}: conexão OK!`);
      else toast.error(`${shard.name}: ${res.message}`);
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteShard = (shard: DriveShard) => {
    if (activeId === shard.id) {
      setActiveShardId(null);
      setActiveId(null);
    }
    persistShards(shards.filter((s) => s.id !== shard.id));
    toast.info(`Shard "${shard.name}" removido.`);
  };

  const handleSelectActive = (id: string | null) => {
    setActiveShardId(id);
    setActiveId(id);
    toast.success(
      id
        ? "Contexto alternado para o Drive dedicado desta empresa!"
        : "Voltando ao Drive global padrão."
    );
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 grid place-items-center shrink-0">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">
              Sharding por Empresa / Cliente (Drive Dedicado)
            </h3>
            <p className="text-xs text-muted-foreground">
              Distribua empresas grandes em contas Google diferentes para multiplicar a escala grátis e atender LGPD.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="h-9 px-3.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Cancelar" : "Adicionar Empresa"}
        </button>
      </div>

      {/* Drive Global Padrão */}
      <div className="p-3.5 rounded-xl border border-border bg-muted/20 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Globe className="h-4 w-4 text-primary shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground">Drive Global Padrão (Master)</p>
            <p className="text-[11px] text-muted-foreground truncate">
              Usado automaticamente quando nenhuma empresa específica está selecionada.
            </p>
          </div>
        </div>
        {!activeId ? (
          <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0">
            Em uso
          </span>
        ) : (
          <button
            type="button"
            onClick={() => handleSelectActive(null)}
            className="h-7 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Usar Global
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleAddShard}
          className="p-4 rounded-2xl border border-primary/30 bg-card space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Nome da empresa / unidade *
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Clínica Alfa"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-foreground">
              E-mail Google proprietário (opcional)
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="cliente@empresa.com"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-semibold text-foreground">
            URL do Apps Script (/exec) *
            <input
              type="url"
              required
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono font-normal"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Token de segurança (API Secret)
              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="Opcional"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-foreground">
              Observações
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Conta dedicada LGPD"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-normal"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-8 px-3 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
            >
              Salvar Shard
            </button>
          </div>
        </form>
      )}

      {/* Lista de Shards cadastrados */}
      {shards.length === 0 ? (
        <div className="p-6 text-center rounded-2xl border border-dashed border-border text-xs text-muted-foreground">
          Nenhuma empresa com Drive separado cadastrada ainda. Clique em <strong>Adicionar Empresa</strong> quando quiser isolar um cliente grande.
        </div>
      ) : (
        <div className="space-y-2.5">
          {shards.map((shard) => {
            const isCurrent = activeId === shard.id;
            return (
              <div
                key={shard.id}
                className={`p-3.5 rounded-xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isCurrent ? "border-primary ring-1 ring-primary/20" : "border-border"
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-foreground">{shard.name}</span>
                    {shard.lastStatus === "ok" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> Online
                      </span>
                    )}
                    {shard.lastStatus === "error" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-3 w-3" /> Erro
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    {shard.gasUrl}
                  </p>
                  {(shard.ownerEmail || shard.notes) && (
                    <p className="text-[11px] text-muted-foreground truncate">
                      {[shard.ownerEmail, shard.notes].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTestShard(shard)}
                    disabled={testingId === shard.id}
                    className="h-7 px-2.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${testingId === shard.id ? "animate-spin" : ""}`}
                    />
                    Testar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectActive(isCurrent ? null : shard.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      isCurrent
                        ? "bg-emerald-600 text-white"
                        : "bg-primary/10 text-primary hover:bg-primary/20"
                    }`}
                  >
                    {isCurrent ? "Ativo" : "Acessar"}
                    {!isCurrent && <ArrowRight className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteShard(shard)}
                    className="h-7 w-7 rounded-lg border border-border hover:bg-destructive/10 text-muted-foreground hover:text-destructive grid place-items-center cursor-pointer"
                    title="Remover shard"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
