import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { AgendaAtivaModule } from "@/modules/agenda-ativa/AgendaAtivaModule";
import type { ActiveTab } from "@/modules/agenda-ativa/components/layout/Sidebar";

export const Route = createFileRoute("/agenda-ativa")({
  component: AgendaAtivaStandalonePage,
  validateSearch: (search: Record<string, unknown>) => ({
    tab: (search.tab as ActiveTab) || undefined,
  }),
});

function AgendaAtivaStandalonePage() {
  const navigate = useNavigate();
  const { tab } = useSearch({ from: "/agenda-ativa" });

  return (
    <AgendaAtivaModule
      mode="standalone"
      embedded={false}
      initialTab={tab || "dashboard"}
      onBackToSalead={() => navigate({ to: "/app/dashboard" })}
    />
  );
}
