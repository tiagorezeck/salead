import React, { useState, useEffect, useCallback } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Lock } from "lucide-react";
import { Sidebar, type ActiveTab } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { DashboardView } from "./components/dashboard/DashboardView";
import { AgendaView } from "./components/agenda/AgendaView";
import { EventListView } from "./components/events/EventListView";
import { EventModal } from "./components/events/EventModal";
import { AvailabilityManagerView } from "./components/availability/AvailabilityManagerView";
import { FormBuilderView } from "./components/forms/FormBuilderView";
import { LeadsView } from "./components/leads/LeadsView";
import { CrmKanbanView } from "./components/crm/CrmKanbanView";
import { QRCodeModal } from "./components/qrcode/QRCodeModal";
import { LinksQrCodesView } from "./components/qrcode/LinksQrCodesView";
import { SettingsView } from "./components/settings/SettingsView";
import { UsersView } from "./components/settings/UsersView";
import { GoalsView } from "./components/goals/GoalsView";
import { InternalPublicPageView } from "./components/protocols/InternalPublicPageView";
import { NotificationsArchiveView } from "./components/notifications/NotificationsArchiveView";
import { PwaSettingsView } from "./components/pwa/PWAInstallComponents";
import { WhatsAppView } from "./components/whatsapp/WhatsAppView";
import { ENABLE_WHATSAPP_MODULE, OPEN_WHATSAPP_CHAT_EVENT } from "./services/whatsappService";
import { storage } from "./services/storageService";
import {
  mountAgendaAtivaSaleadBridge,
  refreshAgendaAtivaFromSalead,
} from "./services/saleadBridge";
import {
  getLoggedInUser,
  podeAcessarConfigEmpresa,
  podeAcessarConfigBanco,
  podeAcessarConfigUsuarios,
  podeAcessarConfigEngseg,
} from "./services/authService";
import type { EventoEntity } from "./types/database";
import { useTheme } from "@/hooks/use-theme";
import { toast } from "sonner";

export interface AgendaAtivaModuleProps {
  mode: "standalone" | "readonly";
  initialTab?: ActiveTab;
  embedded?: boolean;
  onBackToSalead?: () => void;
  onSwitchToTasks?: () => void;
}

export const AgendaAtivaModule: React.FC<AgendaAtivaModuleProps> = ({
  mode,
  initialTab = "dashboard",
  embedded = false,
  onBackToSalead,
  onSwitchToTasks,
}) => {
  const isReadOnly = mode === "readonly";
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [targetEventoId, setTargetEventoId] = useState<string | undefined>(undefined);
  const [modalNewEventOpen, setModalNewEventOpen] = useState(false);
  const [qrCodeModalEvento, setQrCodeModalEvento] = useState<EventoEntity | null>(null);
  const [, setRefreshCounter] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [targetWhatsApp, setTargetWhatsApp] = useState<{ phone?: string; leadName?: string } | null>(null);

  const saleadTheme = useTheme();
  const [localTheme, setLocalTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const saved = localStorage.getItem("app_theme");
    if (saved === "light" || saved === "dark") return saved;
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  });

  const theme = embedded ? saleadTheme.theme : localTheme;

  const toggleTheme = useCallback(() => {
    if (embedded) {
      saleadTheme.toggleTheme();
      return;
    }
    setLocalTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("app_theme", next);
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next === "dark");
      }
      return next;
    });
  }, [embedded, saleadTheme]);

  useEffect(() => {
    if (!embedded && typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", localTheme === "dark");
    }
  }, [embedded, localTheme]);

  const [isPinned, setIsPinned] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem("agenda_ativa_sidebar_pinned");
    return saved === null ? true : saved === "true";
  });

  const handleTogglePin = () => {
    setIsPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("agenda_ativa_sidebar_pinned", String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const unmount = mountAgendaAtivaSaleadBridge({ readOnly: isReadOnly });
    const unsubStorage = storage.subscribe(() => {
      setRefreshCounter((c) => c + 1);
    });
    return () => {
      unsubStorage();
      unmount();
    };
  }, [isReadOnly]);

  useEffect(() => {
    const handleOpenWa = (e: Event) => {
      const detail = (e as CustomEvent<{ phone?: string; leadName?: string }>).detail;
      if (ENABLE_WHATSAPP_MODULE) {
        setTargetWhatsApp({ phone: detail?.phone, leadName: detail?.leadName });
        setActiveTab("whatsapp");
      }
    };
    window.addEventListener(OPEN_WHATSAPP_CHAT_EVENT, handleOpenWa);
    return () => window.removeEventListener(OPEN_WHATSAPP_CHAT_EVENT, handleOpenWa);
  }, []);

  const handleOpenPublicGeneral = () => {
    window.open("/agendar", "_blank", "noopener,noreferrer");
  };

  const handleOpenPublicForEvent = (slug: string) => {
    window.open(`/agendar/${encodeURIComponent(slug)}`, "_blank", "noopener,noreferrer");
  };

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    try {
      refreshAgendaAtivaFromSalead();
      setRefreshCounter((c) => c + 1);
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  }, []);

  const guardReadOnly = (fn: () => void) => {
    if (isReadOnly) {
      toast.info("Modo leitura", {
        description: "Abra o módulo Agenda Ativa individual para criar ou editar registros.",
      });
      return;
    }
    fn();
  };

  return (
    <div
      className={
        embedded
          ? "flex flex-col h-[calc(100vh-64px)] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
          : "flex flex-col h-screen w-screen overflow-hidden bg-neutral-100 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
      }
    >
      {/* Contextual Top Bar for Standalone / Read-only mode */}
      {isReadOnly ? (
        <div className="shrink-0 h-10 px-4 border-b border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="font-semibold whitespace-nowrap">Agenda Ativa · Somente Leitura</span>
            <span className="hidden sm:inline text-amber-800/80 dark:text-amber-300/80 truncate">
              · Visualização integral com menu lateral completo e leads sincronizados com o SALEAD
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onSwitchToTasks && (
              <button
                type="button"
                onClick={onSwitchToTasks}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-amber-300/80 dark:border-amber-800 bg-white/80 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Tarefas SALEAD
              </button>
            )}
            <Link
              to="/agenda-ativa"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-orange-600 hover:bg-orange-500 text-white transition-colors whitespace-nowrap"
            >
              <span>Abrir Módulo Individual</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="shrink-0 h-10 px-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (onBackToSalead) onBackToSalead();
                else window.location.href = "/app/dashboard";
              }}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar ao SALEAD</span>
            </button>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              Módulo individual · Leads compartilhados em tempo real com o SALEAD
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/app/crm"
              search={{ pipeline: "agenda-ativa" }}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap"
            >
              Ver Funil no SALEAD
            </Link>
            <a
              href="/agendar"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-orange-600 hover:bg-orange-500 text-white transition-colors whitespace-nowrap"
            >
              <span>Página Pública</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>
      )}

      {/* Full Agenda Ativa Shell: Complete Sidebar + Header + All Views */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        <Sidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            setTargetEventoId(undefined);
            setMobileMenuOpen(false);
          }}
          onOpenPublicView={() => {
            setMobileMenuOpen(false);
            handleOpenPublicGeneral();
          }}
          onRefresh={handleRefresh}
          isPinned={isPinned}
          onTogglePin={handleTogglePin}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          theme={theme}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <Header
            activeTab={activeTab}
            theme={theme}
            onToggleTheme={toggleTheme}
            isPinned={isPinned}
            onTogglePin={handleTogglePin}
            onOpenMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
            onNewEvent={() => guardReadOnly(() => setModalNewEventOpen(true))}
            onOpenPublic={handleOpenPublicGeneral}
            onOpenProfile={() => setActiveTab("config_usuarios")}
            onOpenNotificationsArchive={() => setActiveTab("notificacoes")}
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
          />

          <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6 space-y-6">
            {activeTab === "dashboard" && <DashboardView key="dashboard" />}

            {activeTab === "agenda" && (
              <AgendaView
                key="agenda"
                onCreateEvent={() => guardReadOnly(() => setModalNewEventOpen(true))}
                onOpenAvailability={(eventoId) => {
                  setTargetEventoId(eventoId);
                  setActiveTab("disponibilidade");
                }}
                onOpenFormularios={(eventoId) => {
                  setTargetEventoId(eventoId);
                  setActiveTab("formularios");
                }}
                onOpenPublicPortal={handleOpenPublicGeneral}
                onOpenPublicEvent={handleOpenPublicForEvent}
                onOpenQrCode={(ev) => setQrCodeModalEvento(ev)}
              />
            )}

            {activeTab === "eventos" && (
              <EventListView
                key="eventos"
                onOpenPublicEvent={handleOpenPublicForEvent}
                onOpenQrCode={(ev) => setQrCodeModalEvento(ev)}
                onOpenFormBuilder={(eventoId) => {
                  setTargetEventoId(eventoId);
                  setActiveTab("formularios");
                }}
                onOpenAvailability={(eventoId) => {
                  setTargetEventoId(eventoId);
                  setActiveTab("disponibilidade");
                }}
              />
            )}

            {activeTab === "disponibilidade" && (
              <AvailabilityManagerView
                key="disponibilidade"
                initialEventoId={targetEventoId}
              />
            )}

            {activeTab === "formularios" && (
              <FormBuilderView
                key="formularios"
                initialEventoId={targetEventoId}
              />
            )}

            {activeTab === "leads" && <LeadsView key="leads" />}

            {activeTab === "crm" && <CrmKanbanView key="crm" />}

            {activeTab === "metas" && <GoalsView key="metas" />}

            {activeTab === "qrcode" && (
              <LinksQrCodesView
                key="qrcode"
                onOpenQrCode={(ev) => setQrCodeModalEvento(ev)}
                onOpenPublicEvent={handleOpenPublicForEvent}
                onOpenPublicPortal={handleOpenPublicGeneral}
                onUpdated={() => setRefreshCounter((c) => c + 1)}
              />
            )}

            {ENABLE_WHATSAPP_MODULE && activeTab === "whatsapp" && (
              <WhatsAppView
                key="whatsapp"
                initialPhone={targetWhatsApp?.phone}
                initialLeadName={targetWhatsApp?.leadName}
                onClearInitialPhone={() => setTargetWhatsApp(null)}
              />
            )}

            {activeTab === "pagina_publica_interna" && (
              <InternalPublicPageView key="pagina_publica_interna" />
            )}

            {activeTab === "notificacoes" && (
              <NotificationsArchiveView
                key="notificacoes"
                onBack={() => setActiveTab("dashboard")}
              />
            )}

            {activeTab === "config_empresa" && podeAcessarConfigEmpresa(getLoggedInUser()) && (
              <SettingsView
                key="empresa"
                section="empresa"
                onDataSynced={() => setRefreshCounter((c) => c + 1)}
              />
            )}

            {activeTab === "config_banco" && podeAcessarConfigBanco(getLoggedInUser()) && (
              <SettingsView
                key="banco"
                section="banco"
                onDataSynced={() => setRefreshCounter((c) => c + 1)}
              />
            )}

            {activeTab === "config_usuarios" && (
              <UsersView
                key="usuarios"
                onlySelf={!podeAcessarConfigUsuarios(getLoggedInUser())}
                onDataSynced={() => setRefreshCounter((c) => c + 1)}
              />
            )}

            {activeTab === "config_engseg" && podeAcessarConfigEngseg(getLoggedInUser()) && (
              <SettingsView
                key="engseg"
                section="engseg"
                onDataSynced={() => setRefreshCounter((c) => c + 1)}
              />
            )}

            {activeTab === "config_pwa" && <PwaSettingsView key="pwa" />}
          </main>
        </div>
      </div>

      {!isReadOnly && modalNewEventOpen && (
        <EventModal
          onClose={() => setModalNewEventOpen(false)}
          onSaved={() => {
            setModalNewEventOpen(false);
            setRefreshCounter((c) => c + 1);
            setActiveTab("eventos");
          }}
        />
      )}

      {qrCodeModalEvento && (
        <QRCodeModal
          evento={qrCodeModalEvento}
          onClose={() => setQrCodeModalEvento(null)}
          onOpenPublic={(slug) => {
            setQrCodeModalEvento(null);
            handleOpenPublicForEvent(slug);
          }}
        />
      )}
    </div>
  );
};
