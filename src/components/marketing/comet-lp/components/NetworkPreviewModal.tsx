import React, { useState, useEffect } from "react";
import { LandingPage } from "../types/landingPage";
import { saveLandingPageToStorage, syncPageWithServerPreview } from "../utils/storage";
import { cloudStore } from "@/services/cloudStorageService";
import { buildShortLpUrl, getLpPublicSlug } from "@/lib/lp-short-links";
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Globe,
  Wifi,
  QrCode,
  Sparkles,
  RefreshCw,
  Zap,
  CheckCircle2,
} from "lucide-react";
import QRCode from "qrcode";

interface NetworkPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  page: LandingPage;
  onUpdatePage?: (page: LandingPage) => void;
}

export const NetworkPreviewModal: React.FC<NetworkPreviewModalProps> = ({
  isOpen,
  onClose,
  page,
  onUpdatePage,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);
  const [qrMode, setQrMode] = useState<"public" | "preview">("public");
  const [selectedChannel, setSelectedChannel] = useState<string>("");

  // Construct origin and preview token URL
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const tokenToUse = page.previewToken || page.id;
  const versionParam =
    Math.max(
      new Date(page.updatedAt || 0).getTime() || 0,
      new Date((page as any).updated_at || 0).getTime() || 0
    ) || Date.now();
  const activeHeroModel = page.hero?.model || page.heroModel || "split_image";
  
  const previewUrl = `${origin}/preview?pageId=${page.id}&token=${tokenToUse}&v=${versionParam}`;
  const publicUrl = buildShortLpUrl({
    origin,
    slugOrId: getLpPublicSlug(page),
    source: selectedChannel || undefined,
  });
  const qrTargetUrl = qrMode === "public" ? publicUrl : previewUrl;
  const [copiedPublic, setCopiedPublic] = useState(false);

  // Persist latest page state to server preview & Sheets once when opening or when LP/version/model changes
  useEffect(() => {
    if (isOpen && page) {
      const normalizedPage: any = {
        ...page,
        heroModel: activeHeroModel,
        hero_model: activeHeroModel,
        hero: page.hero ? { ...page.hero, model: activeHeroModel } : page.hero,
      };
      cloudStore.saveLandingPageOnly(normalizedPage, { immediate: true }).catch(() => {});
      syncPageWithServerPreview(normalizedPage, { skipGasSync: true }).catch(() => {});
    }
  }, [isOpen, page?.id, versionParam, activeHeroModel]);

  // Generate QR Code dynamically
  useEffect(() => {
    if (isOpen && qrTargetUrl) {
      QRCode.toDataURL(qrTargetUrl, {
        width: 320,
        margin: 1.5,
        color: {
          dark: "#09090b",
          light: "#ffffff",
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error("Error generating QR code:", err));
    }
  }, [isOpen, qrTargetUrl]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setNotificationMsg(msg);
    setTimeout(() => setNotificationMsg(null), 3500);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    showToast("Link copiado para a área de transferência!");
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenNewTab = async () => {
    const nowIso = new Date().toISOString();
    const pageToSync: any = {
      ...page,
      heroModel: activeHeroModel,
      hero_model: activeHeroModel,
      hero: page.hero ? { ...page.hero, model: activeHeroModel } : page.hero,
      updatedAt: (page as any).updatedAt || nowIso,
      updated_at: (page as any).updated_at || (page as any).updatedAt || nowIso,
    };
    saveLandingPageToStorage(pageToSync, { immediate: true });
    await Promise.allSettled([
      cloudStore.saveLandingPageOnly(pageToSync, { immediate: true }),
      syncPageWithServerPreview(pageToSync, { skipGasSync: true }),
    ]);
    const a = document.createElement("a");
    a.href = previewUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Generate a brand-new unique test link
  const handleGenerateNewLink = async () => {
    const newToken = `lnk_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();
    const updatedPage: any = {
      ...page,
      heroModel: activeHeroModel,
      hero_model: activeHeroModel,
      hero: page.hero ? { ...page.hero, model: activeHeroModel } : page.hero,
      previewToken: newToken,
      updatedAt: nowIso,
      updated_at: nowIso,
    };

    saveLandingPageToStorage(updatedPage, { immediate: true });
    await syncPageWithServerPreview(updatedPage, { skipGasSync: true }).catch(() => {});
    if (onUpdatePage) {
      onUpdatePage(updatedPage);
    }
    showToast("⚡ Novo link e QR Code gerados com a última versão salva!");
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-950 border border-zinc-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden text-zinc-100 flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg text-white flex items-center gap-2">
                <span>Link de Teste (Preview Standalone)</span>
              </h3>
              <p className="text-xs text-zinc-400">
                Acesse a landing page em tela cheia no Chrome, Safari, celular ou outros PCs.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center font-bold transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Notification toast inside modal */}
          {notificationMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{notificationMsg}</span>
            </div>
          )}

          {/* Main Action Bar: URL, Copy, New Link, Open */}
          <div className="p-5 rounded-2xl bg-purple-950/30 border border-purple-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                  Link Direto da Última Versão Salva
                </span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                Sincronizado
              </span>
            </div>

            <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl p-2 font-mono text-xs text-zinc-300 overflow-x-auto">
              <span className="truncate flex-1 px-2 select-all">{previewUrl}</span>
              <button
                type="button"
                onClick={() => handleCopy(previewUrl)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-sans text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copiado!" : "Copiar"}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-950/50 cursor-pointer transition-all hover:scale-[1.01]"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Abrir Link Teste (Preview)</span>
              </button>

              <button
                type="button"
                onClick={handleGenerateNewLink}
                className="py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-purple-500/40 text-purple-300 hover:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                title="Gerar um novo token de preview caso ocorra algum problema no link atual"
              >
                <RefreshCw className="w-4 h-4 text-purple-400" />
                <span>Gerar Novo Link</span>
              </button>
            </div>
          </div>

          {/* Official Public URL Box (Ready for Instagram, Facebook, Ads) */}
          <div className="p-5 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Link Curto Público (Instagram, Facebook, WhatsApp)
                </span>
              </div>
              <select
                value={selectedChannel}
                onChange={(e) => setSelectedChannel(e.target.value)}
                className="text-[11px] bg-zinc-900 border border-emerald-500/40 text-emerald-200 rounded-lg px-2 py-1 outline-none cursor-pointer"
                title="Escolha um canal para incluir o sufixo curto na URL e QR Code"
              >
                <option value="">Link direto da LP</option>
                <option value="instagram">Instagram (-instagram)</option>
                <option value="facebook">Facebook (-facebook)</option>
                <option value="whatsapp">WhatsApp (-whatsapp)</option>
                <option value="google-ads">Google Ads (-google-ads)</option>
                <option value="direto">Direto (-direto)</option>
              </select>
            </div>

            <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl p-2 font-mono text-xs text-zinc-300 overflow-x-auto">
              <span className="truncate flex-1 px-2 select-all text-emerald-200">{publicUrl}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(publicUrl);
                  setCopiedPublic(true);
                  showToast("Link Curto copiado com sucesso!");
                  setTimeout(() => setCopiedPublic(false), 2500);
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-sans text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
              >
                {copiedPublic ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPublic ? "Copiado!" : "Copiar Link"}</span>
              </button>
            </div>

            <div className="flex gap-2 pt-1">
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-emerald-500/40 text-emerald-300 hover:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                <span>Abrir Link Público Oficial em Nova Aba</span>
              </a>
            </div>
          </div>

          {/* QR Code & Mobile Testing Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Left: QR Code */}
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 flex flex-col items-center text-center space-y-3">
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-200">
                  <QrCode className="w-4 h-4 text-emerald-400" />
                  <span>QR Code</span>
                </div>
                <div className="inline-flex rounded-lg bg-zinc-950 p-0.5 border border-zinc-800 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setQrMode("public")}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      qrMode === "public" ? "bg-emerald-600 text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Link Curto
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode("preview")}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      qrMode === "preview" ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Teste
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-white shadow-xl">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code"
                    className="w-40 h-40 object-contain rounded-lg"
                  />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center text-zinc-400 text-xs">
                    Gerando QR Code...
                  </div>
                )}
              </div>

              <p className="text-[11px] text-zinc-400 leading-tight truncate max-w-full font-mono">
                {qrMode === "public" ? publicUrl.replace(/^https?:\/\//, "") : "Preview Teste"}
              </p>
            </div>

            {/* Right: Auto-Sync Instructions */}
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-200 mb-2">
                  <Zap className="w-4 h-4 text-purple-400" />
                  <span>Sincronização & Atualizações</span>
                </div>

                <ul className="space-y-2 text-xs text-zinc-300">
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600/30 text-purple-300 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      <strong>Sempre a Última Versão:</strong> O link carrega os dados salvos mais recentes da sua página.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600/30 text-purple-300 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong>Atualizou algo no editor?</strong> Ao atualizar a aba do teste (F5/Reload), as novas edições são exibidas automaticamente.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600/30 text-purple-300 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      <strong>Link com problemas?</strong> Clique em <em>"Gerar Novo Link"</em> acima para criar um novo endereço de acesso instantaneamente.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-850 flex items-center justify-between text-xs">
                <span className="text-zinc-400">Status da Página:</span>
                <span className="font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Sincronizado</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-900/60 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
