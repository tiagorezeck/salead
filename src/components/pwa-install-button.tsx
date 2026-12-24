import React, { useEffect, useState } from "react";
import {
  BellOff,
  BellRing,
  CheckCircle2,
  Download,
  Laptop,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { usePWAInstall, useOnlineStatus } from "@/hooks/use-pwa-install";

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideSteps: React.FC<{ isIOS: boolean }> = ({ isIOS }) => {
  if (isIOS) {
    return (
      <ol className="space-y-2.5 text-xs text-foreground">
        <li className="flex items-center gap-2.5 rounded-xl bg-muted/40 border border-border p-3">
          <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
            <Share className="h-3.5 w-3.5" />
          </span>
          <span>
            1. No Safari, toque no botão <strong>Compartilhar</strong>.
          </span>
        </li>
        <li className="flex items-center gap-2.5 rounded-xl bg-muted/40 border border-border p-3">
          <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
            <PlusSquare className="h-3.5 w-3.5" />
          </span>
          <span>
            2. Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
          </span>
        </li>
      </ol>
    );
  }

  return (
    <ol className="space-y-2.5 text-xs text-foreground">
      <li className="flex items-center gap-2.5 rounded-xl bg-muted/40 border border-border p-3">
        <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
          <Laptop className="h-3.5 w-3.5" />
        </span>
        <span>
          <strong>Notebook (Chrome / Edge):</strong> clique no ícone de{" "}
          <strong>instalar</strong> no lado direito da barra de endereço.
        </span>
      </li>
      <li className="flex items-center gap-2.5 rounded-xl bg-muted/40 border border-border p-3">
        <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
          <MoreVertical className="h-3.5 w-3.5" />
        </span>
        <span>
          <strong>Celular (Android):</strong> abra o menu <strong>⋮</strong> do
          navegador e toque em <strong>Instalar app</strong>.
        </span>
      </li>
    </ol>
  );
};

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isIOS,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-[160] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pwa-guide-title"
  >
    <div className="w-full max-w-sm rounded-[1.75rem] bg-card border border-border p-6 shadow-2xl space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="SALEAD"
            className="h-10 w-10 rounded-xl border border-border shrink-0"
          />
          <div className="min-w-0">
            <h3
              id="pwa-guide-title"
              className="text-base font-bold text-foreground leading-tight"
            >
              {isIOS ? "Instalar no iPhone / iPad" : "Como instalar o SALEAD"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Use como aplicativo nativo na tela inicial ou desktop.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar instruções"
          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <InstallGuideSteps isIOS={isIOS} />

      <button
        type="button"
        onClick={onClose}
        className="w-full h-10 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 cursor-pointer"
      >
        Entendi
      </button>
    </div>
  </div>
);

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Instalar SALEAD no notebook ou celular"
        aria-label="Instalar App SALEAD"
        className="h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl bg-primary/10 border border-primary/30 text-primary text-[10px] font-black uppercase tracking-widest hover:bg-primary/20 transition-all shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Instalar</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          title="Como instalar no iPhone ou iPad"
          aria-label="Instalar no iOS"
          className="h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl bg-primary/10 border border-primary/30 text-primary text-[10px] font-black uppercase tracking-widest hover:bg-primary/20 transition-all shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Instalar</span>
        </button>

        {showGuide && (
          <InstallGuideModal isIOS onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return null;
};

export const PWAInstallPopup: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isDismissed,
    isSnoozed,
    install,
    dismissPermanently,
    snoozeSession,
  } = usePWAInstall();
  const [isOpen, setIsOpen] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    if (isInstalled || isDismissed || isSnoozed) {
      setIsOpen(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [isInstalled, isDismissed, isSnoozed]);

  if (!isOpen || isInstalled || isDismissed || isSnoozed) {
    return null;
  }

  const handleInstall = async () => {
    setIsInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        setIsOpen(false);
        toast.success("SALEAD instalado com sucesso no seu dispositivo!");
      }
    } finally {
      setIsInstalling(false);
    }
  };

  const handleSnooze = () => {
    snoozeSession();
    setIsOpen(false);
  };

  const handleNeverShow = () => {
    dismissPermanently();
    setIsOpen(false);
    toast.info(
      "Aviso ocultado. Você pode instalar quando quiser em Configurações."
    );
  };

  return (
    <div
      className="fixed inset-0 z-[155] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-popup-title"
    >
      <div className="w-full max-w-md rounded-[1.75rem] bg-card border border-border p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Ícone SALEAD"
              className="h-12 w-12 rounded-2xl border border-border shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <h2
                id="pwa-popup-title"
                className="font-display text-lg font-extrabold text-foreground leading-tight"
              >
                Instalar SALEAD no dispositivo
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Acesso direto no notebook e celular, com abertura rápida e cache offline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSnooze}
            aria-label="Fechar"
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[11px] font-semibold text-foreground">
          <div className="flex items-center gap-2 rounded-xl bg-muted/35 border border-border px-3 py-2.5">
            <Laptop className="h-4 w-4 text-primary shrink-0" />
            <span>Ícone no desktop</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-muted/35 border border-border px-3 py-2.5">
            <Smartphone className="h-4 w-4 text-primary shrink-0" />
            <span>Tela inicial do celular</span>
          </div>
        </div>

        {!isInstallable && (
          <div className="space-y-2">
            <InstallGuideSteps isIOS={isIOS} />
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          {isInstallable ? (
            <button
              type="button"
              disabled={isInstalling}
              onClick={handleInstall}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground text-xs font-extrabold uppercase tracking-wider shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {isInstalling ? "Abrindo instalador..." : "Instalar Agora"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSnooze}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground text-xs font-extrabold uppercase tracking-wider shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              Entendi
            </button>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleNeverShow}
              className="px-3 py-2 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
            >
              Não mostrar mais
            </button>
            {isInstallable && (
              <button
                type="button"
                onClick={handleSnooze}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
              >
                Agora não
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PWAInstallSettingsCard: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isDismissed,
    install,
    dismissPermanently,
    resetDismiss,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        toast.success("SALEAD instalado com sucesso!");
      }
      return;
    }
    setShowGuide(true);
  };

  const handleTogglePopup = () => {
    if (isDismissed) {
      resetDismiss();
      toast.success("Popup inicial de instalação reativado.");
    } else {
      dismissPermanently();
      toast.info("Popup inicial de instalação ocultado.");
    }
  };

  const statusLabel = isInstalled
    ? "Instalado"
    : isInstallable
      ? "Pronto para instalar"
      : isIOS
        ? "iPhone / iPad"
        : "Pelo navegador";

  return (
    <>
      <div className="bg-card border border-border rounded-[1.75rem] p-5 md:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="SALEAD"
              className="h-11 w-11 rounded-2xl border border-border shadow-xs shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-base font-bold text-foreground">
                  Aplicativo SALEAD (Notebook e Celular)
                </h3>
                <span
                  className={
                    isInstalled
                      ? "text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : isInstallable
                        ? "text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-primary/15 text-primary"
                        : "text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-muted text-muted-foreground"
                  }
                >
                  {statusLabel}
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
                {isInstalled
                  ? "O SALEAD já está instalado e aberto como aplicativo neste dispositivo."
                  : "Instale o sistema como aplicativo nativo para abrir em janela própria, com acesso rápido e funcionamento em cache quando a internet oscilar."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isInstalled ? (
              <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-bold inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>App instalado</span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTogglePopup}
                  className="px-3.5 py-2.5 rounded-xl bg-muted/50 hover:bg-muted border border-border text-xs font-semibold text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isDismissed ? (
                    <>
                      <BellRing className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>Reativar popup inicial</span>
                    </>
                  ) : (
                    <>
                      <BellOff className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>Ocultar popup inicial</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider shadow-sm hover:opacity-95 transition-opacity inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>{isInstallable ? "Instalar Agora" : "Como Instalar"}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {showGuide && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[140] flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-semibold shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Modo offline — usando cache e fila local</span>
    </div>
  );
};
