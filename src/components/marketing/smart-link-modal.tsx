"use client";

import React, { useState, useMemo, useEffect } from "react";
import { X, Copy, Check, Link as LinkIcon, Globe, Target, Sparkles, ExternalLink, Wand2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { SMART_LINK_SOURCES } from "@/lib/link-generator";
import {
  buildShortLpUrl,
  generateShortLpSlug,
  getLpPublicSlug,
  normalizeSlugBasic,
} from "@/lib/lp-short-links";
import { cn } from "@/lib/utils";
import { saveLandingPageToStorage, syncPageWithServerPreview, loadSavedLandingPages } from "./comet-lp/utils/storage";
import { cloudStore } from "@/services/cloudStorageService";

interface SmartLinkModalProps {
  lpId: string;
  lpName: string;
  slug?: string;
  lp?: any;
  isExternal?: boolean;
  externalUrl?: string;
  surveyId?: string | null;
  onClose: () => void;
}

export function SmartLinkModal({ lpId, lpName, slug, lp, isExternal, externalUrl, onClose }: SmartLinkModalProps) {
  const [linkType, setLinkType] = useState<"traffic" | "action">("traffic");
  const [form, setForm] = useState({
    source: SMART_LINK_SOURCES[0], // "Instagram"
    campaign: "",
    content: "",
    term: "",
  });

  const [copied, setCheckCopied] = useState(false);
  const [savingSlug, setSavingSlug] = useState(false);

  const pickLpTs = (item: any) =>
    Math.max(
      new Date(item?.updatedAt || 0).getTime() || 0,
      new Date(item?.updated_at || 0).getTime() || 0,
      new Date(item?.createdAt || 0).getTime() || 0
    );

  // Identifica e sincroniza o objeto mais recente da LP (comparando timestamp do cloudStore com a prop)
  const resolvedLP = useMemo(() => {
    let best: any = lp || null;
    if (typeof window !== "undefined") {
      try {
        const db = cloudStore.getState();
        const candidates: any[] = [];
        if (db.activePreviewPage) candidates.push(db.activePreviewPage);
        if (Array.isArray(db.landingPages)) candidates.push(...db.landingPages);
        const saved = loadSavedLandingPages();
        if (Array.isArray(saved)) candidates.push(...saved);

        for (const cand of candidates) {
          if (!cand) continue;
          const isMatch =
            cand.id === lpId ||
            cand.originalId === lpId ||
            (slug && cand.slug === slug) ||
            cand.slug === lpId ||
            (lp?.id && cand.id === lp.id);
          if (!isMatch) continue;
          if (!best || pickLpTs(cand) >= pickLpTs(best)) {
            best = cand;
          }
        }
      } catch {}
    }
    return best;
  }, [lp, lpId, slug]);

  const isExt = Boolean(isExternal || lp?.isExternal || resolvedLP?.isExternal || externalUrl || lp?.externalUrl || resolvedLP?.externalUrl);

  const defaultPublicSlug = useMemo(
    () => getLpPublicSlug(resolvedLP || lp || { id: lpId, name: lpName, slug }, lpId),
    [resolvedLP, lp, lpId, lpName, slug]
  );

  const [customSlugInput, setCustomSlugInput] = useState(defaultPublicSlug);

  useEffect(() => {
    setCustomSlugInput(defaultPublicSlug);
  }, [defaultPublicSlug]);

  const activeSlug = useMemo(() => {
    return normalizeSlugBasic(customSlugInput) || defaultPublicSlug;
  }, [customSlugInput, defaultPublicSlug]);

  const suggestedCompactSlug = useMemo(
    () => generateShortLpSlug(lpName || activeSlug || "lp"),
    [lpName, activeSlug]
  );

  const isSlugDirty = Boolean(
    activeSlug && activeSlug !== normalizeSlugBasic(String(resolvedLP?.slug || lp?.slug || slug || ""))
  );

  // Garante que a versão mais recente da LP (com seu Modelo Hero) esteja salva na nuvem ao abrir o modal
  useEffect(() => {
    const target = resolvedLP || lp;
    if (target) {
      try {
        const model = target.hero?.model || target.heroModel || target.hero_model || "split_image";
        const normalizedTarget = {
          ...target,
          heroModel: model,
          hero_model: model,
          hero: target.hero ? { ...target.hero, model } : { model },
        };
        cloudStore.saveLandingPageOnly(normalizedTarget, { immediate: true }).catch(() => {});
        syncPageWithServerPreview(normalizedTarget, { skipGasSync: true }).catch(() => {});
      } catch {}
    }
  }, [resolvedLP, lp]);

  const generatedUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return buildShortLpUrl({
      origin,
      slugOrId: activeSlug,
      source: form.source,
      linkType,
      campaign: form.campaign,
      content: form.content,
      term: form.term,
    });
  }, [activeSlug, form.source, form.campaign, form.content, form.term, linkType]);

  const handleSaveSlug = async (slugToPersist?: string) => {
    const finalSlug = normalizeSlugBasic(slugToPersist || activeSlug);
    if (!finalSlug) {
      toast.error("Informe um slug válido.");
      return;
    }

    const target = resolvedLP || lp;
    if (!target) return;

    setSavingSlug(true);
    try {
      const nowIso = new Date().toISOString();
      const model = target.hero?.model || target.heroModel || target.hero_model || "split_image";
      const updatedTarget: any = {
        ...target,
        slug: finalSlug,
        heroModel: model,
        hero_model: model,
        hero: target.hero ? { ...target.hero, model } : { model },
        updatedAt: nowIso,
        updated_at: nowIso,
        ...(target.config && typeof target.config === "object"
          ? { config: { ...target.config, slug: finalSlug } }
          : {}),
      };

      saveLandingPageToStorage(updatedTarget, { immediate: true });
      await Promise.allSettled([
        cloudStore.saveLandingPageOnly(updatedTarget, { immediate: true }),
        syncPageWithServerPreview(updatedTarget),
        fetch(`/api/landing-pages/${encodeURIComponent(updatedTarget.id || lpId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedTarget),
        }),
      ]);
      setCustomSlugInput(finalSlug);
      toast.success(`Link curto salvo: /${finalSlug}`);
    } catch {
      toast.error("Não foi possível salvar o novo slug.");
    } finally {
      setSavingSlug(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(generatedUrl);
    setCheckCopied(true);
    toast.success("Link curto copiado para a área de transferência!");
    setTimeout(() => setCheckCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-[110] flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card border border-border rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden text-card-foreground max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <LinkIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-foreground">Gerador de Links Curtos & QR Code</h2>
                {isExt && (
                  <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    LP Externa
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate max-w-md">
                Página: <span className="text-foreground font-semibold">{lpName}</span>
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="h-8 w-8 rounded-full border border-border hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Seleção do Tipo de Link (Divulgação vs Botão de Cadastro) */}
          <div className="px-6 pt-5 pb-3 bg-muted/10 border-b border-border">
            <label className="text-[11px] font-bold text-foreground uppercase tracking-wider block mb-2">
              Finalidade do Link:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLinkType("traffic")}
                className={cn(
                  "p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3",
                  linkType === "traffic"
                    ? "bg-primary/10 border-primary text-foreground ring-1 ring-primary/30"
                    : "bg-background border-border hover:border-primary/40 text-muted-foreground"
                )}
              >
                <div className={cn("p-2 rounded-xl shrink-0", linkType === "traffic" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  <Globe className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <span>1. Link de Divulgação (Tráfego)</span>
                    {linkType === "traffic" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    Gera <strong>/{activeSlug}-canal</strong> sem parâmetros visíveis. Registra a origem automaticamente e abre a página.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLinkType("action")}
                className={cn(
                  "p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3",
                  linkType === "action"
                    ? "bg-primary/10 border-primary text-foreground ring-1 ring-primary/30"
                    : "bg-background border-border hover:border-primary/40 text-muted-foreground"
                )}
              >
                <div className={cn("p-2 rounded-xl shrink-0", linkType === "action" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  <Target className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <span>2. Link do Botão CTA (Cadastro/Pesquisa)</span>
                    {linkType === "action" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    Gera <strong>/{activeSlug}-canal-cadastro</strong> para ir direto ao formulário ou pesquisa vinculada com origem rastreada.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Formulário de Parâmetros e Visualização do Link */}
          <div className="p-6 grid md:grid-cols-12 gap-6 items-start">
            
            {/* Lado Esquerdo: Slug Curto + Inputs de Origem e Campanha */}
            <div className="md:col-span-6 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-foreground">Link Base da LP (Slug)</label>
                  {activeSlug !== suggestedCompactSlug && (
                    <button
                      type="button"
                      onClick={() => setCustomSlugInput(suggestedCompactSlug)}
                      className="text-[10px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Wand2 className="h-3 w-3" /> Encurtar ({suggestedCompactSlug})
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={customSlugInput}
                    onChange={(e) => setCustomSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
                    placeholder="mentoria-de-lideranca"
                    className="flex-1 bg-background border border-border focus:border-primary rounded-xl px-3.5 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground outline-none transition-colors shadow-sm"
                  />
                  {isSlugDirty && (
                    <button
                      type="button"
                      disabled={savingSlug}
                      onClick={() => handleSaveSlug()}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      {savingSlug ? "..." : "Salvar"}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground flex items-center justify-between">
                  <span>Canal / Origem do Tráfego</span>
                  <span className="text-[10px] text-primary font-semibold">No link com hífen</span>
                </label>
                <select 
                  value={form.source}
                  onChange={e => setForm({...form, source: e.target.value})}
                  className="w-full bg-background border border-border focus:border-primary rounded-xl px-3.5 py-2.5 text-xs text-foreground outline-none transition-colors cursor-pointer shadow-sm"
                >
                  {SMART_LINK_SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <p className="text-[10px] text-muted-foreground">
                  Define o sufixo da URL (ex: -instagram, -whatsapp, -direto) atribuído ao Lead no CRM.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">Nome da Campanha (Opcional)</label>
                <input 
                  placeholder="Deixe vazio para link 100% limpo"
                  value={form.campaign}
                  onChange={e => setForm({...form, campaign: e.target.value})}
                  className="w-full bg-background border border-border focus:border-primary rounded-xl px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors shadow-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">Identificador do Criativo (Opcional)</label>
                <input 
                  placeholder="Ex: video_01, banner_feed"
                  value={form.content}
                  onChange={e => setForm({...form, content: e.target.value})}
                  className="w-full bg-background border border-border focus:border-primary rounded-xl px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors shadow-sm"
                />
              </div>
            </div>

            {/* Lado Direito: Preview do Link e QR Code */}
            <div className="md:col-span-6 flex flex-col items-center bg-muted/20 border border-border rounded-2xl p-5 space-y-4">
              
              <div className="w-full flex items-center justify-between">
                <span className="text-[11px] font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Link Curto Pronto
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {form.source}
                </span>
              </div>

              {/* Container do Link com Botão de Cópia */}
              <div className="w-full space-y-2">
                <div className="p-3 bg-background border border-border rounded-xl flex items-center gap-2 shadow-sm">
                  <span className="flex-1 text-[11px] font-mono truncate text-foreground select-all">
                    {generatedUrl}
                  </span>
                  <button 
                    type="button"
                    onClick={copyToClipboard} 
                    className={cn(
                      "px-3 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shrink-0",
                      copied ? "bg-emerald-600 text-white" : "bg-primary hover:bg-primary/90 text-primary-foreground"
                    )}
                    title="Copiar Link"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copiado!" : "Copiar"}</span>
                  </button>

                  <button 
                    type="button"
                    onClick={async () => {
                      const target = resolvedLP || lp;
                      if (target) {
                        try {
                          const model = target.hero?.model || target.heroModel || target.hero_model || "split_image";
                          const normalizedTarget = {
                            ...target,
                            slug: activeSlug,
                            heroModel: model,
                            hero_model: model,
                            hero: target.hero ? { ...target.hero, model } : { model },
                          };
                          saveLandingPageToStorage(normalizedTarget, { immediate: true });
                          await Promise.allSettled([
                            cloudStore.saveLandingPageOnly(normalizedTarget, { immediate: true }),
                            syncPageWithServerPreview(normalizedTarget, { skipGasSync: true }),
                          ]);
                        } catch {}
                      }
                      const a = document.createElement("a");
                      a.href = generatedUrl;
                      a.target = "_blank";
                      a.rel = "noopener noreferrer";
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    }}
                    className="px-3 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground border border-border transition-all cursor-pointer shadow-sm shrink-0"
                    title="Abrir e testar no navegador em nova aba"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-primary" />
                    <span>Testar</span>
                  </button>
                </div>

                <div className="p-2.5 bg-muted/40 rounded-xl text-[10px] text-muted-foreground space-y-1">
                  <div className="flex items-center gap-1 text-foreground font-semibold">
                    <span>Como funciona este link curto:</span>
                  </div>
                  {linkType === "traffic" ? (
                    <p>
                      Compartilhe na bio ou anúncio do <strong>{form.source}</strong>. A visita e o lead são identificados automaticamente pelo caminho curto sem poluir o endereço.
                    </p>
                  ) : (
                    <p>
                      Cole este link no <strong>botão de ação (CTA)</strong> ou material impresso. Ele abre direto o cadastro/pesquisa atribuído à origem <strong>[{form.source}]</strong>.
                    </p>
                  )}
                </div>
              </div>

              {/* QR Code */}
              <div className="flex items-center gap-4 pt-2">
                <div className="p-2.5 bg-white rounded-2xl shadow-md border border-zinc-200">
                  <QRCodeSVG value={generatedUrl} size={96} />
                </div>
                <div className="text-[10px] text-muted-foreground space-y-1 max-w-[175px]">
                  <span className="font-bold text-foreground block">QR Code Curto Rastreado</span>
                  <p>Codifica diretamente o endereço curto deste canal para leitura rápida no celular.</p>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-muted/30 border-t border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            <span>Sincronização em tempo real com o CRM e Métricas de Conversão</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-all cursor-pointer shadow-sm"
          >
            Concluir
          </button>
        </div>

      </div>
    </div>
  );
}