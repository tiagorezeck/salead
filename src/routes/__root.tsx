import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { cloudStore, purgeLegacyBusinessLocalStorage } from "@/services/cloudStorageService";
import { OfflineIndicator } from "@/components/pwa-install-button";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-white px-4">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-6xl font-black text-purple-400 font-display">404</h1>
        <h2 className="text-xl font-bold text-zinc-100">Página não encontrada</h2>
        <p className="text-xs text-zinc-400">O link acessado não está disponível ou foi alterado.</p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
            className="inline-flex items-center justify-center rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-bold text-white shadow-lg cursor-pointer transition-all"
          >
            Recarregar Página
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            className="inline-flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-xs font-bold text-zinc-300 border border-zinc-700 cursor-pointer transition-all"
          >
            Voltar
          </button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    const path = window.location.pathname || "";
    const isPublicAgendaRoute =
      path === "/agendar" || path.startsWith("/agendar/") || path === "/obrigado";
    const isStandaloneAgendaAtiva =
      path === "/agenda-ativa" || path.startsWith("/agenda-ativa/");

    if (!isPublicAgendaRoute && !isStandaloneAgendaAtiva) {
      const theme = localStorage.getItem("comet_theme");
      if (theme === "light") {
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
      } else {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
      }
    }

    const isInternalAdminRoute =
      path === "/" ||
      path === "/login" ||
      path === "/app" ||
      path.startsWith("/app/") ||
      path === "/agenda-ativa" ||
      path.startsWith("/agenda-ativa/") ||
      path === "/preview" ||
      path.startsWith("/preview/") ||
      path === "/playbook" ||
      path.startsWith("/playbook/");

    const isPublicConsumerRoute = !isInternalAdminRoute;

    purgeLegacyBusinessLocalStorage();
    if (!isPublicConsumerRoute) {
      cloudStore.startRealtimeEngine();
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <OfflineIndicator />
    </QueryClientProvider>
  );
}