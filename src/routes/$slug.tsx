"use client";

import { createFileRoute, useParams } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { PublicLPPageView } from "./lp.$id";
import { RESERVED_ROOT_SLUGS, normalizeSlugBasic } from "@/lib/lp-short-links";

function ShortLpNotFoundCard({ slug }: { slug: string }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl relative overflow-hidden">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-800/80 border border-zinc-700/50 text-purple-400 flex items-center justify-center shadow-inner">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-zinc-100">Página não encontrada</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            O link curto <span className="text-purple-400 font-mono font-medium">"/{slug}"</span> não está ativo ou foi alterado.
          </p>
        </div>
        <div className="pt-2 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 text-xs font-bold transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>
        </div>
      </div>
    </div>
  );
}

function ShortLPPage() {
  const { slug } = useParams({ from: "/$slug" });
  const normalized = normalizeSlugBasic(slug);
  const looksLikeAsset = /\.(svg|png|jpe?g|webp|gif|ico|css|js|mjs|json|map|txt|xml|woff2?)$/i.test(slug);

  if (!slug || looksLikeAsset || RESERVED_ROOT_SLUGS.has(normalized)) {
    return <ShortLpNotFoundCard slug={slug || ""} />;
  }

  return <PublicLPPageView idOrSlug={slug} />;
}

export const Route = createFileRoute("/$slug")({
  component: ShortLPPage,
  errorComponent: () => (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-5 shadow-2xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-800/80 border border-zinc-700/50 text-purple-400 flex items-center justify-center">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-zinc-100">Erro ao carregar página</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Ocorreu uma instabilidade momentânea ao carregar os dados desta Landing Page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== "undefined") window.location.reload();
          }}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all cursor-pointer"
        >
          Tentar Novamente
        </button>
      </div>
    </div>
  ),
});
