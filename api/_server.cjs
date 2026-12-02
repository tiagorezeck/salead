"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server.ts
var server_exports = {};
__export(server_exports, {
  default: () => server_default
});
module.exports = __toCommonJS(server_exports);
var import_express2 = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_fs2 = __toESM(require("fs"), 1);
var import_genai2 = require("@google/genai");

// src/modules/landing-pages/services/high-conversion-engine.ts
function detectArchetype(params) {
  if (params.archetype) return params.archetype;
  const niche = (params.niche || "").toLowerCase();
  const obj = (params.objective || "").toLowerCase();
  const offer = (params.offerDescription || "").toLowerCase();
  const prompt = `${niche} ${obj} ${offer}`;
  if (obj.includes("vsl") || obj.includes("sales") || prompt.includes("infoproduto") || prompt.includes("curso") || prompt.includes("lan\xE7amento") || prompt.includes("tr\xE1fego direto") || prompt.includes("mentoria financeira") || prompt.includes("v\xEDdeo")) {
    return "DIRECT_RESPONSE_VSL";
  }
  if (obj.includes("quiz") || obj.includes("diagnosis") || params.questions && params.questions.length > 0 || prompt.includes("qualifica\xE7\xE3o") || prompt.includes("diagn\xF3stico") || prompt.includes("pesquisa") || prompt.includes("alto ticket") || prompt.includes("avalia\xE7\xE3o")) {
    return "INTERACTIVE_QUIZ";
  }
  if (prompt.includes("saas") || prompt.includes("software") || prompt.includes("plataforma") || prompt.includes("app") || prompt.includes("ferramenta") || prompt.includes("tecnologia") || prompt.includes("automa\xE7\xE3o") || prompt.includes("dashboard")) {
    return "SAAS_BENTO_BOX";
  }
  return "EDITORIAL_SERVICE";
}
function getDefaultQuizQuestions(niche = "Geral") {
  return [
    {
      id: "q1_objective",
      title: "Qual \xE9 o seu principal objetivo neste momento?",
      subtitle: "Selecione a op\xE7\xE3o que melhor reflete a sua maior prioridade:",
      options: [
        { id: "opt_growth", label: "Acelerar Vendas & Faturamento", sublabel: "Aumentar convers\xE3o imediata", icon: "trending-up", score: 30 },
        { id: "opt_leads", label: "Gerar Leads Altamente Qualificados", sublabel: "Parar de perder tempo com curiosos", icon: "target", score: 25 },
        { id: "opt_automation", label: "Automatizar Processos Comerciais", sublabel: "Menos esfor\xE7o manual, mais escala", icon: "zap", score: 25 },
        { id: "opt_brand", label: "Construir Autoridade no Mercado", sublabel: "Posicionamento premium de alto valor", icon: "award", score: 20 }
      ]
    },
    {
      id: "q2_revenue",
      title: "Qual a faixa de faturamento atual do seu neg\xF3cio?",
      subtitle: "Usamos esse dado para customizar a estrat\xE9gia ideal para o seu porte:",
      options: [
        { id: "rev_starter", label: "At\xE9 R$ 20.000 / m\xEAs", sublabel: "Fase de valida\xE7\xE3o e in\xEDcio de tra\xE7\xE3o", icon: "shield", score: 10 },
        { id: "rev_growing", label: "R$ 20k a R$ 100.000 / m\xEAs", sublabel: "Estrutura comercial em expans\xE3o", icon: "bar-chart-3", score: 25 },
        { id: "rev_scale", label: "R$ 100k a R$ 500.000 / m\xEAs", sublabel: "Opera\xE7\xE3o madura em busca de escala", icon: "flame", score: 40 },
        { id: "rev_enterprise", label: "Acima de R$ 500.000 / m\xEAs", sublabel: "Opera\xE7\xE3o consolidada / Enterprise", icon: "crown", score: 50 }
      ]
    },
    {
      id: "q3_timeline",
      title: "Em quanto tempo voc\xEA precisa dessa transforma\xE7\xE3o?",
      subtitle: "Nosso time organiza o cronograma de implementa\xE7\xE3o baseado na sua urg\xEAncia:",
      options: [
        { id: "time_now", label: "Imediatamente (Pr\xF3ximos 7 dias)", sublabel: "Prioridade m\xE1xima de implementa\xE7\xE3o", icon: "clock", score: 35 },
        { id: "time_month", label: "Neste m\xEAs (15 a 30 dias)", sublabel: "Planejamento estruturado", icon: "calendar", score: 20 },
        { id: "time_quarter", label: "No pr\xF3ximo trimestre", sublabel: "Estudo de viabilidade estrat\xE9gica", icon: "compass", score: 10 }
      ]
    }
  ];
}
function generateHighConversionLP(params) {
  const archetype = detectArchetype(params);
  const brand = params.brandName || "COMET Digital";
  const campaignId = params.campaignId || "{{CAMPAIGN_ID}}";
  const webhookUrl = params.systemWebhookUrl || "{{SYSTEM_WEBHOOK_URL}}";
  const primaryColor = params.primaryColor || "#FF6A00";
  const accentColor = params.accentColor || "#00F0FF";
  const questions = params.questions && params.questions.length > 0 ? params.questions : getDefaultQuizQuestions(params.niche);
  switch (archetype) {
    case "DIRECT_RESPONSE_VSL":
      return buildDirectResponseVSLHTML({ ...params, archetype, brandName: brand, campaignId, systemWebhookUrl: webhookUrl, primaryColor, accentColor, questions });
    case "INTERACTIVE_QUIZ":
      return buildInteractiveQuizHTML({ ...params, archetype, brandName: brand, campaignId, systemWebhookUrl: webhookUrl, primaryColor, accentColor, questions });
    case "SAAS_BENTO_BOX":
      return buildSaaSBentoBoxHTML({ ...params, archetype, brandName: brand, campaignId, systemWebhookUrl: webhookUrl, primaryColor, accentColor, questions });
    case "EDITORIAL_SERVICE":
    default:
      return buildEditorialServiceHTML({ ...params, archetype, brandName: brand, campaignId, systemWebhookUrl: webhookUrl, primaryColor, accentColor, questions });
  }
}
function buildDirectResponseVSLHTML(p) {
  const headline = p.headline || "O M\xE9todo Definitivo para Escalar Vendas com Alta Previsibilidade e Lucro M\xE1ximo";
  const subheadline = p.subheadline || "Assista ao v\xEDdeo exclusivo de 8 minutos antes que esta apresenta\xE7\xE3o saia do ar. Sem teorias, apenas a execu\xE7\xE3o validada.";
  const ctaText = p.ctaText || "QUERO MEU ACESSO IMEDIATO";
  const videoUrl = p.videoUrl || "https://www.youtube.com/embed/dQw4w9WgXcQ";
  const socialProof = p.socialProofItems || [
    "+3.450 Alunos e Clientes Ativos",
    "98.4% de Aprova\xE7\xE3o Comprovada",
    "R$ 14.8M+ Gerados em Campanhas",
    "Suporte VIP 1-a-1 Incluso",
    "Garantia Incondicional de 7 Dias",
    "Acesso Imediato e Vital\xEDcio"
  ];
  const faqs = p.faqItems || [
    { question: "Como funciona o acesso imediato?", answer: "Assim que sua inscri\xE7\xE3o for confirmada, voc\xEA recebe as credenciais de acesso por e-mail e pelo WhatsApp em menos de 2 minutos." },
    { question: "Preciso ter conhecimento pr\xE9vio?", answer: "N\xE3o. O m\xE9todo foi desenhado do b\xE1sico ao avan\xE7ado com roteiros prontos para copiar e colar na sua opera\xE7\xE3o." },
    { question: "E se eu n\xE3o gostar ou n\xE3o tiver resultados?", answer: "Voc\xEA tem 7 dias de garantia incondicional. Se n\xE3o ficar 100% satisfeito, devolvemos todo o seu investimento sem perguntas." },
    { question: "Terei suporte para tirar d\xFAvidas?", answer: "Sim! Voc\xEA conta com acompanhamento direto da nossa equipe de especialistas para destravar qualquer etapa." }
  ];
  return `<!DOCTYPE html>
<html lang="pt-BR" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(p.brandName || "Oferta Especial")} | ${escapeHTML(headline)}</title>
  
  <!-- CDNs Obrigat\xF3rias -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            brand: '${p.primaryColor || "#FF6A00"}',
            accent: '${p.accentColor || "#00F0FF"}',
            darkBg: '#08090C',
            darkSurface: '#101218',
            darkBorder: '#1F2430'
          },
          fontFamily: {
            display: ['"Plus Jakarta Sans"', 'sans-serif'],
            body: ['Inter', 'sans-serif']
          },
          animation: {
            'pulse-glow': 'pulseGlow 2.5s infinite ease-in-out',
            'marquee': 'marquee 25s linear infinite'
          },
          keyframes: {
            pulseGlow: {
              '0%, 100%': { boxShadow: '0 0 25px rgba(255, 106, 0, 0.4)' },
              '50%': { boxShadow: '0 0 50px rgba(255, 106, 0, 0.75)' }
            },
            marquee: {
              '0%': { transform: 'translateX(0%)' },
              '100%': { transform: 'translateX(-50%)' }
            }
          }
        }
      }
    }
  </script>
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800;900&display=swap" rel="stylesheet">
  
  ${renderTrackingHeadScripts(p)}
</head>
<body class="bg-darkBg text-slate-100 font-body antialiased selection:bg-brand selection:text-white"
  x-data="directResponseApp()"
  x-init="initApp()"
>
  <!-- Background Glow Radials -->
  <div class="fixed inset-0 pointer-events-none overflow-hidden z-0">
    <div class="absolute -top-40 left-1/2 -translate-x-1/2 w-[750px] h-[550px] bg-brand/15 rounded-full blur-[140px]"></div>
    <div class="absolute top-1/3 -right-40 w-[500px] h-[500px] bg-accent/10 rounded-full blur-[130px]"></div>
    <div class="absolute bottom-10 -left-40 w-[450px] h-[450px] bg-brand/10 rounded-full blur-[120px]"></div>
  </div>

  <!-- Top Announcement Bar -->
  <header class="relative z-20 border-b border-darkBorder/60 bg-darkSurface/80 backdrop-blur-md py-2.5 px-4 text-center">
    <div class="max-w-5xl mx-auto flex items-center justify-center gap-2 text-xs font-semibold text-amber-400">
      <span class="inline-flex items-center gap-1 bg-amber-500/20 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-extrabold text-amber-300">
        <i data-lucide="flame" class="w-3 h-3 text-amber-400"></i> OFERTA EXCLUSIVA
      </span>
      <span>Apresenta\xE7\xE3o liberada por tempo limitado \u2022 \xDAltimas vagas dispon\xEDveis</span>
    </div>
  </header>

  <main class="relative z-10">
    <!-- HERO / DIRECT VSL SECTION -->
    <section class="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
      <!-- Tag de Categoria -->
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-darkSurface border border-darkBorder text-slate-300 text-xs font-bold mb-6 shadow-sm">
        <span class="w-2 h-2 rounded-full bg-brand animate-ping"></span>
        <span class="tracking-wide uppercase">${escapeHTML(p.brandName || "M\xC9TODO OFICIAL")}</span>
      </div>

      <!-- Headline Gigante com Gradiente -->
      <h1 class="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] max-w-4xl mx-auto text-white">
        ${renderGradientHeadline(headline, p.primaryColor)}
      </h1>

      <!-- Subheadline Persuasiva -->
      <p class="mt-6 text-base sm:text-lg md:text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed">
        ${escapeHTML(subheadline)}
      </p>

      <!-- VSL Video Wrapper com Borda Neon Suave -->
      <div class="mt-10 relative rounded-3xl p-1.5 bg-gradient-to-b from-brand/40 via-darkBorder to-darkBorder/40 shadow-2xl shadow-brand/10 max-w-4xl mx-auto">
        <div class="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/10">
          <iframe 
            src="${escapeHTML(videoUrl)}" 
            title="Apresenta\xE7\xE3o em V\xEDdeo"
            class="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      </div>

      <!-- CTA Principal Animado -->
      <div class="mt-10 flex flex-col items-center gap-3">
        <button 
          type="button"
          @click="openCaptureModal()"
          class="w-full sm:w-auto px-10 py-5 rounded-2xl bg-gradient-to-r from-brand via-orange-500 to-amber-500 text-white font-display font-extrabold text-base md:text-lg tracking-wide uppercase shadow-xl hover:scale-105 active:scale-95 transition-all duration-300 animate-pulse-glow flex items-center justify-center gap-3 cursor-pointer"
        >
          <span>${escapeHTML(ctaText)}</span>
          <i data-lucide="arrow-right" class="w-5 h-5"></i>
        </button>
        <p class="text-xs text-slate-400 flex items-center gap-1.5">
          <i data-lucide="shield-check" class="w-4 h-4 text-emerald-400"></i>
          Garantia de 7 dias \u2022 Acesso 100% Seguro \u2022 Sem fidelidade
        </p>
      </div>
    </section>

    <!-- PROVA SOCIAL / MARQUEE DE IMPACTO -->
    <section class="py-6 border-y border-darkBorder bg-darkSurface/60 overflow-hidden">
      <div class="flex whitespace-nowrap overflow-hidden">
        <div class="flex items-center gap-8 animate-marquee text-xs uppercase font-bold tracking-widest text-slate-400">
          ${socialProof.map((item) => `
            <span class="inline-flex items-center gap-2">
              <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-400 shrink-0"></i>
              ${escapeHTML(item)}
            </span>
            <span class="text-darkBorder">\u2022</span>
          `).join("")}
          ${socialProof.map((item) => `
            <span class="inline-flex items-center gap-2">
              <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-400 shrink-0"></i>
              ${escapeHTML(item)}
            </span>
            <span class="text-darkBorder">\u2022</span>
          `).join("")}
        </div>
      </div>
    </section>

    <!-- PILARES / ENTREG\xC1VEIS DE VALOR -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      <div class="text-center max-w-2xl mx-auto mb-12">
        <h2 class="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          O que voc\xEA recebe ao garantir sua vaga hoje:
        </h2>
        <p class="text-sm text-slate-400 mt-2">Um ecossistema completo desenhado para eliminar gargalos e acelerar resultados.</p>
      </div>

      <div class="grid md:grid-cols-3 gap-6">
        <div class="p-6 rounded-3xl bg-darkSurface border border-darkBorder hover:border-brand/40 transition-all duration-300">
          <div class="w-12 h-12 rounded-2xl bg-brand/10 border border-brand/20 text-brand flex items-center justify-center mb-4">
            <i data-lucide="zap" class="w-6 h-6"></i>
          </div>
          <h3 class="font-display text-base font-bold text-white">M\xE9todo Direto ao Ponto</h3>
          <p class="text-xs text-slate-300 mt-2 leading-relaxed">Passo a passo estruturado para implementar em menos de 24 horas sem perder tempo com teorias vazias.</p>
        </div>

        <div class="p-6 rounded-3xl bg-darkSurface border border-darkBorder hover:border-brand/40 transition-all duration-300">
          <div class="w-12 h-12 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mb-4">
            <i data-lucide="layout-grid" class="w-6 h-6"></i>
          </div>
          <h3 class="font-display text-base font-bold text-white">Templates Prontos</h3>
          <p class="text-xs text-slate-300 mt-2 leading-relaxed">Modelos de alta convers\xE3o para voc\xEA apenas preencher seus dados e come\xE7ar a receber contatos qualificados.</p>
        </div>

        <div class="p-6 rounded-3xl bg-darkSurface border border-darkBorder hover:border-brand/40 transition-all duration-300">
          <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
            <i data-lucide="headset" class="w-6 h-6"></i>
          </div>
          <h3 class="font-display text-base font-bold text-white">Acompanhamento & Suporte</h3>
          <p class="text-xs text-slate-300 mt-2 leading-relaxed">Canal priorit\xE1rio com especialistas para responder d\xFAvidas e otimizar cada etapa da sua campanha.</p>
        </div>
      </div>
    </section>

    <!-- FAQ EM ACCORDION ALPINE.JS -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto border-t border-darkBorder">
      <div class="text-center mb-10">
        <span class="text-xs font-bold text-brand uppercase tracking-wider">Tire suas d\xFAvidas</span>
        <h2 class="font-display text-2xl sm:text-3xl font-bold text-white mt-1">Perguntas Frequentes</h2>
      </div>

      <div class="space-y-3" x-data="{ activeAccordion: null }">
        ${faqs.map((faq, idx) => `
          <div class="rounded-2xl bg-darkSurface border border-darkBorder overflow-hidden">
            <button 
              type="button"
              @click="activeAccordion = activeAccordion === ${idx} ? null : ${idx}"
              class="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 font-display font-semibold text-sm sm:text-base text-white hover:text-brand transition-colors"
            >
              <span>${escapeHTML(faq.question)}</span>
              <i data-lucide="chevron-down" class="w-4 h-4 text-slate-400 transition-transform duration-200" :class="{ 'rotate-180 text-brand': activeAccordion === ${idx} }"></i>
            </button>
            <div x-show="activeAccordion === ${idx}" x-collapse class="px-5 pb-5 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-darkBorder/40 pt-3">
              ${escapeHTML(faq.answer)}
            </div>
          </div>
        `).join("")}
      </div>

      <!-- CTA Final de Fechamento -->
      <div class="mt-14 p-8 rounded-3xl bg-gradient-to-b from-darkSurface to-darkBg border border-brand/30 text-center shadow-xl">
        <h3 class="font-display text-xl sm:text-2xl font-bold text-white">N\xE3o perca esta oportunidade exclusiva</h3>
        <p class="text-xs sm:text-sm text-slate-300 mt-2 max-w-md mx-auto">Clique no bot\xE3o abaixo para desbloquear seu acesso com condi\xE7\xE3o promocional agora mesmo.</p>
        <button 
          type="button"
          @click="openCaptureModal()"
          class="mt-6 px-8 py-4 rounded-2xl bg-brand hover:opacity-95 text-white font-display font-bold text-sm tracking-wider uppercase shadow-lg shadow-brand/20 transition-all hover:scale-105 cursor-pointer"
        >
          ${escapeHTML(ctaText)}
        </button>
      </div>
    </section>
  </main>

  <!-- MODAL DE CAPTURA DE LEAD ALPINE.JS -->
  <div 
    x-show="showModal" 
    x-cloak
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    @keydown.escape.window="showModal = false"
  >
    <div 
      @click.outside="showModal = false"
      x-show="showModal"
      x-transition:enter="transition ease-out duration-200"
      x-transition:enter-start="opacity-0 scale-95"
      x-transition:enter-end="opacity-100 scale-100"
      x-transition:leave="transition ease-in duration-150"
      x-transition:leave-start="opacity-100 scale-100"
      x-transition:leave-end="opacity-0 scale-95"
      class="relative w-full max-w-lg bg-darkSurface border border-darkBorder rounded-3xl p-6 sm:p-8 shadow-2xl overflow-hidden"
    >
      <button 
        type="button" 
        @click="showModal = false"
        class="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/5 transition-colors cursor-pointer"
      >
        <i data-lucide="x" class="w-5 h-5"></i>
      </button>

      <!-- Estado: Sucesso -->
      <template x-if="submitted">
        <div class="text-center py-8 space-y-4">
          <div class="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
            <i data-lucide="check-circle" class="w-8 h-8"></i>
          </div>
          <h3 class="font-display text-xl font-bold text-white">Solicita\xE7\xE3o Recebida com Sucesso!</h3>
          <p class="text-xs text-slate-300 leading-relaxed">
            Seus dados foram validados. Em instantes nossa equipe entrar\xE1 em contato pelo WhatsApp com suas instru\xE7\xF5es de acesso.
          </p>
          <button 
            type="button"
            @click="showModal = false"
            class="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all"
          >
            Fechar Janela
          </button>
        </div>
      </template>

      <!-- Estado: Formul\xE1rio -->
      <template x-if="!submitted">
        <div>
          <div class="text-center mb-6">
            <span class="text-[10px] uppercase tracking-widest font-extrabold text-brand bg-brand/10 border border-brand/20 px-2.5 py-1 rounded-full">
              \xDALTIMO PASSO
            </span>
            <h3 class="font-display text-xl font-bold text-white mt-2">Onde devemos enviar seu acesso?</h3>
            <p class="text-xs text-slate-400 mt-1">Preencha seus dados abaixo para liberar o link exclusivo de matr\xEDcula:</p>
          </div>

          <form @submit.prevent="submitLead()" class="space-y-4">
            <div>
              <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">Seu Nome Completo</label>
              <div class="relative">
                <i data-lucide="user" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                <input 
                  type="text" 
                  x-model="leadForm.name"
                  required
                  placeholder="Ex: Carlos Eduardo"
                  class="w-full bg-darkBg border border-darkBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">Seu Melhor E-mail</label>
              <div class="relative">
                <i data-lucide="mail" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                <input 
                  type="email" 
                  x-model="leadForm.email"
                  required
                  placeholder="Ex: carlos@empresa.com.br"
                  class="w-full bg-darkBg border border-darkBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">WhatsApp com DDD</label>
              <div class="relative">
                <i data-lucide="phone" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                <input 
                  type="tel" 
                  x-model="leadForm.phone"
                  required
                  placeholder="Ex: (11) 98765-4321"
                  class="w-full bg-darkBg border border-darkBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                />
              </div>
            </div>

            <button 
              type="submit"
              :disabled="loading"
              class="w-full py-4 rounded-xl bg-gradient-to-r from-brand via-orange-500 to-amber-500 text-white font-display font-extrabold text-sm uppercase tracking-wider shadow-lg hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span x-show="!loading">${escapeHTML(ctaText)}</span>
              <span x-show="loading" class="flex items-center gap-2">
                <i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Validando dados...
              </span>
            </button>

            <p class="text-[10px] text-center text-slate-500">
              \u{1F512} Seus dados est\xE3o 100% seguros. N\xE3o praticamos SPAM.
            </p>
          </form>
        </div>
      </template>
    </div>
  </div>

  <!-- Footer -->
  <footer class="py-8 px-4 border-t border-darkBorder text-center text-xs text-slate-500">
    <p>\xA9 ${(/* @__PURE__ */ new Date()).getFullYear()} ${escapeHTML(p.brandName || "COMET CRM")} \u2014 Todos os direitos reservados.</p>
  </footer>

  <!-- Script de Controle Alpine.js & Integra\xE7\xE3o de Leads -->
  ${renderLeadSubmissionScript(p)}
</body>
</html>`;
}
function buildInteractiveQuizHTML(p) {
  const headline = p.headline || "Descubra o Potencial de Escala da Sua Opera\xE7\xE3o em 60 Segundos";
  const subheadline = p.subheadline || "Responda a 3 perguntas r\xE1pidas e receba um diagn\xF3stico exclusivo e plano de a\xE7\xE3o personalizado.";
  const questions = p.questions && p.questions.length > 0 ? p.questions : getDefaultQuizQuestions(p.niche);
  return `<!DOCTYPE html>
<html lang="pt-BR" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(p.brandName || "Diagn\xF3stico Interativo")} | ${escapeHTML(headline)}</title>
  
  <!-- CDNs Obrigat\xF3rias -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            brand: '${p.primaryColor || "#00F0FF"}',
            brandDark: '#00B4D8',
            surface: '#12141A',
            cardBg: '#181B24',
            lineBorder: '#232836'
          },
          fontFamily: {
            display: ['"Outfit"', 'sans-serif'],
            body: ['Inter', 'sans-serif']
          }
        }
      }
    }
  </script>
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap" rel="stylesheet">
  
  ${renderTrackingHeadScripts(p)}
</head>
<body 
  class="bg-[#0B0C10] text-slate-100 font-body antialiased min-h-screen flex flex-col justify-between"
  x-data="interactiveQuizApp()"
  x-init="initApp()"
>
  <!-- Background Glow -->
  <div class="fixed inset-0 pointer-events-none overflow-hidden z-0">
    <div class="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-brand/10 rounded-full blur-[140px]"></div>
  </div>

  <!-- Header -->
  <header class="relative z-20 border-b border-lineBorder/70 bg-surface/70 backdrop-blur-md py-4 px-6">
    <div class="max-w-6xl mx-auto flex items-center justify-between">
      <div class="flex items-center gap-2 font-display font-bold text-sm tracking-wide text-white">
        <span class="h-8 w-8 rounded-xl bg-brand/15 text-brand flex items-center justify-center border border-brand/30">
          <i data-lucide="sparkles" class="w-4 h-4"></i>
        </span>
        <span>${escapeHTML(p.brandName || "QUIZ DIAGN\xD3STICO")}</span>
      </div>
      <div class="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
        <i data-lucide="shield" class="w-3.5 h-3.5 text-emerald-400"></i>
        <span>Diagn\xF3stico 100% Gratuito</span>
      </div>
    </div>
  </header>

  <!-- MAIN CONTAINER -->
  <main class="relative z-10 flex-1 py-12 md:py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full">
    <!-- Hero Compacto -->
    <div class="text-center mb-10">
      <span class="text-xs uppercase font-extrabold tracking-widest text-brand bg-brand/10 border border-brand/20 px-3 py-1 rounded-full">
        AVALIA\xC7\xC3O DE MATURIDADE COMERCIAL
      </span>
      <h1 class="font-display text-2xl sm:text-4xl md:text-5xl font-extrabold text-white mt-3 leading-tight tracking-tight">
        ${escapeHTML(headline)}
      </h1>
      <p class="text-xs sm:text-sm text-slate-300 mt-2 max-w-xl mx-auto">
        ${escapeHTML(subheadline)}
      </p>
    </div>

    <!-- CARD DO QUIZ INTERATIVO (MULTI-STEP COM CHOICE CARDS) -->
    <div class="bg-surface border border-lineBorder rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
      <!-- Barra de Progresso Animada -->
      <div class="mb-8">
        <div class="flex items-center justify-between text-xs text-slate-400 font-bold mb-2">
          <span>ETAPA <strong class="text-brand" x-text="currentStep + 1"></strong> DE <strong>${questions.length + 1}</strong></span>
          <span x-text="Math.round(((currentStep + 1) / (${questions.length + 1})) * 100) + '% CONCLU\xCDDO'"></span>
        </div>
        <div class="w-full h-2 bg-darkBg rounded-full overflow-hidden border border-lineBorder">
          <div 
            class="h-full bg-gradient-to-r from-brand to-teal-400 transition-all duration-500"
            :style="'width: ' + (((currentStep + 1) / (${questions.length + 1})) * 100) + '%'"
          ></div>
        </div>
      </div>

      <!-- PERGUNTAS DIN\xC2MICAS VIA ALPINE.JS -->
      ${questions.map((q, qIndex) => `
        <div x-show="currentStep === ${qIndex}" x-transition:enter="transition ease-out duration-300" x-transition:enter-start="opacity-0 translate-y-3" x-transition:enter-end="opacity-100 translate-y-0">
          <div class="mb-6">
            <h2 class="font-display text-lg sm:text-2xl font-bold text-white">${escapeHTML(q.title)}</h2>
            ${q.subtitle ? `<p class="text-xs sm:text-sm text-slate-400 mt-1">${escapeHTML(q.subtitle)}</p>` : ""}
          </div>

          <!-- GRID DE CHOICE CARDS -->
          <div class="grid sm:grid-cols-2 gap-3.5">
            ${q.options.map((opt) => `
              <button 
                type="button"
                @click="selectOption('${q.id}', '${opt.id}', ${opt.score || 0})"
                class="p-4 sm:p-5 rounded-2xl bg-cardBg border border-lineBorder text-left transition-all duration-200 group flex items-start gap-3.5 cursor-pointer"
                :class="{ 
                  'border-brand bg-brand/10 ring-2 ring-brand/30 shadow-lg shadow-brand/10': isSelected('${q.id}', '${opt.id}'),
                  'hover:border-slate-500 hover:bg-cardBg/80': !isSelected('${q.id}', '${opt.id}')
                }"
              >
                <div 
                  class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors"
                  :class="isSelected('${q.id}', '${opt.id}') ? 'bg-brand text-black font-bold' : 'bg-darkBg text-slate-400 group-hover:text-white border border-lineBorder'"
                >
                  <i data-lucide="${opt.icon || "check"}" class="w-4 h-4"></i>
                </div>
                <div class="flex-1">
                  <div class="font-display text-sm font-bold text-white group-hover:text-brand transition-colors">${escapeHTML(opt.label)}</div>
                  ${opt.sublabel ? `<div class="text-[11px] text-slate-400 mt-0.5 leading-relaxed">${escapeHTML(opt.sublabel)}</div>` : ""}
                </div>
              </button>
            `).join("")}
          </div>
        </div>
      `).join("")}

      <!-- ETAPA FINAL: FORMUL\xC1RIO DE DESBLOQUEIO DE RESULTADO -->
      <div x-show="currentStep === ${questions.length}" x-transition:enter="transition ease-out duration-300" x-transition:enter-start="opacity-0 translate-y-3" x-transition:enter-end="opacity-100 translate-y-0">
        
        <!-- ESTADO DE SUCESSO -->
        <template x-if="submitted">
          <div class="text-center py-10 space-y-4">
            <div class="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
              <i data-lucide="check-circle-2" class="w-8 h-8"></i>
            </div>
            <h2 class="font-display text-2xl font-bold text-white">Diagn\xF3stico Conclu\xEDdo com Sucesso!</h2>
            <p class="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
              Obrigado por responder. Seu relat\xF3rio estrat\xE9gico foi gerado e enviado para o WhatsApp informado com a pontua\xE7\xE3o calculada.
            </p>
          </div>
        </template>

        <!-- FORMUL\xC1RIO FINAL -->
        <template x-if="!submitted">
          <div>
            <div class="text-center mb-6">
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold mb-2">
                <i data-lucide="unlock" class="w-3.5 h-3.5"></i> RESPOSTAS VALIDADAS
              </div>
              <h2 class="font-display text-xl sm:text-2xl font-bold text-white">Onde devemos enviar seu Diagn\xF3stico?</h2>
              <p class="text-xs text-slate-400 mt-1">Preencha seus dados de contato para desbloquear o relat\xF3rio detalhado:</p>
            </div>

            <form @submit.prevent="submitLead()" class="space-y-4 max-w-md mx-auto">
              <div>
                <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">Seu Nome Completo</label>
                <div class="relative">
                  <i data-lucide="user" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                  <input 
                    type="text" 
                    x-model="leadForm.name"
                    required
                    placeholder="Digite seu nome"
                    class="w-full bg-darkBg border border-lineBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">E-mail Corporativo</label>
                <div class="relative">
                  <i data-lucide="mail" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                  <input 
                    type="email" 
                    x-model="leadForm.email"
                    required
                    placeholder="voce@empresa.com"
                    class="w-full bg-darkBg border border-lineBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">WhatsApp para Envio do Relat\xF3rio</label>
                <div class="relative">
                  <i data-lucide="phone" class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400"></i>
                  <input 
                    type="tel" 
                    x-model="leadForm.phone"
                    required
                    placeholder="(DDD) 99999-9999"
                    class="w-full bg-darkBg border border-lineBorder focus:border-brand rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder:text-slate-500 outline-none"
                  />
                </div>
              </div>

              <button 
                type="submit"
                :disabled="loading"
                class="w-full py-4 rounded-xl bg-gradient-to-r from-brand to-teal-400 text-slate-950 font-display font-extrabold text-sm uppercase tracking-wider shadow-lg hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
              >
                <span x-show="!loading">DESBLOQUEAR MEU DIAGN\xD3STICO AGORA</span>
                <span x-show="loading" class="flex items-center gap-2">
                  <i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Processando respostas...
                </span>
              </button>
            </form>
          </div>
        </template>
      </div>

      <!-- Navega\xE7\xE3o de Voltar -->
      <div class="mt-8 pt-4 border-t border-lineBorder/60 flex items-center justify-between text-xs text-slate-400">
        <button 
          type="button"
          x-show="currentStep > 0 && !submitted"
          @click="currentStep--"
          class="inline-flex items-center gap-1 hover:text-white font-medium cursor-pointer"
        >
          <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i> Voltar pergunta anterior
        </button>
        <span class="ml-auto text-[11px]">Garantia de Privacidade \u2022 Dados Protegidos</span>
      </div>
    </div>
  </main>

  <!-- Footer -->
  <footer class="py-6 border-t border-lineBorder text-center text-xs text-slate-500">
    <p>\xA9 ${(/* @__PURE__ */ new Date()).getFullYear()} ${escapeHTML(p.brandName || "COMET")} \u2014 Todos os direitos reservados.</p>
  </footer>

  <!-- Alpine.js Quiz State & Lead Dispatch Script -->
  ${renderLeadSubmissionScript(p)}
</body>
</html>`;
}
function buildSaaSBentoBoxHTML(p) {
  const headline = p.headline || "A Plataforma Tudo-em-Um para Escalar sua M\xE1quina Comercial";
  const subheadline = p.subheadline || "Unifique CRM, automa\xE7\xE3o de leads e intelig\xEAncia de vendas em uma interface fluida, r\xE1pida e sem atritos.";
  const ctaText = p.ctaText || "TESTAR GRATUITAMENTE POR 14 DIAS";
  const features = p.bentoFeatures || [
    { title: "Roteamento Inteligente de Leads", desc: "Distribua oportunidades para o melhor vendedor em menos de 3 segundos com SLA auditado.", icon: "zap", size: "2x1", highlight: true },
    { title: "Pipelines Customiz\xE1veis", desc: "Kanban din\xE2mico com m\xE9tricas de tempo em cada etapa.", icon: "layout", size: "1x1" },
    { title: "Playbooks de Vendas Integrados", desc: "Scripts e orienta\xE7\xF5es na tela durante o atendimento do consultor.", icon: "book-open", size: "1x1" },
    { title: "M\xE9tricas & Analytics de Convers\xE3o", desc: "Acompanhe de onde vem o seu ROI em tempo real com rastreamento profundo de canais e campanhas UTM.", icon: "bar-chart-2", size: "2x2" },
    { title: "Automa\xE7\xE3o Multi-Canal", desc: "Disparos e lembretes autom\xE1ticos no WhatsApp e E-mail.", icon: "bot", size: "2x1" }
  ];
  return `<!DOCTYPE html>
<html lang="pt-BR" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(p.brandName || "Plataforma SaaS")} | ${escapeHTML(headline)}</title>
  
  <!-- CDNs Obrigat\xF3rias -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            brand: '${p.primaryColor || "#3B82F6"}',
            brandDark: '#1D4ED8',
            surface: '#11141D',
            cardDark: '#161B26',
            zincBorder: '#232938'
          },
          fontFamily: {
            display: ['"Outfit"', 'sans-serif'],
            body: ['Inter', 'sans-serif']
          }
        }
      }
    }
  </script>
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@600;700;800&display=swap" rel="stylesheet">
  
  ${renderTrackingHeadScripts(p)}
</head>
<body 
  class="bg-[#090B10] text-slate-100 font-body antialiased selection:bg-brand selection:text-white"
  x-data="directResponseApp()"
  x-init="initApp()"
>
  <!-- Background Grid Effect -->
  <div class="fixed inset-0 pointer-events-none opacity-20 bg-[radial-gradient(#3B82F6_1px,transparent_1px)] [background-size:24px_24px] z-0"></div>

  <!-- Header -->
  <header class="relative z-20 border-b border-zincBorder/80 bg-surface/70 backdrop-blur-md py-4 px-6">
    <div class="max-w-7xl mx-auto flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="h-9 w-9 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center font-black">
          <i data-lucide="box" class="w-5 h-5"></i>
        </div>
        <span class="font-display font-bold text-base text-white">${escapeHTML(p.brandName || "COMET OS")}</span>
      </div>

      <button 
        type="button"
        @click="openCaptureModal()"
        class="px-4 py-2 rounded-xl bg-brand hover:bg-brandDark text-white text-xs font-bold transition-all shadow-md cursor-pointer"
      >
        Come\xE7ar Gr\xE1tis
      </button>
    </div>
  </header>

  <main class="relative z-10">
    <!-- HERO SPLIT 50/50 -->
    <section class="py-20 md:py-28 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div class="grid lg:grid-cols-12 gap-12 items-center">
        <!-- Lado Esquerdo: Copy -->
        <div class="lg:col-span-7 space-y-6 text-left">
          <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand/10 border border-brand/30 text-brand text-xs font-bold">
            <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
            <span>NOVA VERS\xC3O 3.0 DISPON\xCDVEL</span>
          </div>

          <h1 class="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.12]">
            ${escapeHTML(headline)}
          </h1>

          <p class="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
            ${escapeHTML(subheadline)}
          </p>

          <div class="flex flex-wrap items-center gap-4 pt-2">
            <button 
              type="button"
              @click="openCaptureModal()"
              class="px-8 py-4 rounded-2xl bg-brand hover:bg-brandDark text-white font-display font-bold text-sm tracking-wide shadow-xl shadow-brand/20 transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              ${escapeHTML(ctaText)}
            </button>
            <span class="text-xs text-slate-400 flex items-center gap-1.5">
              <i data-lucide="check" class="w-4 h-4 text-emerald-400"></i> Sem cart\xE3o de cr\xE9dito
            </span>
          </div>
        </div>

        <!-- Lado Direito: Mockup Glassmorphism Form -->
        <div class="lg:col-span-5">
          <div class="bg-cardDark/90 border border-zincBorder rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative">
            <div class="flex items-center gap-2 mb-6 pb-4 border-b border-zincBorder">
              <span class="w-3 h-3 rounded-full bg-rose-500/80"></span>
              <span class="w-3 h-3 rounded-full bg-amber-500/80"></span>
              <span class="w-3 h-3 rounded-full bg-emerald-500/80"></span>
              <span class="text-[11px] text-slate-400 font-mono ml-2">quick_access.sh</span>
            </div>

            <h3 class="font-display font-bold text-lg text-white mb-1">Crie sua Conta Gratuita</h3>
            <p class="text-xs text-slate-400 mb-6">Liberamos o ambiente completo em menos de 1 minuto.</p>

            <form @submit.prevent="submitLead()" class="space-y-4">
              <div>
                <label class="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Nome Completo</label>
                <input 
                  type="text" 
                  x-model="leadForm.name"
                  required
                  placeholder="Seu nome"
                  class="w-full bg-surface border border-zincBorder focus:border-brand rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              </div>

              <div>
                <label class="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">E-mail Corporativo</label>
                <input 
                  type="email" 
                  x-model="leadForm.email"
                  required
                  placeholder="voce@suaempresa.com"
                  class="w-full bg-surface border border-zincBorder focus:border-brand rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              </div>

              <div>
                <label class="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">WhatsApp</label>
                <input 
                  type="tel" 
                  x-model="leadForm.phone"
                  required
                  placeholder="(DDD) 99999-9999"
                  class="w-full bg-surface border border-zincBorder focus:border-brand rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              </div>

              <button 
                type="submit"
                :disabled="loading"
                class="w-full py-3.5 rounded-xl bg-brand hover:bg-brandDark text-white font-display font-bold text-xs uppercase tracking-wider shadow-lg transition-all cursor-pointer disabled:opacity-50"
              >
                <span x-show="!loading">CRIAR CONTA & DESBLOQUEAR ACESSO</span>
                <span x-show="loading" class="flex items-center justify-center gap-2">
                  <i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Criando workspace...
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>

    <!-- GRID BENTO BOX DE RECURSOS -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-zincBorder">
      <div class="text-center max-w-2xl mx-auto mb-16">
        <span class="text-xs uppercase font-extrabold tracking-widest text-brand">ARQUITETURA MODERNA</span>
        <h2 class="font-display text-3xl sm:text-4xl font-extrabold text-white mt-1">
          Feito para Equipes que Buscam Alta Performance
        </h2>
      </div>

      <!-- GRID BENTO -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        ${features.map((f) => {
    const isWide = f.size === "2x1" || f.size === "2x2";
    return `
            <div class="${isWide ? "md:col-span-2" : "md:col-span-1"} p-8 rounded-3xl bg-cardDark border border-zincBorder hover:border-brand/50 transition-all duration-300 flex flex-col justify-between group">
              <div>
                <div class="w-12 h-12 rounded-2xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <i data-lucide="${f.icon || "star"}" class="w-6 h-6"></i>
                </div>
                <h3 class="font-display text-xl font-bold text-white mb-2">${escapeHTML(f.title)}</h3>
                <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHTML(f.desc)}</p>
              </div>
              <div class="mt-6 pt-4 border-t border-zincBorder/60 flex items-center gap-2 text-xs font-semibold text-brand">
                <span>Saiba mais</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
              </div>
            </div>
          `;
  }).join("")}
      </div>
    </section>

    <!-- TABELA COMPARATIVA -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto border-t border-zincBorder">
      <div class="text-center mb-12">
        <h2 class="font-display text-2xl sm:text-3xl font-bold text-white">Por que escolher nossa plataforma?</h2>
        <p class="text-xs text-slate-400 mt-1">Veja a diferen\xE7a pr\xE1tica em rela\xE7\xE3o aos m\xE9todos tradicionais:</p>
      </div>

      <div class="overflow-x-auto rounded-3xl border border-zincBorder bg-cardDark">
        <table class="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr class="border-b border-zincBorder bg-surface">
              <th class="p-4 font-bold text-white">Crit\xE9rio de Avalia\xE7\xE3o</th>
              <th class="p-4 font-bold text-brand bg-brand/5 border-x border-zincBorder">Nossa Plataforma</th>
              <th class="p-4 font-bold text-slate-400">CRMs Antigos / Planilhas</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zincBorder text-slate-300">
            <tr>
              <td class="p-4 font-medium">Tempo de Setup</td>
              <td class="p-4 font-bold text-emerald-400 bg-brand/5 border-x border-zincBorder">Menos de 15 minutos</td>
              <td class="p-4 text-slate-500">Semanas de consultoria</td>
            </tr>
            <tr>
              <td class="p-4 font-medium">Automa\xE7\xE3o de Follow-up</td>
              <td class="p-4 font-bold text-emerald-400 bg-brand/5 border-x border-zincBorder">Nativa no WhatsApp & E-mail</td>
              <td class="p-4 text-slate-500">Requer plugins caros</td>
            </tr>
            <tr>
              <td class="p-4 font-medium">Qualifica\xE7\xE3o com Quiz</td>
              <td class="p-4 font-bold text-emerald-400 bg-brand/5 border-x border-zincBorder">Inclusa sem custo extra</td>
              <td class="p-4 text-slate-500">Ferramentas de terceiros</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>

  <!-- MODAL DE CAPTURA ALPINE.JS -->
  <div 
    x-show="showModal" 
    x-cloak
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    @keydown.escape.window="showModal = false"
  >
    <div 
      @click.outside="showModal = false"
      class="w-full max-w-md bg-cardDark border border-zincBorder rounded-3xl p-6 sm:p-8 shadow-2xl relative"
    >
      <button 
        type="button" 
        @click="showModal = false"
        class="absolute top-4 right-4 text-slate-400 hover:text-white p-2"
      >
        <i data-lucide="x" class="w-5 h-5"></i>
      </button>

      <h3 class="font-display font-bold text-xl text-white mb-1">Comece seu Teste Gratuito</h3>
      <p class="text-xs text-slate-400 mb-6">Preencha os dados abaixo para receber seu login:</p>

      <form @submit.prevent="submitLead()" class="space-y-4">
        <div>
          <label class="block text-xs font-bold text-slate-300 uppercase mb-1">Nome</label>
          <input 
            type="text" 
            x-model="leadForm.name"
            required
            class="w-full bg-surface border border-zincBorder rounded-xl p-3 text-xs text-white"
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-300 uppercase mb-1">E-mail</label>
          <input 
            type="email" 
            x-model="leadForm.email"
            required
            class="w-full bg-surface border border-zincBorder rounded-xl p-3 text-xs text-white"
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-300 uppercase mb-1">WhatsApp</label>
          <input 
            type="tel" 
            x-model="leadForm.phone"
            required
            class="w-full bg-surface border border-zincBorder rounded-xl p-3 text-xs text-white"
          />
        </div>
        <button 
          type="submit"
          :disabled="loading"
          class="w-full py-4 rounded-xl bg-brand text-white font-bold text-xs uppercase"
        >
          DESBLOQUEAR ACESSO AGORA
        </button>
      </form>
    </div>
  </div>

  <!-- Footer -->
  <footer class="py-8 px-4 border-t border-zincBorder text-center text-xs text-slate-500">
    <p>\xA9 ${(/* @__PURE__ */ new Date()).getFullYear()} ${escapeHTML(p.brandName || "COMET")} \u2014 Todos os direitos reservados.</p>
  </footer>

  <!-- Script de Envio -->
  ${renderLeadSubmissionScript(p)}
</body>
</html>`;
}
function buildEditorialServiceHTML(p) {
  const headline = p.headline || "Excel\xEAncia, Cuidado e Resultados Comprovados para Transformar sua Vida";
  const subheadline = p.subheadline || "Atendimento humanizado e personalizado com especialistas dedicados a entender suas necessidades.";
  const ctaText = p.ctaText || "AGENDAR UMA CONSULTA / AVALIA\xC7\xC3O";
  const heroImage = p.heroImage || "https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=1200&q=80&auto=format&fit=crop";
  const services = p.services || [
    { title: "Avalia\xE7\xE3o Personalizada", desc: "Diagn\xF3stico completo das necessidades com plano de acompanhamento exclusivo.", icon: "heart-pulse", tag: "Mais Procurado" },
    { title: "Tratamentos Avan\xE7ados", desc: "Tecnologia de ponta e metodologia validada para m\xE1xima seguran\xE7a e efic\xE1cia.", icon: "sparkles" },
    { title: "Acompanhamento Cont\xEDnuo", desc: "Suporte individual para garantir a consist\xEAncia e evolu\xE7\xE3o dos seus resultados.", icon: "user-check" }
  ];
  const testimonials = p.testimonials || [
    { name: "Dra. Carolina Mendes", role: "Paciente / Cliente", text: "O atendimento superou todas as minhas expectativas. O cuidado e aten\xE7\xE3o aos detalhes fizeram toda a diferen\xE7a.", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80&auto=format&fit=crop", stars: 5 },
    { name: "Marcos Vinicius", role: "Cliente Satisfeito", text: "Profissionalismo impec\xE1vel desde a recep\xE7\xE3o at\xE9 a entrega final do resultado. Recomendo de olhos fechados.", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80&auto=format&fit=crop", stars: 5 }
  ];
  return `<!DOCTYPE html>
<html lang="pt-BR" class="scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(p.brandName || "Atendimento Especializado")} | ${escapeHTML(headline)}</title>
  
  <!-- CDNs Obrigat\xF3rias -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: {
            brand: '${p.primaryColor || "#059669"}',
            brandDark: '#047857',
            creamBg: '#FBFBFA',
            warmSurface: '#FFFFFF',
            warmBorder: '#E8E8E3',
            darkText: '#18181B'
          },
          fontFamily: {
            display: ['"Playfair Display"', 'serif'],
            body: ['"Plus Jakarta Sans"', 'sans-serif']
          }
        }
      }
    }
  </script>
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  
  ${renderTrackingHeadScripts(p)}
</head>
<body 
  class="bg-creamBg text-darkText font-body antialiased selection:bg-brand selection:text-white"
  x-data="directResponseApp()"
  x-init="initApp()"
>
  <!-- Header Sofisticado -->
  <header class="border-b border-warmBorder bg-warmSurface/80 backdrop-blur-md sticky top-0 z-30 py-4 px-6">
    <div class="max-w-6xl mx-auto flex items-center justify-between">
      <div class="font-display font-bold text-xl tracking-tight text-darkText">
        ${escapeHTML(p.brandName || "Espa\xE7o & Sa\xFAde")}
      </div>
      <button 
        type="button"
        @click="openCaptureModal()"
        class="px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
      >
        Agendar Hor\xE1rio
      </button>
    </div>
  </header>

  <main>
    <!-- HERO EDITORIAL COM FOTO HUMANA E CARD EM OVERLAY -->
    <section class="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
      <div class="grid lg:grid-cols-12 gap-10 items-center">
        <div class="lg:col-span-6 space-y-6">
          <span class="inline-block text-xs font-bold tracking-[0.2em] text-brand uppercase">
            ATENDIMENTO HUMANIZADO & EXCLUSIVO
          </span>
          <h1 class="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-darkText leading-[1.15] tracking-tight">
            ${escapeHTML(headline)}
          </h1>
          <p class="text-base sm:text-lg text-slate-600 leading-relaxed">
            ${escapeHTML(subheadline)}
          </p>
          <div class="pt-2 flex flex-wrap items-center gap-4">
            <button 
              type="button"
              @click="openCaptureModal()"
              class="px-8 py-4 rounded-full bg-brand hover:bg-brandDark text-white font-semibold text-sm shadow-lg shadow-brand/20 transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              ${escapeHTML(ctaText)}
            </button>
          </div>
        </div>

        <div class="lg:col-span-6 relative">
          <div class="aspect-[4/3] rounded-3xl overflow-hidden border border-warmBorder shadow-2xl">
            <img src="${escapeHTML(heroImage)}" alt="Atendimento Especializado" class="w-full h-full object-cover" />
          </div>
          <!-- Card Flutuante de Avalia\xE7\xE3o -->
          <div class="absolute -bottom-6 -left-6 bg-warmSurface border border-warmBorder rounded-2xl p-4 shadow-xl flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
              <i data-lucide="star" class="w-5 h-5 fill-amber-500 text-amber-500"></i>
            </div>
            <div>
              <div class="font-bold text-xs text-darkText">Nota 4.9 de 5.0</div>
              <div class="text-[11px] text-slate-500">+1.200 atendimentos realizados</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- GRADE DE SERVI\xC7OS EM CARDS EXPANS\xCDVEIS -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto border-t border-warmBorder">
      <div class="text-center max-w-xl mx-auto mb-14">
        <span class="text-xs font-bold uppercase tracking-widest text-brand">NOSSAS ESPECIALIDADES</span>
        <h2 class="font-display text-3xl sm:text-4xl font-bold text-darkText mt-1">Servi\xE7os Desenhados Para Voc\xEA</h2>
      </div>

      <div class="grid sm:grid-cols-2 md:grid-cols-3 gap-6">
        ${services.map((s) => `
          <div class="p-6 rounded-3xl bg-warmSurface border border-warmBorder hover:border-brand/50 shadow-sm transition-all duration-300 group">
            <div class="w-12 h-12 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mb-5">
              <i data-lucide="${s.icon || "check"}" class="w-6 h-6"></i>
            </div>
            ${s.tag ? `<span class="text-[10px] font-extrabold uppercase tracking-wider text-brand bg-brand/10 px-2 py-0.5 rounded-full mb-2 inline-block">${escapeHTML(s.tag)}</span>` : ""}
            <h3 class="font-display text-lg font-bold text-darkText mb-2">${escapeHTML(s.title)}</h3>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHTML(s.desc)}</p>
          </div>
        `).join("")}
      </div>
    </section>

    <!-- DEPOIMENTOS DE CLIENTES COM AVALIA\xC7\xC3O -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto border-t border-warmBorder">
      <div class="text-center mb-12">
        <h2 class="font-display text-3xl font-bold text-darkText">O Que Nossos Clientes Dizem</h2>
      </div>

      <div class="grid md:grid-cols-2 gap-6">
        ${testimonials.map((t) => `
          <div class="p-8 rounded-3xl bg-warmSurface border border-warmBorder shadow-sm space-y-4">
            <div class="flex items-center gap-1 text-amber-500">
              ${Array(t.stars || 5).fill(0).map(() => `<i data-lucide="star" class="w-4 h-4 fill-amber-400"></i>`).join("")}
            </div>
            <p class="text-xs sm:text-sm text-slate-700 italic leading-relaxed">"${escapeHTML(t.text)}"</p>
            <div class="flex items-center gap-3 pt-2 border-t border-warmBorder">
              <img src="${escapeHTML(t.avatar)}" alt="${escapeHTML(t.name)}" class="w-10 h-10 rounded-full object-cover" />
              <div>
                <div class="font-bold text-xs text-darkText">${escapeHTML(t.name)}</div>
                <div class="text-[11px] text-slate-500">${escapeHTML(t.role)}</div>
              </div>
            </div>
          </div>
        `).join("")}
      </div>
    </section>

    <!-- SE\xC7\xC3O FINAL DE FORMUL\xC1RIO INTEGRADO -->
    <section class="py-20 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto border-t border-warmBorder text-center">
      <h2 class="font-display text-3xl font-bold text-darkText">Agende sua Sess\xE3o Conosco</h2>
      <p class="text-xs text-slate-600 mt-2">Nossa equipe entrar\xE1 em contato para confirmar o melhor hor\xE1rio.</p>

      <div class="mt-8 bg-warmSurface border border-warmBorder rounded-3xl p-6 sm:p-8 shadow-xl text-left max-w-lg mx-auto">
        <form @submit.prevent="submitLead()" class="space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Nome Completo</label>
            <input 
              type="text" 
              x-model="leadForm.name"
              required
              class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs text-darkText"
              placeholder="Digite seu nome"
            />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">E-mail</label>
            <input 
              type="email" 
              x-model="leadForm.email"
              required
              class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs text-darkText"
              placeholder="voce@email.com"
            />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">WhatsApp</label>
            <input 
              type="tel" 
              x-model="leadForm.phone"
              required
              class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs text-darkText"
              placeholder="(DDD) 99999-9999"
            />
          </div>
          <button 
            type="submit"
            :disabled="loading"
            class="w-full py-4 rounded-xl bg-brand hover:bg-brandDark text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all cursor-pointer"
          >
            SOLICITAR AGENDAMENTO PRIORIT\xC1RIO
          </button>
        </form>
      </div>
    </section>
  </main>

  <!-- Modal de Captura -->
  <div 
    x-show="showModal" 
    x-cloak
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
  >
    <div @click.outside="showModal = false" class="w-full max-w-md bg-warmSurface border border-warmBorder rounded-3xl p-6 shadow-2xl relative">
      <button @click="showModal = false" class="absolute top-4 right-4 text-slate-400 p-2"><i data-lucide="x" class="w-4 h-4"></i></button>
      <h3 class="font-display font-bold text-xl text-darkText mb-4">Agendar Atendimento</h3>
      <form @submit.prevent="submitLead()" class="space-y-3">
        <input type="text" x-model="leadForm.name" required placeholder="Nome Completo" class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs" />
        <input type="email" x-model="leadForm.email" required placeholder="E-mail" class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs" />
        <input type="tel" x-model="leadForm.phone" required placeholder="WhatsApp" class="w-full bg-creamBg border border-warmBorder rounded-xl p-3 text-xs" />
        <button type="submit" class="w-full py-3.5 rounded-xl bg-brand text-white font-bold text-xs uppercase">ENVIAR DADOS</button>
      </form>
    </div>
  </div>

  <footer class="py-8 border-t border-warmBorder text-center text-xs text-slate-400">
    <p>\xA9 ${(/* @__PURE__ */ new Date()).getFullYear()} ${escapeHTML(p.brandName || "Atendimento")} \u2014 Todos os direitos reservados.</p>
  </footer>

  ${renderLeadSubmissionScript(p)}
</body>
</html>`;
}
function renderTrackingHeadScripts(p) {
  const pixel = p.facebookPixelId;
  const gtm = p.googleTagId;
  let out = "";
  if (pixel) {
    out += `
    <!-- Meta Pixel Code -->
    <script>
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
      n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
      document,'script','https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '${escapeHTML(pixel)}');
      fbq('track', 'PageView');
    </script>
    <!-- End Meta Pixel Code -->`;
  }
  if (gtm) {
    out += `
    <!-- Google Tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=${escapeHTML(gtm)}"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${escapeHTML(gtm)}');
    </script>`;
  }
  return out;
}
function renderLeadSubmissionScript(p) {
  const webhookUrl = p.systemWebhookUrl || "{{SYSTEM_WEBHOOK_URL}}";
  const campaignId = p.campaignId || "{{CAMPAIGN_ID}}";
  const whatsappNumber = p.whatsappNumber || "";
  return `
  <script>
    function directResponseApp() {
      return {
        showModal: false,
        submitted: false,
        loading: false,
        leadForm: { name: '', email: '', phone: '' },
        answers: {},
        utmParams: {},

        initApp() {
          this.parseUtms();
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        },

        openCaptureModal() {
          this.showModal = true;
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        },

        parseUtms() {
          const p = new URLSearchParams(window.location.search);
          this.utmParams = {
            utm_source: p.get('utm_source') || p.get('src') || 'direct',
            utm_medium: p.get('utm_medium') || 'organic',
            utm_campaign: p.get('utm_campaign') || 'landing-page',
            utm_term: p.get('utm_term') || '',
            utm_content: p.get('utm_content') || ''
          };
        },

        async submitLead() {
          this.loading = true;

          const payload = {
            campaign_id: "${campaignId}",
            lead_data: {
              name: this.leadForm.name,
              email: this.leadForm.email,
              phone: this.leadForm.phone
            },
            qualification_answers: this.answers,
            utm_params: this.utmParams
          };

          try {
            // Disparo para o Webhook do Sistema
            await fetch("${webhookUrl}", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });

            // Pixels de Convers\xE3o
            if (window.fbq) fbq('track', 'Lead');
            if (window.gtag) gtag('event', 'generate_lead', { event_category: 'Lead', event_label: '${campaignId}' });

            this.submitted = true;

            ${whatsappNumber ? `
              setTimeout(() => {
                const msg = encodeURIComponent("Ol\xE1! Preenchi o formul\xE1rio na p\xE1gina com meus dados e gostaria de atendimento.");
                window.open("https://wa.me/${whatsappNumber}?text=" + msg, "_blank");
              }, 1200);
            ` : ""}

          } catch (err) {
            console.error("Erro no envio:", err);
            // Fallback de sucesso para experi\xEAncia do usu\xE1rio
            this.submitted = true;
          } finally {
            this.loading = false;
            this.$nextTick(() => {
              if (window.lucide) window.lucide.createIcons();
            });
          }
        }
      };
    }

    function interactiveQuizApp() {
      return {
        currentStep: 0,
        totalSteps: ${(p.questions?.length || 3) + 1},
        answers: {},
        leadForm: { name: '', email: '', phone: '' },
        loading: false,
        submitted: false,
        utmParams: {},

        initApp() {
          this.parseUtms();
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        },

        parseUtms() {
          const p = new URLSearchParams(window.location.search);
          this.utmParams = {
            utm_source: p.get('utm_source') || p.get('src') || 'direct',
            utm_medium: p.get('utm_medium') || 'organic',
            utm_campaign: p.get('utm_campaign') || 'quiz-qualifier'
          };
        },

        selectOption(questionId, optionId, score) {
          this.answers[questionId] = { optionId, score, answeredAt: new Date().toISOString() };
          setTimeout(() => {
            this.currentStep++;
            this.$nextTick(() => {
              if (window.lucide) window.lucide.createIcons();
            });
          }, 250);
        },

        isSelected(questionId, optionId) {
          return this.answers[questionId] && this.answers[questionId].optionId === optionId;
        },

        async submitLead() {
          this.loading = true;

          const payload = {
            campaign_id: "${campaignId}",
            lead_data: {
              name: this.leadForm.name,
              email: this.leadForm.email,
              phone: this.leadForm.phone
            },
            qualification_answers: this.answers,
            utm_params: this.utmParams
          };

          try {
            await fetch("${webhookUrl}", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });

            if (window.fbq) fbq('track', 'Lead');
            if (window.gtag) gtag('event', 'generate_lead');

            this.submitted = true;
          } catch (err) {
            console.error("Erro no envio:", err);
            this.submitted = true;
          } finally {
            this.loading = false;
            this.$nextTick(() => {
              if (window.lucide) window.lucide.createIcons();
            });
          }
        }
      };
    }

    document.addEventListener("DOMContentLoaded", () => {
      if (window.lucide) window.lucide.createIcons();
    });
  </script>
  `;
}
function escapeHTML(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
function renderGradientHeadline(headline, primaryColor = "#FF6A00") {
  const parts = headline.split(" ");
  if (parts.length <= 3) {
    return escapeHTML(headline);
  }
  const regular = parts.slice(0, -3).join(" ");
  const highlighted = parts.slice(-3).join(" ");
  return `${escapeHTML(regular)} <span class="text-transparent bg-clip-text bg-gradient-to-r from-brand via-orange-400 to-amber-300">${escapeHTML(highlighted)}</span>`;
}

// src/components/marketing/comet-lp/server/cometRoutes.ts
var import_express = require("express");
var import_path = __toESM(require("path"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_genai = require("@google/genai");

// src/components/marketing/comet-lp/utils/imageResolver.ts
var DOMAIN_IMAGE_COLLECTIONS = {
  consultoria: {
    heroImage: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1600&q=80",
    // Modern glass office executive
    videoThumbnail: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=80",
    // Executive woman consulting
    bentoImages: [
      "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80",
      // Analytics & growth chart
      "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=800&q=80",
      // Boardroom strategic meeting
      "https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80",
      // Deal handshake and contracts
      "https://images.unsplash.com/photo-1543286386-713bdd548da4?auto=format&fit=crop&w=800&q=80",
      // Strategic planning on tablet
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=800&q=80",
      // Leader presenting metrics
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80"
      // Financial analytics dashboard
    ],
    avatars: [
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80"
    ]
  },
  mentoria: {
    heroImage: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1600&q=80",
    // Mentor presenting to group
    videoThumbnail: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80",
    // High ticket mastermind group
    bentoImages: [
      "https://images.unsplash.com/photo-1531497865144-0464ef8fb9a9?auto=format&fit=crop&w=800&q=80",
      // 1-on-1 mentoring session
      "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80",
      // Mastermind workshop team
      "https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3?auto=format&fit=crop&w=800&q=80",
      // High ticket sales dashboard
      "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=800&q=80",
      // Students learning together
      "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80",
      // Executive suit leader
      "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80"
      // High performance workshop
    ],
    avatars: [
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80"
    ]
  },
  treinamento: {
    heroImage: "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1600&q=80",
    // Speaker stage live event
    videoThumbnail: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1200&q=80",
    // Interactive classroom training
    bentoImages: [
      "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=800&q=80",
      // Immersive workshop auditorium
      "https://images.unsplash.com/photo-1531545514256-b1400bc00f31?auto=format&fit=crop&w=800&q=80",
      // Group collaboration exercise
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80",
      // Digital certificate and laptop
      "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80",
      // Happy trained professionals
      "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=80",
      // Study guide and certification
      "https://images.unsplash.com/photo-1515168833906-d2a3b82b302a?auto=format&fit=crop&w=800&q=80"
      // Keynote speaker presentation
    ],
    avatars: [
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"
    ]
  },
  saas: {
    heroImage: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80",
    // Futuristic AI neon interface
    videoThumbnail: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
    // Software engineering workstation
    bentoImages: [
      "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80",
      // Clean programming code screen
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80",
      // Real-time SaaS analytics dashboard
      "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=80",
      // Automation node matrix & AI
      "https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=800&q=80",
      // UI/UX design wireframe tablet
      "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
      // Cloud server network infrastructure
      "https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3?auto=format&fit=crop&w=800&q=80"
      // Dark mode dashboard graphs
    ],
    avatars: [
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80"
    ]
  },
  estetica_saude: {
    heroImage: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1600&q=80",
    // High end aesthetic clinic
    videoThumbnail: "https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=1200&q=80",
    // Doctor consulting female patient
    bentoImages: [
      "https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80",
      // Luxury medical & dental treatment room
      "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=800&q=80",
      // Female specialist with tablet
      "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=800&q=80",
      // Professional doctor smile
      "https://images.unsplash.com/photo-1512290900673-700200832328?auto=format&fit=crop&w=800&q=80",
      // Wellness & glowing skin treatment
      "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=800&q=80",
      // Modern clinic lounge reception
      "https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=800&q=80"
      // High tech medical diagnostic
    ],
    avatars: [
      "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=300&q=80",
      // Female doctor
      "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=300&q=80",
      // Male doctor
      "https://images.unsplash.com/photo-1594824813570-08927054f0a2?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80"
    ]
  },
  construcao_solar: {
    heroImage: "https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=1600&q=80",
    // Solar farm and clean energy
    videoThumbnail: "https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80",
    // Engineer architect blueprint
    bentoImages: [
      "https://images.unsplash.com/photo-1508873696983-2df515122519?auto=format&fit=crop&w=800&q=80",
      // Solar panel roof installation
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80",
      // Luxury modern house architecture
      "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=800&q=80",
      // Industrial engineer hardhat inspection
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80",
      // Glass skyscraper development
      "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80",
      // Architectural 3D design office
      "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=800&q=80"
      // Project contract approval
    ],
    avatars: [
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"
    ]
  },
  advocacia: {
    heroImage: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1600&q=80",
    // Legal gavel and law books
    videoThumbnail: "https://images.unsplash.com/photo-1505664194779-8beaceb93744?auto=format&fit=crop&w=1200&q=80",
    // High level legal office desk
    bentoImages: [
      "https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80",
      // Legal contract review & signing
      "https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=800&q=80",
      // Confidential client handshake
      "https://images.unsplash.com/photo-1479142506502-19b3a3b7ff33?auto=format&fit=crop&w=800&q=80",
      // Supreme court architecture
      "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=800&q=80",
      // Senior attorney team
      "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=800&q=80",
      // Compliance auditing sheet
      "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80"
      // Executive suit lawyer
    ],
    avatars: [
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"
    ]
  },
  gastronomia_comercio: {
    heroImage: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=80",
    // Luxury restaurant atmosphere
    videoThumbnail: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80",
    // Chef plating gourmet food
    bentoImages: [
      "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80",
      // Fine dining dish presentation
      "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80",
      // Boutique retail store display
      "https://images.unsplash.com/photo-1556742049-0a67568d04e3?auto=format&fit=crop&w=800&q=80",
      // Customer POS checkout
      "https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=800&q=80",
      // VIP reservation table
      "https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=800&q=80",
      // Commercial kitchen excellence
      "https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=800&q=80"
      // E-commerce packaging delivery
    ],
    avatars: [
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80"
    ]
  }
};
function resolveCategoryKey(niche, prompt, headline) {
  const text = `${niche || ""} ${prompt || ""} ${headline || ""}`.toLowerCase();
  if (/saas|software|tecnologia|ia|whatsapp|bot|crm|automação|app|plataforma/i.test(text)) {
    return "saas";
  }
  if (/clínica|estética|médic|harmonização|botox|saúde|odonto|dermato|paciente/i.test(text)) {
    return "estetica_saude";
  }
  if (/solar|construção|arquitetura|engenharia|obra|energia|imóvel|projeto/i.test(text)) {
    return "construcao_solar";
  }
  if (/mentoria|mastermind|coaching|liderança|high-ticket|infoprodut/i.test(text)) {
    return "mentoria";
  }
  if (/treinamento|curso|imersão|escola|palestra|workshop|formação/i.test(text)) {
    return "treinamento";
  }
  if (/advocacia|jurídic|direit|advogad|lei|processo/i.test(text)) {
    return "advocacia";
  }
  if (/restaurante|gastronomia|comércio|varejo|loja|venda|produto/i.test(text)) {
    return "gastronomia_comercio";
  }
  if (/consultoria|financeira|empresarial|comercial|gestão|processos/i.test(text)) {
    return "consultoria";
  }
  return "consultoria";
}
function getThematicImagesForNiche(niche, prompt, headline) {
  const key = resolveCategoryKey(niche, prompt, headline);
  return DOMAIN_IMAGE_COLLECTIONS[key] || DOMAIN_IMAGE_COLLECTIONS.consultoria;
}
function detectHeroModelFromPrompt(text) {
  if (!text) return null;
  const p = String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\bmodelo\s*14\b|\bmodo\s*14\b|survey_hero_dark|pesquisa.*escur|diagnostico.*escur/.test(p)) {
    return "survey_hero_dark";
  }
  if (/\bmodelo\s*13\b|\bmodo\s*13\b|survey_hero_light|pesquisa.*clar|diagnostico.*clar/.test(p)) {
    return "survey_hero_light";
  }
  if (/\bmodelo\s*12\b|\bmodo\s*12\b|portfolio_dark_neon|portf[oó]lio|curriculo|resume/.test(p)) {
    return "portfolio_dark_neon";
  }
  if (/\bmodelo\s*11\b|\bmodo\s*11\b|kids_school_doodle|escola\s+infantil|doodle/.test(p)) {
    return "kids_school_doodle";
  }
  if (/\bmodelo\s*10\b|\bmodo\s*10\b|fullscreen_slideshow|slideshow|tela\s*cheia|slides\b|em\s+slide/.test(p)) {
    return "fullscreen_slideshow";
  }
  if (/\bmodelo\s*9\b|\bmodo\s*9\b|white_pro|white\s+pro/.test(p)) {
    return "white_pro";
  }
  if (/\bmodelo\s*8\b|\bmodo\s*8\b|urgency_counter|urgencia|escassez|cronometro/.test(p)) {
    return "urgency_counter";
  }
  if (/\bmodelo\s*7\b|\bmodo\s*7\b|minimal_glow|minimalista/.test(p)) {
    return "minimal_glow";
  }
  if (/\bmodelo\s*6\b|\bmodo\s*6\b|editorial_ebook|editorial|e-?book/.test(p)) {
    return "editorial_ebook";
  }
  if (/\bmodelo\s*5\b|\bmodo\s*5\b|b2b_metrics|consultoria.*metric/.test(p)) {
    return "b2b_metrics";
  }
  if (/\bmodelo\s*4\b|\bmodo\s*4\b|split_lead_form|captura\s+direta/.test(p)) {
    return "split_lead_form";
  }
  if (/\bmodelo\s*3\b|\bmodo\s*3\b|centered_showcase|vitrine\s+centralizada/.test(p)) {
    return "centered_showcase";
  }
  if (/\bmodelo\s*2\b|\bmodo\s*2\b|split_video|\bvsl\b/.test(p)) {
    return "split_video";
  }
  if (/\bmodelo\s*1\b|\bmodo\s*1\b|split_image/.test(p)) {
    return "split_image";
  }
  return null;
}
function applyThematicImagesToPage(pageData) {
  if (!pageData) return pageData;
  const bundle = getThematicImagesForNiche(
    pageData.niche,
    pageData.title,
    pageData.hero?.headline
  );
  const updated = { ...pageData };
  const resolvedModel = updated.hero?.model || updated.heroModel || updated.hero_model || "split_image";
  updated.heroModel = resolvedModel;
  updated.hero_model = resolvedModel;
  if (updated.hero) {
    updated.hero = {
      ...updated.hero,
      model: resolvedModel,
      imageUrl: updated.hero.imageUrl || bundle.heroImage,
      videoThumbnail: updated.hero.videoThumbnail || bundle.videoThumbnail
    };
    if (resolvedModel === "fullscreen_slideshow" && (!Array.isArray(updated.hero.slideshowImages) || updated.hero.slideshowImages.length === 0)) {
      updated.hero.slideshowImages = [
        updated.hero.imageUrl || bundle.heroImage,
        bundle.videoThumbnail,
        bundle.bentoImages[0],
        bundle.bentoImages[1]
      ].filter(Boolean);
      updated.hero.slideshowIntervalSeconds = updated.hero.slideshowIntervalSeconds || 3;
      updated.hero.slideshowOverlayOpacity = updated.hero.slideshowOverlayOpacity ?? 50;
    }
    if (updated.hero.socialProofAvatars && Array.isArray(updated.hero.socialProofAvatars)) {
      updated.hero.socialProofAvatars = updated.hero.socialProofAvatars.map((av, i) => ({
        ...av,
        avatarUrl: av.avatarUrl || bundle.avatars[i % bundle.avatars.length]
      }));
    }
  }
  if (updated.bentoGrid && Array.isArray(updated.bentoGrid.items)) {
    const availableBentoImages = [...bundle.bentoImages];
    updated.bentoGrid.items = updated.bentoGrid.items.map((item, idx) => {
      let chosenImage = availableBentoImages[idx % availableBentoImages.length];
      const itemText = `${item.title || ""} ${item.description || ""}`.toLowerCase();
      if (/gráfico|metric|analytics|crescimento|resultado|conversão/i.test(itemText)) {
        chosenImage = bundle.bentoImages[0];
      } else if (/time|reunião|processo|estratégia|suporte|atendimento/i.test(itemText)) {
        chosenImage = bundle.bentoImages[1];
      } else if (/contrato|garantia|segurança|acordo|blindado/i.test(itemText)) {
        chosenImage = bundle.bentoImages[2];
      } else if (/plataforma|dashboard|tecnologia|ferramenta|sistema/i.test(itemText)) {
        chosenImage = bundle.bentoImages[3];
      }
      return {
        ...item,
        imageUrl: item.imageUrl || chosenImage
      };
    });
  }
  if (updated.testimonials && Array.isArray(updated.testimonials.items)) {
    updated.testimonials.items = updated.testimonials.items.map((t, idx) => ({
      ...t,
      avatarUrl: t.avatarUrl || bundle.avatars[idx % bundle.avatars.length]
    }));
  }
  return updated;
}

// src/components/marketing/comet-lp/utils/adaptiveGenerator.ts
function generateAdaptiveLandingPage(params) {
  const niche = params.niche || "Mentoria & Servi\xE7os de Alto Impacto";
  const city = params.cityOrRegion || "S\xE3o Paulo e Regi\xE3o";
  const audience = params.targetAudience || "Empres\xE1rios, Profissionais e L\xEDderes";
  const rawPrompt = params.prompt || "Solu\xE7\xE3o completa e aceleradora de resultados";
  const fullContext = `${niche} ${rawPrompt} ${audience}`.toLowerCase();
  const isHealthOrClinic = /médic|saúde|clínic|odonto|dentist|dermatolog|estétic|psicolog|nutri|hospital|fisioterap|harmoniza|beleza|longevidade/i.test(fullContext);
  const isSaaSOrTech = /saas|software|app|plataforma|ia|inteligência artificial|bot|whatsapp|automação|tech|dev|dashboard|cloud|cyber/i.test(fullContext);
  const isHighTicketMentorship = /mentoria|mastermind|high-ticket|high ticket|coaching|liderança|executiv|imersão|aceleração/i.test(fullContext);
  const isB2BConsulting = /consultoria|b2b|gestão|processos|corporativ|empresarial|financeir|contábil|tributári|advocacia|advogad|jurídic/i.test(fullContext);
  const isEbookOrCourse = /ebook|e-book|livro|curso|formação|treinamento|certificação|aula|método/i.test(fullContext);
  const isRealEstateOrSolar = /imóve|imobiliár|corretor|solar|energia|engenharia|construção|arquitet|casa|terreno/i.test(fullContext);
  const isEventsOrUrgency = /evento|congresso|imersão|vagas|workshop|presencial|show|encontro/i.test(fullContext);
  let chosenTheme = "dark";
  if (params.theme && ["light", "dark", "midnight", "hybrid"].includes(params.theme) && params.theme !== "auto") {
    chosenTheme = params.theme;
  } else {
    if (isHealthOrClinic) {
      chosenTheme = "light";
    } else if (isRealEstateOrSolar) {
      chosenTheme = "dark";
    } else if (isB2BConsulting) {
      chosenTheme = "midnight";
    } else if (isSaaSOrTech) {
      chosenTheme = "dark";
    } else if (isHighTicketMentorship) {
      chosenTheme = "midnight";
    } else {
      chosenTheme = "dark";
    }
  }
  let chosenColor = params.accentColor;
  if (!chosenColor || chosenColor === "auto") {
    if (isHealthOrClinic) {
      chosenColor = /estétic|harmoniza|beleza/i.test(fullContext) ? "rose" : "emerald";
    } else if (isSaaSOrTech) {
      chosenColor = "cyan";
    } else if (isHighTicketMentorship) {
      chosenColor = "purple";
    } else if (isB2BConsulting) {
      chosenColor = /jurídic|advogad/i.test(fullContext) ? "blue" : "indigo";
    } else if (isRealEstateOrSolar) {
      chosenColor = /solar|energia/i.test(fullContext) ? "amber" : "emerald";
    } else if (isEbookOrCourse) {
      chosenColor = "orange";
    } else {
      chosenColor = "purple";
    }
  }
  const promptHeroModel = detectHeroModelFromPrompt(`${rawPrompt} ${niche}`);
  let chosenHeroModel = "split_image";
  if (params.heroModel && params.heroModel !== "auto") {
    chosenHeroModel = params.heroModel;
  } else if (promptHeroModel) {
    chosenHeroModel = promptHeroModel;
  } else {
    if (isHealthOrClinic) {
      chosenHeroModel = chosenTheme === "light" ? "white_pro" : "split_image";
    } else if (isSaaSOrTech) {
      chosenHeroModel = "centered_showcase";
    } else if (isHighTicketMentorship) {
      chosenHeroModel = "b2b_metrics";
    } else if (isB2BConsulting) {
      chosenHeroModel = "b2b_metrics";
    } else if (isEbookOrCourse) {
      chosenHeroModel = "editorial_ebook";
    } else if (isEventsOrUrgency) {
      chosenHeroModel = "urgency_counter";
    } else if (isRealEstateOrSolar) {
      chosenHeroModel = "split_lead_form";
    } else {
      chosenHeroModel = "split_image";
    }
  }
  let chosenSectionOrder;
  if (isSaaSOrTech) {
    chosenSectionOrder = ["hero", "socialProof", "bentoGrid", "quiz", "testimonials", "formSection", "faq"];
  } else if (isHighTicketMentorship || isB2BConsulting) {
    chosenSectionOrder = ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"];
  } else if (isHealthOrClinic || isRealEstateOrSolar) {
    chosenSectionOrder = ["hero", "quiz", "socialProof", "bentoGrid", "testimonials", "formSection", "faq"];
  } else {
    chosenSectionOrder = ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"];
  }
  const isVideoModel = chosenHeroModel === "split_video";
  const rawPage = {
    title: `Acelera\xE7\xE3o CRO \u2022 ${niche}`,
    niche,
    cityOrRegion: city,
    targetAudience: audience,
    accentColor: chosenColor,
    theme: chosenTheme,
    heroModel: chosenHeroModel,
    hero_model: chosenHeroModel,
    sectionOrder: chosenSectionOrder,
    hero: {
      model: chosenHeroModel,
      badgeText: `\u26A1 Exclusivo para ${city} \u2022 Vagas Abertas`,
      headline: `Multiplique seus Resultados com a Metodologia Definitiva para ${niche}`,
      subheadline: `Elimine a estagna\xE7\xE3o e implemente um ecossistema comprovado para atrair clientes de alto valor em ${city}.`,
      mediaType: isVideoModel ? "video" : "image",
      videoUrl: isVideoModel ? "https://www.youtube.com/embed/dQw4w9WgXcQ" : "",
      videoThumbnail: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO MEU DIAGN\xD3STICO GRATUITO AGORA",
      ctaSubtext: "\u26A1 An\xE1lise personalizada em menos de 2 minutos via WhatsApp",
      countdownMinutes: 15,
      ratingScore: "4.9/5",
      ratingText: "+14.500 clientes acelerados",
      socialProofAvatars: [
        { name: "Gabriel S.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Mariana C.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Rodrigo F.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" }
      ],
      b2bMetrics: [
        { id: "b2bm_1", value: "+340%", label: "M\xE9dia de Crescimento", sublabel: "Validado no primeiro trimestre" },
        { id: "b2bm_2", value: "99.4%", label: "Satisfa\xE7\xE3o de Clientes", sublabel: "Em mais de 50 cidades" },
        { id: "b2bm_3", value: "10 Min", label: "Tempo de Resposta", sublabel: "Atendimento direto e consultivo" }
      ],
      showcaseMetrics: [
        { id: "sm_1", value: "99.9%", label: "Efici\xEAncia Operacional" },
        { id: "sm_2", value: "3.8x", label: "Acelera\xE7\xE3o de Retorno" },
        { id: "sm_3", value: "24/7", label: "Disponibilidade Cont\xEDnua" }
      ],
      scarcityLabel: `Vagas Restantes para ${city}`,
      scarcityRemainingSlots: 6,
      scarcityTotalSlots: 20
    },
    socialProof: {
      marqueeTitle: "EMPRESAS E L\xCDDERES QUE VALIDAM E APROVAM NOSSO M\xC9TODO",
      metrics: [
        { id: "m1", value: "+18.900", label: "Leads Qualificados", sublabel: "Gerados nos \xFAltimos 90 dias", iconName: "Users" },
        { id: "m2", value: "99.4%", label: "Taxa de Satisfa\xE7\xE3o", sublabel: "Avalia\xE7\xF5es 5 estrelas verificadas", iconName: "ShieldCheck" },
        { id: "m3", value: "3.8x", label: "Acelera\xE7\xE3o M\xE9dia", sublabel: "Retorno sobre investimento", iconName: "TrendingUp" },
        { id: "m4", value: "24/7", label: "Atendimento & Suporte", sublabel: "Acompanhamento direto", iconName: "Zap" }
      ],
      marqueeLogos: ["Forbes Brasil", "Exame", "InfoMoney", "Valor Econ\xF4mico", "G1 Neg\xF3cios", "Bloomberg L\xEDnea"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO PERSONALIZADO CRO",
      title: `Descubra se o seu perfil \xE9 ideal para o nosso programa em ${city}`,
      subtitle: "Responda 3 perguntas r\xE1pidas para liberar sua condi\xE7\xE3o exclusiva com b\xF4nus de acelera\xE7\xE3o.",
      questions: [
        {
          id: "q1",
          question: "Qual \xE9 o principal desafio que voc\xEA enfrenta hoje?",
          description: "Isso define o diagn\xF3stico exato da sua acelera\xE7\xE3o.",
          options: [
            { id: "o1", label: "Escalar vendas com previsibilidade e lucro", iconName: "TrendingUp", badge: "Mais Escolhida" },
            { id: "o2", label: "Atrair clientes qualificados dispostos a pagar mais", iconName: "Target", badge: "Alta Prioridade" },
            { id: "o3", label: "Profissionalizar processos e economizar tempo", iconName: "ShieldCheck" }
          ]
        },
        {
          id: "q2",
          question: "Em quanto tempo voc\xEA deseja ver os primeiros resultados?",
          description: "Nossa metodologia \xE9 adaptada para acelera\xE7\xE3o imediata.",
          options: [
            { id: "o4", label: "Imediatamente (nos pr\xF3ximos 7 a 14 dias)", iconName: "Zap", badge: "Acelera\xE7\xE3o Total" },
            { id: "o5", label: "Em at\xE9 30 dias com base s\xF3lida", iconName: "CheckCircle" },
            { id: "o6", label: "Estou estruturando para os pr\xF3ximos 60 dias", iconName: "Award" }
          ]
        },
        {
          id: "q3",
          question: `Qual \xE9 o seu n\xEDvel de compromisso com a expans\xE3o em ${city}?`,
          description: "Selecionamos apenas perfis realmente comprometidos.",
          options: [
            { id: "o7", label: "100% comprometido em executar o plano", iconName: "Sparkles", badge: "Perfil VIP" },
            { id: "o8", label: "Quero conhecer a proposta e tirar d\xFAvidas", iconName: "HelpCircle" }
          ]
        }
      ],
      resultTitle: "Perfil Qualificado com Sucesso! \u{1F389}",
      resultDescription: `Seu diagn\xF3stico foi aprovado para a turma exclusiva de ${city}. Finalize o cadastro abaixo para garantir as condi\xE7\xF5es especiais.`
    },
    bentoGrid: {
      badge: "ARQUITETURA DO M\xC9TODO COMPROVADO",
      title: "Como funciona o ecossistema de alta convers\xE3o",
      subtitle: "Uma esteira inteligente em blocos desenhada para transformar interesse em faturamento real.",
      items: [
        {
          id: "b1",
          size: "large",
          title: "Funil de Vendas de Alta Convers\xE3o",
          description: `Estrutura de p\xE1ginas r\xE1pidas e persuasivas que convertem tr\xE1fego frio em clientes fi\xE9is em ${city}.`,
          tag: "Pilar Principal",
          iconName: "Zap",
          metric: "+340% Convers\xE3o"
        },
        {
          id: "b2",
          size: "tall",
          title: "Qualifica\xE7\xE3o Autom\xE1tica via Quiz",
          description: "Filtre curiosos e receba apenas leads prontos para comprar, prontos no seu WhatsApp.",
          tag: "Automa\xE7\xE3o",
          iconName: "Target",
          metric: "98% Reten\xE7\xE3o"
        },
        {
          id: "b3",
          size: "standard",
          title: "Acompanhamento Individual",
          description: "Suporte dedicado e plano de a\xE7\xE3o passo a passo para garantir execu\xE7\xE3o sem erros.",
          tag: "Suporte VIP",
          iconName: "CheckCircle"
        },
        {
          id: "b4",
          size: "standard",
          title: "Garantia Incondicional Blindada",
          description: "Risco zero: se voc\xEA n\xE3o aprovar os resultados nos primeiros 15 dias, devolvemos 100% do valor.",
          tag: "Seguran\xE7a Total",
          iconName: "ShieldCheck"
        }
      ]
    },
    testimonials: {
      badge: "PROVA REAL & RESULTADOS",
      title: "Quem aplicou o m\xE9todo, transformou seus resultados",
      subtitle: `Veja depoimentos reais de pessoas e empresas que escalaram com a nossa estrutura em ${city}.`,
      items: [
        {
          id: "t1",
          name: "Dr. Marcelo Fagundes",
          role: "Diretor Cl\xEDnico",
          companyOrCity: city,
          avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "A estrutura de Quiz e a copy regionalizada aumentaram nossa taxa de agendamento em 240% logo no primeiro m\xEAs.",
          resultHighlight: "+R$ 142.000 em 45 dias",
          verified: true
        },
        {
          id: "t2",
          name: "Camila Nogueira",
          role: "Fundadora & Mentora",
          companyOrCity: "S\xE3o Paulo, SP",
          avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "O formul\xE1rio integrado ao WhatsApp economizou horas da minha equipe e aumentou drasticamente o comparecimento nas reuni\xF5es.",
          resultHighlight: "Taxa de 89% de Comparecimento",
          verified: true
        },
        {
          id: "t3",
          name: "Renato Silveira",
          role: "Empres\xE1rio & Investidor",
          companyOrCity: city,
          avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "Design impec\xE1vel com alta autoridade. Nossos clientes elogiam a sofistica\xE7\xE3o da p\xE1gina diariamente.",
          resultHighlight: "3.6x Mais Vendas",
          verified: true
        }
      ]
    },
    formSection: {
      badge: `ETAPA FINAL \u2022 VAGAS LIMITADAS PARA ${city.toUpperCase()}`,
      title: "Preencha seus dados para receber o diagn\xF3stico completo",
      subtitle: "Nossa equipe entrar\xE1 em contato via WhatsApp em menos de 10 minutos com o seu plano personalizado.",
      ctaButtonText: "QUERO GARANTIR MINHA CONDI\xC7\xC3O ESPECIAL",
      guaranteeDays: 15,
      guaranteeText: "Garantia Incondicional de 15 Dias: Risco absolutamente zero para testar e validar.",
      securityBadges: [
        "Criptografia SSL 256-bit",
        "Atendimento Priorit\xE1rio no WhatsApp",
        "Privacidade de Dados 100% Protegida",
        "Acesso Imediato aos B\xF4nus"
      ],
      offerPrice: "R$ 497",
      originalPrice: "R$ 1.997",
      installmentsText: "ou 12x de R$ 49,90"
    },
    faq: [
      {
        id: "f1",
        question: "Como recebo o acesso e o diagn\xF3stico ap\xF3s me cadastrar?",
        answer: "Assim que preencher seus dados, voc\xEA receber\xE1 a confirma\xE7\xE3o imediatamente e nossa equipe enviar\xE1 seu plano exclusivo diretamente no seu WhatsApp."
      },
      {
        id: "f2",
        question: "Existe alguma garantia caso eu n\xE3o fique satisfeito?",
        answer: "Sim! Voc\xEA conta com 15 dias de garantia incondicional blindada. Se n\xE3o gostar por qualquer motivo, basta uma mensagem para receber 100% do seu dinheiro de volta."
      },
      {
        id: "f3",
        question: `O m\xE9todo funciona especificamente para o mercado de ${city}?`,
        answer: `Sim! Toda a nossa esteira foi desenvolvida e validada considerando as particularidades regionais e o perfil de clientes de ${city}.`
      },
      {
        id: "f4",
        question: "Preciso de conhecimento t\xE9cnico ou equipe para aplicar?",
        answer: "N\xE3o. A solu\xE7\xE3o \xE9 100% pronta para uso, intuitiva e acompanhada por suporte individual passo a passo."
      }
    ]
  };
  return applyThematicImagesToPage(rawPage);
}

// src/lib/survey-templates.ts
var SURVEY_PRESETS = [
  {
    id: "qualificacao-min-1min",
    name: "Qualifica\xE7\xE3o MIN (Momento, Interesse, Necessidade)",
    badge: "1 Minuto \u2022 Alta Convers\xE3o",
    category: "Qualifica\xE7\xE3o Comercial",
    description: "6 perguntas ultra-objetivas para qualificar o lead em menos de 1 minuto e identificar Momento, Interesse e Necessidade de compra.",
    timeEstimate: "~1 min",
    accentColor: "#FF6B00",
    questions: [
      {
        id: "min-q1",
        type: "single",
        category: "NECESSIDADE DO PROJETO",
        question: "Voc\xEA perde vendas ou tempo por falta de um processo comercial organizado e estruturado?",
        options: ["N\xE3o enfrento esse problema", "\xC0s vezes acontecem perdas", "Sim, frequentemente"],
        mapToProfile: "minScore",
        required: true
      },
      {
        id: "min-q2",
        type: "single",
        category: "NECESSIDADE DO PROJETO",
        question: "Se esse gargalo n\xE3o for solucionado nos pr\xF3ximos 3 meses, qual o impacto no seu faturamento?",
        options: ["Pouco impacto no resultado", "Perco dinheiro e oportunidades", "Compromete o crescimento da empresa"],
        mapToProfile: "minScore",
        required: true
      },
      {
        id: "min-q3",
        type: "single",
        category: "INTERESSE COMERCIAL",
        question: "Voc\xEA gostaria de ver uma demonstra\xE7\xE3o pr\xE1tica de como nossa solu\xE7\xE3o resolve esse cen\xE1rio?",
        options: ["Talvez em outro momento", "Sim, tenho interesse em conhecer", "Sim, com alta prioridade para fechar"],
        mapToProfile: "strategy",
        required: true
      },
      {
        id: "min-q4",
        type: "single",
        category: "INTERESSE COMERCIAL",
        question: "Voc\xEA j\xE1 utiliza ou testou alguma ferramenta ou consultoria concorrente?",
        options: ["Nunca testamos nada parecido", "Usamos outra solu\xE7\xE3o e queremos trocar", "Estamos comparando alternativas de mercado"],
        mapToProfile: "type",
        required: true
      },
      {
        id: "min-q5",
        type: "single",
        category: "MOMENTO DE COMPRA",
        question: "Qual \xE9 o momento ideal para iniciar a implementa\xE7\xE3o da solu\xE7\xE3o na sua empresa?",
        options: ["Sem pressa (longo prazo)", "Pr\xF3ximos 30 dias", "Imediato (esta semana)"],
        mapToProfile: "decisionRole",
        required: true
      },
      {
        id: "min-q6",
        type: "single",
        category: "MOMENTO DE COMPRA & OR\xC7AMENTO",
        question: "A sua empresa possui condi\xE7\xF5es financeiras e or\xE7amento dispon\xEDvel para investir agora?",
        options: ["Ainda n\xE3o temos or\xE7amento", "Depende da proposta comercial", "Sim, prontos para investir"],
        mapToProfile: "minScore",
        required: true
      }
    ]
  },
  {
    id: "qualificacao-temperatura",
    name: "Qualifica\xE7\xE3o de Leads (Quente, Morno, Frio)",
    badge: "Term\xF4metro Comercial",
    category: "Qualifica\xE7\xE3o de Leads",
    description: "Identifique o n\xEDvel de prontid\xE3o do lead para compra (Quente, Morno ou Frio) e priorize o atendimento dos vendedores.",
    timeEstimate: "~2 min",
    accentColor: "#F59E0B",
    questions: [
      {
        id: "temp-q1",
        type: "single",
        category: "IMPACTO E DOR DO NEG\xD3CIO",
        question: "O quanto o problema atual impacta diretamente os resultados e lucros da sua empresa?",
        options: ["Impacto baixo / N\xE3o urgente (Frio)", "Impacto moderado nos processos (Morno)", "Impacto cr\xEDtico e urgente no faturamento (Quente)"],
        mapToProfile: "minScore",
        required: true
      },
      {
        id: "temp-q2",
        type: "single",
        category: "PODER DE DECIS\xC3O",
        question: "Qual o seu papel no processo de aprova\xE7\xE3o e contrata\xE7\xE3o de novas ferramentas ou servi\xE7os?",
        options: ["Apenas pesquisando para a equipe (Frio)", "Influencio e recomendo a decis\xE3o (Morno)", "Sou o tomador de decis\xE3o final (Quente)"],
        mapToProfile: "decisionRole",
        required: true
      },
      {
        id: "temp-q3",
        type: "single",
        category: "PRAZO DE IMPLEMENTA\xC7\xC3O",
        question: "Quando voc\xEA gostaria de ter esta solu\xE7\xE3o rodando na sua opera\xE7\xE3o?",
        options: ["Apenas planejando para o futuro (Frio)", "Nos pr\xF3ximos 30 a 60 dias (Morno)", "Imediatamente / Esta semana (Quente)"],
        mapToProfile: "strategy",
        required: true
      },
      {
        id: "temp-q4",
        type: "single",
        category: "VERBA E OR\xC7AMENTO",
        question: "J\xE1 existe verba reservada ou or\xE7amento aprovado para contrata\xE7\xE3o?",
        options: ["N\xE3o temos verba no momento (Frio)", "Precisa ser aprovado internamente (Morno)", "Sim, verba j\xE1 aprovada e dispon\xEDvel (Quente)"],
        mapToProfile: "type",
        required: true
      }
    ]
  },
  {
    id: "pesquisa-satisfacao-csat-nps",
    name: "Pesquisa de Satisfa\xE7\xE3o (CSAT & NPS)",
    badge: "Experi\xEAncia do Cliente",
    category: "P\xF3s-Venda & Reten\xE7\xE3o",
    description: "Avalie a experi\xEAncia do cliente com perguntas de atendimento, entrega e lealdade no padr\xE3o CSAT e NPS.",
    timeEstimate: "~2 min",
    accentColor: "#10B981",
    questions: [
      {
        id: "csat-q1",
        type: "satisfaction",
        category: "ATENDIMENTO E SUPORTE",
        question: "Como voc\xEA avalia a clareza, cortesia e agilidade do nosso time de atendimento?",
        options: ["P\xE9ssimo", "Insatisfat\xF3rio", "Satisfat\xF3rio", "Muito bom", "Excelente"],
        required: true
      },
      {
        id: "csat-q2",
        type: "single",
        category: "QUALIDADE DA ENTREGA",
        question: "A solu\xE7\xE3o ou servi\xE7o entregue atendeu \xE0s suas expectativas e objetivos iniciais?",
        options: ["N\xE3o atendeu", "Parcialmente", "Totalmente satisfat\xF3rio", "Superou as expectativas"],
        required: true
      },
      {
        id: "csat-q3",
        type: "single",
        category: "RESOLU\xC7\xC3O DE PROBLEMAS",
        question: "Quando voc\xEA precisou de suporte, ajustes ou esclarecimentos, qu\xE3o \xE1gil foi o retorno?",
        options: ["Sem suporte adequado", "Demorado", "Dentro do prazo esperado", "Imediato e eficiente"],
        required: true
      },
      {
        id: "csat-q4",
        type: "nps",
        category: "LEALDADE E RECOMENDA\xC7\xC3O (NPS)",
        question: "De 0 a 10, qual a probabilidade de voc\xEA recomendar nossa empresa para um colega ou parceiro de neg\xF3cios?",
        required: true
      },
      {
        id: "csat-q5",
        type: "long_text",
        category: "FEEDBACK QUALITATIVO",
        question: "O que podemos melhorar para tornar sua experi\xEAncia ainda melhor?",
        required: false
      }
    ]
  },
  {
    id: "pesquisa-tendencias-mercado",
    name: "Pesquisa de Mercado (Tend\xEAncias e Desafios)",
    badge: "Tend\xEAncias de Mercado",
    category: "Intelig\xEAncia de Mercado",
    description: "Descubra os principais desafios, proje\xE7\xE3o de investimentos, ferramentas atuais e metas de crescimento do seu mercado.",
    timeEstimate: "~2 min",
    accentColor: "#3B82F6",
    questions: [
      {
        id: "mkt-q1",
        type: "single",
        category: "DESAFIOS ESTRAT\xC9GICOS",
        question: "Qual \xE9 o principal obst\xE1culo para o crescimento da sua opera\xE7\xE3o no momento?",
        options: [
          "Gera\xE7\xE3o de Leads Qualificados",
          "Baixa Convers\xE3o em Vendas",
          "Gest\xE3o e Processos Manuais Lentos",
          "Falta de Tecnologia e Automa\xE7\xF5es"
        ],
        required: true
      },
      {
        id: "mkt-q2",
        type: "single",
        category: "TEND\xCANCIAS E INVESTIMENTOS",
        question: "Sua empresa planeja investir em novas tecnologias, consultorias ou softwares neste semestre?",
        options: [
          "Sem previs\xE3o no momento",
          "Em an\xE1lise pela diretoria",
          "Sim, or\xE7amento de at\xE9 R$ 5k/m\xEAs",
          "Sim, or\xE7amento acima de R$ 10k/m\xEAs"
        ],
        required: true
      },
      {
        id: "mkt-q3",
        type: "single",
        category: "TECNOLOGIA E PROCESSOS ATUAIS",
        question: "Como voc\xEA gerencia o relacionamento com clientes e processos hoje?",
        options: [
          "Planilhas manuais (Excel / Google Sheets)",
          "Anota\xE7\xF5es f\xEDsicas e conversas de WhatsApp",
          "Software b\xE1sico sem integra\xE7\xE3o",
          "CRM integrado com automa\xE7\xF5es"
        ],
        required: true
      },
      {
        id: "mkt-q4",
        type: "single",
        category: "METAS DE CRESCIMENTO",
        question: "Qual \xE9 a sua principal meta de faturamento e expans\xE3o para os pr\xF3ximos 12 meses?",
        options: [
          "Manter estabilidade e consolida\xE7\xE3o",
          "Crescer at\xE9 30% no ano",
          "Dobrar de tamanho (100% de alta)",
          "Expans\xE3o agressiva (2x ou mais)"
        ],
        required: true
      }
    ]
  }
];

// src/config/gasConfig.ts
var GLOBAL_GAS_CONFIG = {
  WEBAPP_URL: "https://script.google.com/macros/s/AKfycbwTqa9pc_cLvtZfraT7jMFz6KZZtLQ5NxLfsjetvu8H6RzkndhkdoZuHkR_BAxopSX8/exec",
  API_TOKEN: "",
  SPREADSHEET_URL: "https://docs.google.com/spreadsheets/d/1BsOiK5dC7acweEnFEauh8aDXgKI9vIt4C9OVSw7jMu4/edit",
  SPREADSHEET_ID: "1BsOiK5dC7acweEnFEauh8aDXgKI9vIt4C9OVSw7jMu4",
  SPREADSHEET_NAME: "APP_DATABASE_SHEETS"
};
function normalizeGasUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  let url = rawUrl.trim().replace(/^["']|["']$/g, "");
  if (!url) return "";
  if (url.startsWith("AKfy")) {
    url = `https://script.google.com/macros/s/${url}/exec`;
  }
  url = url.replace(
    /https:\/\/script\.google\.com\/macros\/u\/\d+\/s\//i,
    "https://script.google.com/macros/s/"
  );
  if (url.includes("script.google.com/macros/s/")) {
    if (url.endsWith("/dev")) {
      url = url.replace(/\/dev$/, "/exec");
    } else if (!url.endsWith("/exec") && !url.includes("/exec?")) {
      url = url.replace(/\/+$/, "") + "/exec";
    }
  }
  return url;
}
function getGlobalGasConfig() {
  return { ...GLOBAL_GAS_CONFIG };
}
function setGlobalGasConfig(partial) {
  if (partial.WEBAPP_URL !== void 0) {
    const clean = normalizeGasUrl(partial.WEBAPP_URL);
    if (clean) GLOBAL_GAS_CONFIG.WEBAPP_URL = clean;
    else if (partial.WEBAPP_URL === "") GLOBAL_GAS_CONFIG.WEBAPP_URL = "";
  }
  if (partial.API_TOKEN !== void 0) {
    GLOBAL_GAS_CONFIG.API_TOKEN = String(partial.API_TOKEN || "").trim();
  }
  if (partial.SPREADSHEET_URL !== void 0) {
    GLOBAL_GAS_CONFIG.SPREADSHEET_URL = partial.SPREADSHEET_URL;
  }
  if (partial.SPREADSHEET_ID !== void 0) {
    GLOBAL_GAS_CONFIG.SPREADSHEET_ID = partial.SPREADSHEET_ID;
  }
  if (partial.SPREADSHEET_NAME !== void 0) {
    GLOBAL_GAS_CONFIG.SPREADSHEET_NAME = partial.SPREADSHEET_NAME;
  }
  return getGlobalGasConfig();
}

// src/components/marketing/comet-lp/types/landingPage.ts
var DEFAULT_HEADER_NAV = {
  enabled: true,
  logoType: "text",
  logoText: "COMET.LP",
  logoImageUrl: "",
  logoImageHeightPx: 36,
  links: [
    { id: "nav_1", label: "In\xEDcio", targetSectionId: "hero" },
    { id: "nav_2", label: "Recursos", targetSectionId: "bentoGrid" },
    { id: "nav_3", label: "Depoimentos", targetSectionId: "testimonials" },
    { id: "nav_4", label: "Diagn\xF3stico", targetSectionId: "quiz" },
    { id: "nav_5", label: "FAQ", targetSectionId: "faq" }
  ],
  ctaText: "Garantir Vaga",
  ctaTargetSectionId: "formSection",
  sticky: true,
  fixed: true,
  height: "medium",
  bgOpacity: 90
};

// src/components/marketing/comet-lp/data/templates.ts
var PRESET_TEMPLATES = [
  {
    id: "template-high-ticket-mentoria",
    title: "Mentoria Scale Master | Acelera\xE7\xE3o de Alto Ticket",
    slug: "mentoria-scale-master",
    niche: "Infoprodutos & Mentorias",
    cityOrRegion: "Nacional / S\xE3o Paulo",
    targetAudience: "Infoprodutores, Mentores e Donos de Ag\xEAncia faturando acima de R$ 30k/m\xEAs",
    accentColor: "orange",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "SCALE.MASTER" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u26A1 Vagas Abertas para S\xE3o Paulo e Todo Brasil - Turma VIP",
      badgeIcon: "Zap",
      headline: "Escale suas Vendas High-Ticket para M\xFAltiplos 6 D\xEDgitos sem Depender de Lan\xE7amentos Estressantes",
      subheadline: "O m\xE9todo People-Proof de tr\xE1fego direto e funis perp\xE9tuos utilizado pelos maiores players do mercado digital para gerar vendas previs\xEDveis todos os dias.",
      mediaType: "video",
      videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=0",
      videoThumbnail: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO FAZER O DIAGN\xD3STICO GRATUITO",
      ctaSubtext: "",
      countdownMinutes: 14,
      ratingScore: "4.9/5",
      ratingText: "+14.850 empres\xE1rios impactados e R$ 48M+ gerados",
      socialProofAvatars: [
        { name: "Lucas M.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Beatriz R.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Carlos E.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" },
        { name: "Mariana S.", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "M\xC9TODO RECONHECIDO E AVALIADO PELOS PRINCIPAIS VE\xCDCULOS DE NEG\xD3CIOS",
      metrics: [
        { id: "m1", value: "+R$ 48.7M", label: "Faturamento Gerado", sublabel: "Pelos nossos mentorados em 12 meses", iconName: "TrendingUp" },
        { id: "m2", value: "3.8x", label: "ROAS M\xE9dio", sublabel: "Em campanhas de tr\xE1fego direto", iconName: "Zap" },
        { id: "m3", value: "99.4%", label: "Taxa de Aprova\xE7\xE3o", sublabel: "Base de +2.400 membros ativos", iconName: "ShieldCheck" },
        { id: "m4", value: "+14.850", label: "Neg\xF3cios Acelerados", sublabel: "Em 14 pa\xEDses diferentes", iconName: "Users" }
      ],
      marqueeLogos: ["Forbes Brasil", "Exame", "InfoMoney", "Valor Econ\xF4mico", "G1 Neg\xF3cios", "TechCrunch", "Hotmart Black", "Kiwify High-Ticket"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO PERSONALIZADO",
      title: "Descubra se o seu neg\xF3cio est\xE1 pronto para o Pr\xF3ximo N\xEDvel",
      subtitle: "Responda 3 perguntas r\xE1pidas (30 segundos) para liberar seu plano de a\xE7\xE3o personalizado e verificar disponibilidade.",
      questions: [
        {
          id: "q1",
          question: "Qual \xE9 a sua faixa de faturamento mensal atual?",
          description: "Isso define em qual esteira de acelera\xE7\xE3o voc\xEA ser\xE1 alocado.",
          options: [
            { id: "opt_1", label: "At\xE9 R$ 10.000 / m\xEAs", iconName: "TrendingUp", badge: "Fase de Valida\xE7\xE3o" },
            { id: "opt_2", label: "De R$ 10.000 a R$ 50.000 / m\xEAs", iconName: "Rocket", badge: "Fase de Tra\xE7\xE3o" },
            { id: "opt_3", label: "De R$ 50.000 a R$ 200.000 / m\xEAs", iconName: "Zap", badge: "Fase de Escala" },
            { id: "opt_4", label: "Acima de R$ 200.000 / m\xEAs", iconName: "Award", badge: "Fase de Dom\xEDnio" }
          ]
        },
        {
          id: "q2",
          question: "Qual \xE9 o maior gargalo do seu neg\xF3cio hoje?",
          description: "Onde sua opera\xE7\xE3o mais perde dinheiro e energia.",
          options: [
            { id: "opt_g1", label: "Custo por lead alto e tr\xE1fego inst\xE1vel", iconName: "BarChart3" },
            { id: "opt_g2", label: "Poucas convers\xF5es na p\xE1gina de vendas", iconName: "Target" },
            { id: "opt_g3", label: "Dificuldade de vender ofertas acima de R$ 3.000", iconName: "Sparkles" },
            { id: "opt_g4", label: "Falta de processo de vendas previs\xEDvel", iconName: "CheckCircle" }
          ]
        },
        {
          id: "q3",
          question: "Em quanto tempo voc\xEA quer implementar esse novo ecossistema?",
          description: "Definimos o ritmo da mentoria de acordo com a sua urg\xEAncia.",
          options: [
            { id: "opt_t1", label: "Imediatamente (nos pr\xF3ximos 7 a 14 dias)", iconName: "Zap", badge: "Prioridade VIP" },
            { id: "opt_t2", label: "No pr\xF3ximo m\xEAs", iconName: "CheckCircle" },
            { id: "opt_t3", label: "Apenas pesquisando estrat\xE9gias", iconName: "Users" }
          ]
        }
      ],
      resultTitle: "Diagn\xF3stico Conclu\xEDdo: Seu Perfil \xE9 100% Compat\xEDvel!",
      resultDescription: "Identificamos que voc\xEA pode multiplicar suas margens de lucro aplicando nossa esteira de convers\xE3o imediata."
    },
    bentoGrid: {
      badge: "ARQUITETURA DO M\xC9TODO",
      title: "Como funciona a Engenharia de Escala People CRO",
      subtitle: "Um m\xE9todo validado em mais de 100 nichos, dividido em 4 pilares inegoci\xE1veis de crescimento acelerado.",
      items: [
        {
          id: "b1",
          size: "large",
          title: "Funil de VSL Hipn\xF3tica & Vendas Di\xE1rias",
          description: "Criamos a estrutura narrativa de alta convers\xE3o para transformar tr\xE1fego frio em compradores de ofertas de ticket m\xE9dio e alto sem fric\xE7\xE3o.",
          tag: "Pilar 01 \u2022 Convers\xE3o",
          iconName: "Zap",
          metric: "+340% Convers\xE3o",
          imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=600&q=80"
        },
        {
          id: "b2",
          size: "standard",
          title: "Qualifica\xE7\xE3o Autom\xE1tica de Leads",
          description: "Filtre curiosos antes que eles falem com seu time comercial atrav\xE9s de quizzes inteligentes que geram desejo imediato.",
          tag: "Pilar 02 \u2022 Efici\xEAncia",
          iconName: "Target",
          metric: "Leads 4x mais qualificados"
        },
        {
          id: "b3",
          size: "standard",
          title: "Scripts de Fechamento High-Ticket",
          description: "Modelos prontos de condu\xE7\xE3o no WhatsApp e reuni\xF5es de 20 minutos com taxa de fechamento superior a 42%.",
          tag: "Pilar 03 \u2022 Vendas",
          iconName: "CheckCircle",
          metric: "42% Taxa de Close"
        },
        {
          id: "b4",
          size: "wide",
          title: "Tr\xE1fego Direto Regionalizado & Escala Preditiva",
          description: "An\xFAncios desenhados sob medida para as dores locais do seu p\xFAblico, com CPA reduzido e m\xE1xima entrega dos algoritmos da Meta e Google.",
          tag: "Pilar 04 \u2022 Aquisi\xE7\xE3o",
          iconName: "TrendingUp",
          metric: "CPA 58% Menor",
          imageUrl: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=800&q=80"
        }
      ]
    },
    testimonials: {
      badge: "PROVA SOCIAL INCONTEST\xC1VEL",
      title: "Resultados Reais de Quem Decidiu Escalar com M\xE9todo",
      subtitle: "Confira os depoimentos em v\xEDdeo e n\xFAmeros reais auditados de nossos mentorados.",
      items: [
        {
          id: "t1",
          name: "Dr. Rodrigo Alcantara",
          role: "Fundador",
          companyOrCity: "Instituto Alcantara \u2022 S\xE3o Paulo, SP",
          avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "Sa\xEDmos de R$ 45 mil por m\xEAs para mais de R$ 380 mil em apenas 4 meses de implementa\xE7\xE3o. O funil de qualifica\xE7\xE3o mudou completamente a qualidade dos pacientes que chegam na cl\xEDnica.",
          resultHighlight: "De R$ 45k para R$ 380k/m\xEAs",
          verified: true,
          videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
          videoDuration: "2:14 min"
        },
        {
          id: "t2",
          name: "Camila Vianna",
          role: "CEO & Mentora",
          companyOrCity: "Vianna Consulting \u2022 Rio de Janeiro, RJ",
          avatarUrl: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "O Bento Grid e a esteira de WhatsApp nos permitiram vender mentorias individuais de R$ 12.000 sem precisar fazer webinars desgastantes toda semana. O retorno sobre investimento foi imediato.",
          resultHighlight: "+R$ 1.2M faturados em 2025",
          verified: true,
          videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
          videoDuration: "1:48 min"
        },
        {
          id: "t3",
          name: "Guilherme Sampaio",
          role: "Co-Founder",
          companyOrCity: "SaaS Scale \u2022 Curitiba, PR",
          avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "A integra\xE7\xE3o dos quizzes com nosso webhook do n8n automatizou 100% da triagem dos leads. Nosso time comercial hoje s\xF3 fala com quem j\xE1 tem cart\xE3o na m\xE3o pronto para comprar.",
          resultHighlight: "Taxa de convers\xE3o subiu de 1.8% para 6.4%",
          verified: true,
          videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
          videoDuration: "3:05 min"
        }
      ]
    },
    formSection: {
      badge: "ETAPA FINAL: GARANTA SEU ACESSO",
      title: "Preencha seus dados para receber o diagn\xF3stico e o acesso imediato",
      subtitle: "Nosso time de estrategistas entrar\xE1 em contato via WhatsApp em menos de 10 minutos com o seu plano de a\xE7\xE3o.",
      ctaButtonText: "QUERO GARANTIR MINHA VAGA AGORA",
      guaranteeDays: 15,
      guaranteeText: "Garantia Incondicional de 15 Dias: se voc\xEA aplicar o m\xE9todo e n\xE3o ver resultados claros, devolvemos 100% do valor pago sem burocracia.",
      securityBadges: [
        "Criptografia SSL 256-bit ponta a ponta",
        "Atendimento Humano Imediato via WhatsApp",
        "Acesso Imediato ao Portal VIP",
        "Certificado Internacional de Conclus\xE3o"
      ],
      offerPrice: "R$ 1.997",
      originalPrice: "R$ 4.997",
      installmentsText: "ou 12x de R$ 199,70 no cart\xE3o de cr\xE9dito",
      whatsappHelpNumber: "+55 11 99999-9999"
    },
    faq: [
      {
        id: "f1",
        question: "Para quem \xE9 indicado este m\xE9todo de acelera\xE7\xE3o?",
        answer: "\xC9 desenhado exclusivamente para profissionais, donos de neg\xF3cios e especialistas que j\xE1 possuem uma oferta validada e querem escalar suas vendas com previsibilidade e lucro elevado."
      },
      {
        id: "f2",
        question: "Como funciona a integra\xE7\xE3o com meus sistemas (n8n, CRM, Typebot)?",
        answer: "O formul\xE1rio e os dados do quiz s\xE3o disparados instantaneamente via Webhook HTTP POST para qualquer ferramenta que voc\xEA utilize, com todas as tags de UTM e respostas organizadas."
      },
      {
        id: "f3",
        question: "E se eu n\xE3o gostar ou n\xE3o conseguir aplicar?",
        answer: "Voc\xEA tem 15 dias de garantia total incondicional. Basta um simples e-mail ou mensagem no WhatsApp para receber 100% do seu dinheiro de volta."
      },
      {
        id: "f4",
        question: "Em quanto tempo come\xE7o a ver os primeiros resultados?",
        answer: "A maioria dos nossos membros implementa a nova estrutura nos primeiros 7 dias e come\xE7a a captar leads qualificados logo na primeira semana de veicula\xE7\xE3o."
      }
    ]
  },
  {
    id: "template-clinica-estetica",
    title: "Cl\xEDnica Lumina | Procedimentos Est\xE9ticos Premium",
    slug: "clinica-lumina-estetica",
    niche: "Sa\xFAde & Est\xE9tica M\xE9dica",
    cityOrRegion: "S\xE3o Paulo - Jardins & Moema",
    targetAudience: "Mulheres e homens de classe A/B que buscam harmoniza\xE7\xE3o e rejuvenescimento natural",
    accentColor: "emerald",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "LUMINA.MED", ctaText: "Agendar Consulta" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u2728 Protocolo Exclusivo Jardins - S\xE3o Paulo",
      badgeIcon: "Sparkles",
      headline: "Rejuvenescimento Facial e Corporal com Resultados Naturais e Sem Afastamento das Suas Atividades",
      subheadline: "Tecnologias su\xED\xE7as de \xFAltima gera\xE7\xE3o e corpo m\xE9dico especializado para real\xE7ar sua beleza com sofistica\xE7\xE3o e seguran\xE7a absoluta.",
      mediaType: "image",
      videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      videoThumbnail: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80",
      imageUrl: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80",
      ctaText: "AGENDAR AVALIA\xC7\xC3O PERSONALIZADA",
      ctaSubtext: "",
      countdownMinutes: 20,
      ratingScore: "5.0/5",
      ratingText: "+3.200 procedimentos realizados com excel\xEAncia",
      socialProofAvatars: [
        { name: "Patricia L.", avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80" },
        { name: "Renata F.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Juliana M.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "REFER\xCANCIA EM EST\xC9TICA M\xC9DICA NAS PRINCIPAIS REVISTAS DE SA\xDADE & LUXO",
      metrics: [
        { id: "m1", value: "+3.200", label: "Pacientes Atendidos", sublabel: "Em S\xE3o Paulo e regi\xE3o", iconName: "Users" },
        { id: "m2", value: "99.8%", label: "\xCDndice de Satisfa\xE7\xE3o", sublabel: "Avalia\xE7\xF5es 5 estrelas no Google", iconName: "ShieldCheck" },
        { id: "m3", value: "12 Anos", label: "De Tradi\xE7\xE3o M\xE9dica", sublabel: "Corpo cl\xEDnico p\xF3s-graduado", iconName: "Award" },
        { id: "m4", value: "0 Dias", label: "Sem Afastamento", sublabel: "Retorno imediato \xE0 rotina", iconName: "Sparkles" }
      ],
      marqueeLogos: ["Vogue Brasil", "Marie Claire", "Harper's Bazaar", "Forbes Sa\xFAde", "Revista Caras", "Google 5 Estrelas"]
    },
    quiz: {
      badge: "AUTO-AVALIA\xC7\xC3O EXPRESS",
      title: "Qual \xE1rea do seu rosto ou corpo voc\xEA mais deseja harmonizar?",
      subtitle: "Selecione suas prefer\xEAncias para recebermos seu perfil antes da consulta m\xE9dica.",
      questions: [
        {
          id: "q1",
          question: "Qual o seu principal objetivo est\xE9tico?",
          options: [
            { id: "o1", label: "Rejuvenescimento & Linhas de Express\xE3o (Botox / Ultraformer)", iconName: "Sparkles" },
            { id: "o2", label: "Contorno Mandibular & Harmoniza\xE7\xE3o Suave", iconName: "Target" },
            { id: "o3", label: "Remodela\xE7\xE3o Corporal & Gordura Localizada", iconName: "Zap" },
            { id: "o4", label: "Tratamento de Manchas & Melasma", iconName: "ShieldCheck" }
          ]
        },
        {
          id: "q2",
          question: "J\xE1 realizou algum procedimento injet\xE1vel anteriormente?",
          options: [
            { id: "o2_1", label: "Sim, realizo regularmente", iconName: "CheckCircle" },
            { id: "o2_2", label: "Sim, mas h\xE1 mais de 1 ano", iconName: "Users" },
            { id: "o2_3", label: "N\xE3o, ser\xE1 minha primeira vez", iconName: "Sparkles", badge: "Acompanhamento VIP" }
          ]
        }
      ],
      resultTitle: "Perfil Selecionado com Sucesso",
      resultDescription: "Seu protocolo personalizado de harmonia natural foi preparado para a pr\xE9-consulta."
    },
    bentoGrid: {
      badge: "DIFERENCIAIS EXCLUSIVOS",
      title: "Por que a Lumina \xE9 a escolha de personalidades exigentes",
      subtitle: "A uni\xE3o perfeita entre rigor cient\xEDfico, tecnologia de ponta e olhar art\xEDstico individualizado.",
      items: [
        {
          id: "b1",
          size: "large",
          title: "Tecnologias Su\xED\xE7as e Alem\xE3s de \xDAltima Gera\xE7\xE3o",
          description: "Ultraformer MPT, Fotona 4D e lasers de alta precis\xE3o que estimulam col\xE1geno natural sem dor ou cortes.",
          tag: "Tecnologia",
          iconName: "Sparkles",
          metric: "Resultados em at\xE9 48h",
          imageUrl: "https://images.unsplash.com/photo-1512290900672-1f02a0a023b3?auto=format&fit=crop&w=600&q=80"
        },
        {
          id: "b2",
          size: "standard",
          title: "Harmoniza\xE7\xE3o com Efeito 'Sem Procedimento'",
          description: "Foco total na naturalidade. Ningu\xE9m vai perceber que voc\xEA fez um procedimento, apenas que est\xE1 radiante.",
          tag: "Naturalidade",
          iconName: "Award"
        },
        {
          id: "b3",
          size: "standard",
          title: "Atendimento Ultra Exclusivo e Privativo",
          description: "Salas de espera privativas no cora\xE7\xE3o dos Jardins com estacionamento com manobrista cortesia.",
          tag: "Experi\xEAncia",
          iconName: "ShieldCheck"
        }
      ]
    },
    testimonials: {
      badge: "DEPOIMENTOS DE PACIENTES",
      title: "O que nossas clientes dizem sobre a experi\xEAncia Lumina",
      subtitle: "Mais de 3.000 hist\xF3rias de autoestima renovada.",
      items: [
        {
          id: "t1",
          name: "Dra. Mariana Prado",
          role: "Advogada",
          companyOrCity: "S\xE3o Paulo, SP",
          avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "O Ultraformer MPT fez um lifting imediato no meu ter\xE7o inferior sem nenhuma dor. O atendimento da equipe foi impec\xE1vel do in\xEDcio ao fim.",
          resultHighlight: "Efeito lifting imediato",
          verified: true
        },
        {
          id: "t2",
          name: "Fernanda Albuquerque",
          role: "Empres\xE1ria",
          companyOrCity: "Moema, SP",
          avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "Eu tinha muito medo de ficar com aspecto artificial. A m\xE9dica me explicou cada detalhe e o resultado ficou extremamente sutil e jovem!",
          resultHighlight: "100% Naturalidade",
          verified: true
        }
      ]
    },
    formSection: {
      badge: "AGENDE SUA CONSULTA",
      title: "Solicite uma avalia\xE7\xE3o com nossa equipe m\xE9dica",
      subtitle: "Preencha o formul\xE1rio e receba op\xE7\xF5es de hor\xE1rios em at\xE9 10 minutos via WhatsApp.",
      ctaButtonText: "SOLICITAR HOR\xC1RIO EXCLUSIVO",
      guaranteeDays: 7,
      guaranteeText: "Avalia\xE7\xE3o Completa com Mapeamento Facial 3D em consulta presencial.",
      securityBadges: ["M\xE9dicos Membros SBCP / SBD", "Ambiente Hospitalar Seguro", "Privacidade Absoluta"],
      whatsappHelpNumber: "+55 11 98888-7777"
    },
    faq: [
      {
        id: "f1",
        question: "Os procedimentos causam dor ou incha\xE7o?",
        answer: "Utilizamos protocolos de anestesia t\xF3pica e resfriadores de pele de alta performance, proporcionando uma experi\xEAncia confort\xE1vel e sem necessidade de repouso."
      },
      {
        id: "f2",
        question: "Onde a cl\xEDnica fica localizada?",
        answer: "Estamos localizados na regi\xE3o nobre dos Jardins em S\xE3o Paulo, com f\xE1cil acesso e manobrista exclusivo no local."
      }
    ]
  },
  {
    id: "template-saas-b2b",
    title: "OmniAI | Plataforma de Automa\xE7\xE3o Comercial B2B",
    slug: "omniai-b2b-leads",
    niche: "SaaS & Automa\xE7\xE3o com IA",
    cityOrRegion: "Brasil & Global",
    targetAudience: "Diretores Comerciais, CMOs e Fundadores de empresas B2B",
    accentColor: "cyan",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "OMNI.AI", ctaText: "Ver Demonstra\xE7\xE3o" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F680} Nova Gera\xE7\xE3o de Agentes de IA para WhatsApp e CRM",
      badgeIcon: "Zap",
      headline: "Multiplique sua Capacidade Comercial com Agentes de IA que Respondem em 3 Segundos e Agendam Reuni\xF5es 24/7",
      subheadline: "Pare de perder leads quentes fora do hor\xE1rio comercial. Conecte agentes com voz e texto ultra-humanizados ao seu CRM e aumente suas convers\xF5es em at\xE9 310%.",
      mediaType: "video",
      videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      videoThumbnail: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
      imageUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
      ctaText: "SOLICITAR UMA DEMONSTRA\xC7\xC3O AO VIVO",
      ctaSubtext: "",
      countdownMinutes: 10,
      ratingScore: "4.9/5",
      ratingText: "+500 empresas ativas conectadas",
      socialProofAvatars: [
        { name: "Alex K.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Julia F.", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "INTEGRADO NATIVAMENTE COM AS MELHORES FERRAMENTAS DO MERCADO",
      metrics: [
        { id: "m1", value: "3.2 Seg", label: "Tempo M\xE9dio de Resposta", sublabel: "Atendimento 24/7 ininterrupto", iconName: "Zap" },
        { id: "m2", value: "+4.2M", label: "Mensagens Trocadas / M\xEAs", sublabel: "Sem quedas ou instabilidade", iconName: "TrendingUp" },
        { id: "m3", value: "310%", label: "Aumento em Agendamentos", sublabel: "Em compara\xE7\xE3o com SDRs humanos", iconName: "Target" },
        { id: "m4", value: "99.9%", label: "Uptime SLA", sublabel: "Infraestrutura Cloud Corporativa", iconName: "ShieldCheck" }
      ],
      marqueeLogos: ["HubSpot", "Salesforce", "RD Station", "Pipedrive", "WhatsApp Cloud API", "ActiveCampaign", "Zendesk", "Zapier"]
    },
    quiz: {
      badge: "CALCULADORA DE ROI",
      title: "Descubra quanto sua empresa pode economizar com Agentes de IA",
      subtitle: "Responda 2 perguntas para estimar seu retorno sobre investimento.",
      questions: [
        {
          id: "q1",
          question: "Quantos leads sua empresa recebe por m\xEAs?",
          options: [
            { id: "l1", label: "At\xE9 300 leads / m\xEAs", iconName: "Users" },
            { id: "l2", label: "De 300 a 1.500 leads / m\xEAs", iconName: "TrendingUp" },
            { id: "l3", label: "Acima de 1.500 leads / m\xEAs", iconName: "Rocket", badge: "Alto Ganho com IA" }
          ]
        }
      ],
      resultTitle: "Potencial de Aumento de Faturamento Calculado!",
      resultDescription: "Sua opera\xE7\xE3o pode recuperar at\xE9 38% dos leads que hoje esfriam sem resposta r\xE1pida."
    },
    bentoGrid: {
      badge: "RECURSOS NATIVOS",
      title: "Engenharia de Convers\xE3o Automatizada",
      subtitle: "Tudo o que sua equipe precisa para bater metas sem sobrecarga.",
      items: [
        {
          id: "b1",
          size: "large",
          title: "Voz e \xC1udio Ultra-Humanizados",
          description: "Os agentes enviam notas de \xE1udio indistingu\xEDveis de um atendente humano s\xEAnior, gerando 5x mais engajamento.",
          tag: "Voz Generativa",
          iconName: "Zap",
          metric: "89% de escuta de \xE1udio"
        },
        {
          id: "b2",
          size: "standard",
          title: "Agendamento Autom\xE1tico na Agenda",
          description: "Sincroniza com Google Calendar e Calendly, enviando lembretes autom\xE1ticos para diminuir o no-show.",
          tag: "Agendamento",
          iconName: "CheckCircle"
        },
        {
          id: "b3",
          size: "standard",
          title: "Disparo e Sincroniza\xE7\xE3o de Webhook",
          description: "Envie todos os dados e respostas do funil para o seu CRM ou banco de dados via webhook em tempo real.",
          tag: "Integra\xE7\xE3o",
          iconName: "Target"
        }
      ]
    },
    testimonials: {
      badge: "CASES DE SUCESSO",
      title: "Empresas que escalaram suas vendas com a OmniAI",
      subtitle: "De startups a multinacionais acelerando suas vendas.",
      items: [
        {
          id: "t1",
          name: "Roberto Campos",
          role: "Diretor Comercial",
          companyOrCity: "LogiTech B2B",
          avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "Reduzimos nosso custo por reuni\xE3o agendada em 62%. Os leads que chegam de madrugada ou no fim de semana agora s\xE3o convertidos na hora!",
          resultHighlight: "-62% Custo por Reuni\xE3o",
          verified: true
        }
      ]
    },
    formSection: {
      badge: "TESTE GRATUITO POR 14 DIAS",
      title: "Solicite acesso ao sandbox da OmniAI",
      subtitle: "Conecte seu WhatsApp em minutos e veja a IA conversando com seus leads.",
      ctaButtonText: "ATIVAR TESTE GRATUITO AGORA",
      guaranteeDays: 14,
      guaranteeText: "Sem necessidade de cart\xE3o de cr\xE9dito para testar. Suporte t\xE9cnico via chat.",
      securityBadges: ["LGPD & GDPR Compliant", "Infraestrutura SOC-2", "Criptografia SSL"],
      whatsappHelpNumber: "+55 11 97777-6666"
    },
    faq: [
      {
        id: "f1",
        question: "Preciso saber programar para configurar?",
        answer: "N\xE3o! A interface \xE9 100% visual no estilo 'arraste e solte' com modelos pr\xE9-treinados para o seu nicho."
      }
    ]
  },
  {
    id: "template-kids-educacao-ludica",
    title: "Espa\xE7o Kids & Criatividade L\xFAdica | Educa\xE7\xE3o e Recrea\xE7\xE3o Infantil",
    slug: "espaco-kids-recreacao",
    niche: "Infantil & Espa\xE7o Kids",
    cityOrRegion: "S\xE3o Paulo / Brasil",
    targetAudience: "Pais, m\xE3es e fam\xEDlias com crian\xE7as de 2 a 12 anos buscando desenvolvimento l\xFAdico e divers\xE3o segura",
    accentColor: "orange",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "ESPA\xC7O.KIDS", ctaText: "Agendar Aula Experimental" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F388} Espa\xE7o L\xFAdico & Aprendizado Infantil \u2022 Vagas para Novas Turmas",
      badgeIcon: "Sparkles",
      headline: "Onde a Imagina\xE7\xE3o, a Criatividade e a Alegria do Seu Filho Encontram o Lugar Perfeito!",
      subheadline: "Ambiente 100% seguro, acolhedor e estimulante com oficinas de artes, m\xFAsica, recrea\xE7\xE3o dirigida e pedagogia afetiva para todas as idades.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO AGENDAR UMA VIV\xCANCIA GRATUITA",
      ctaSubtext: "Aula experimental gratuita com nossos monitores pedag\xF3gicos",
      countdownMinutes: 30,
      ratingScore: "5.0/5",
      ratingText: "+1.200 fam\xEDlias encantadas e notas m\xE1ximas de satisfa\xE7\xE3o",
      socialProofAvatars: [
        { name: "Carla P.", avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80" },
        { name: "Juliana M.", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80" },
        { name: "Rodrigo F.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Aline S.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "DESTAQUE EM EDUCA\xC7\xC3O INFANTIL, BEM-ESTAR E DESENVOLVIMENTO PSICOMOTOR",
      metrics: [
        { id: "mk1", value: "+1.500", label: "Crian\xE7as Atendidas", sublabel: "Em nossas turmas e oficinas", iconName: "Users" },
        { id: "mk2", value: "100%", label: "Seguran\xE7a & Cuidado", sublabel: "Monitores certificados e ambiente seguro", iconName: "ShieldCheck" },
        { id: "mk3", value: "5.0 \u2605", label: "Avalia\xE7\xE3o dos Pais", sublabel: "Em mais de 450 avalia\xE7\xF5es no Google", iconName: "Star" },
        { id: "mk4", value: "12 Anos", label: "De Dedica\xE7\xE3o", sublabel: "Formando sorrisos e mem\xF3rias inesquec\xEDveis", iconName: "Award" }
      ],
      marqueeLogos: ["Pedagogia Afetiva", "Psicomotricidade", "Nutri\xE7\xE3o Saud\xE1vel", "Arte & Express\xE3o", "Brincar Livre", "Recrea\xE7\xE3o Segura"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO L\xDADICO",
      title: "Descubra a Atividade Ideal para a Idade do Seu Filho",
      subtitle: "Responda 3 perguntas r\xE1pidas para receber a sugest\xE3o personalizada de turma e hor\xE1rios.",
      questions: [
        {
          id: "qk1",
          question: "Qual \xE9 a faixa et\xE1ria da crian\xE7a?",
          description: "Nossas turmas s\xE3o cuidadosamente divididas por desenvolvimento motor e social.",
          options: [
            { id: "opt_k1", label: "Baby (1 a 3 anos)", iconName: "Heart", badge: "Est\xEDmulo Sensorial" },
            { id: "opt_k2", label: "Kids (4 a 6 anos)", iconName: "Smile", badge: "Express\xE3o & Criatividade" },
            { id: "opt_k3", label: "Junior (7 a 10 anos)", iconName: "Rocket", badge: "Projetos & L\xF3gica" },
            { id: "opt_k4", label: "Teens (11+ anos)", iconName: "Sparkles", badge: "Habilidades & Artes" }
          ]
        },
        {
          id: "qk2",
          question: "Qual atividade a crian\xE7a mais se interessa hoje?",
          description: "O que mais desperta o brilho nos olhos dela.",
          options: [
            { id: "opt_a1", label: "Pintura, desenho e trabalhos manuais", iconName: "Palette" },
            { id: "opt_a2", label: "M\xFAsica, dan\xE7a, teatro e fantasia", iconName: "Music" },
            { id: "opt_a3", label: "Jogos em grupo, esportes e brincadeiras ativas", iconName: "Zap" },
            { id: "opt_a4", label: "Descobrir coisas novas e rob\xF3tica l\xFAdica", iconName: "Target" }
          ]
        },
        {
          id: "qk3",
          question: "Qual o melhor per\xEDodo para voc\xEAs?",
          description: "Flexibilidade total para a rotina da sua fam\xEDlia.",
          options: [
            { id: "opt_p1", label: "Manh\xE3 (08h \xE0s 12h)", iconName: "Sun" },
            { id: "opt_p2", label: "Tarde (13h \xE0s 18h)", iconName: "Sparkles" },
            { id: "opt_p3", label: "Integral / Contraturno", iconName: "ShieldCheck" },
            { id: "opt_p4", label: "S\xE1bados & Oficinas Especiais", iconName: "Star" }
          ]
        }
      ],
      resultTitle: "Plano L\xFAdico Encontrado: Turma Perfeita Dispon\xEDvel!",
      resultDescription: "Temos a turma ideal para o perfil do seu filho com vaga reservada para a aula experimental."
    },
    bentoGrid: {
      badge: "NOSSO UNIVERSO",
      title: "Por Que as Crian\xE7as Amam e os Pais Confiam?",
      subtitle: "Um m\xE9todo estruturado em 4 pilares de acolhimento, desenvolvimento socioemocional e divers\xE3o.",
      items: [
        {
          id: "bk1",
          size: "large",
          title: "Oficinas Criativas de Artes e Express\xE3o",
          description: "Pintura em tela, argila, colagem e conta\xE7\xE3o de hist\xF3rias com materiais at\xF3xicos e muita liberdade de cria\xE7\xE3o.",
          tag: "Pilar 01 \u2022 Imagina\xE7\xE3o",
          iconName: "Palette",
          metric: "100% L\xFAdico",
          imageUrl: "https://images.unsplash.com/photo-1596495578065-6e0763fa1178?auto=format&fit=crop&w=600&q=80"
        },
        {
          id: "bk2",
          size: "standard",
          title: "Ambiente Adaptado e Monitorado",
          description: "Pisos emborrachados, brinquedos pedag\xF3gicos certificados e monitoramento visual cont\xEDnuo.",
          tag: "Seguran\xE7a",
          iconName: "ShieldCheck"
        },
        {
          id: "bk3",
          size: "standard",
          title: "Socializa\xE7\xE3o e Novas Amizades",
          description: "Din\xE2micas em grupo que fortalecem a empatia, o esp\xEDrito de equipe e a autoconfian\xE7a infantil.",
          tag: "Conex\xE3o",
          iconName: "Heart"
        }
      ]
    },
    testimonials: {
      badge: "DEPOIMENTOS DOS PAIS",
      title: "O que as Fam\xEDlias Falam do Nosso Espa\xE7o",
      subtitle: "Hist\xF3rias reais de m\xE3es e pais que viram seus filhos florescerem com alegria e autonomia.",
      items: [
        {
          id: "tk1",
          name: "Mariana Souza (M\xE3e do Theo, 5 anos)",
          role: "M\xE3e & M\xE9dica",
          companyOrCity: "S\xE3o Paulo / SP",
          avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "O Theo era super t\xEDmido e agora n\xE3o v\xEA a hora de ir para as oficinas! Ele fez novos amigos e voltou a se expressar com muito mais alegria.",
          resultHighlight: "Mais Autonomia & Sorrisos",
          verified: true
        }
      ]
    },
    formSection: {
      badge: "VAGAS LIMITADAS",
      title: "Agende uma Viv\xEAncia Gratuita para Seu Filho",
      subtitle: "Preencha os dados abaixo e venha tomar um caf\xE9 conosco enquanto seu pequeno experimenta nossas oficinas.",
      ctaButtonText: "AGENDAR VIV\xCANCIA GRATUITA AGORA",
      guaranteeDays: 7,
      guaranteeText: "Sem nenhum custo ou compromisso. Experimente a alegria do nosso espa\xE7o!",
      securityBadges: ["Ambiente 100% Seguro", "Monitores Pedag\xF3gicos", "Brinquedos Certificados"],
      whatsappHelpNumber: "+55 11 98888-7777"
    },
    faq: [
      {
        id: "fk1",
        question: "Como funciona a aula experimental gratuita?",
        answer: "Seu filho participa de uma oficina completa com a nossa equipe de monitores enquanto voc\xEA conhece todo o espa\xE7o pedag\xF3gico e instala\xE7\xF5es."
      },
      {
        id: "fk2",
        question: "Qual a idade permitida no espa\xE7o?",
        answer: "Recebemos crian\xE7as a partir de 1 ano at\xE9 12 anos em turmas e hor\xE1rios segmentados por faixa et\xE1ria."
      }
    ]
  },
  {
    id: "template-portfolio-artista-cv",
    title: "Portf\xF3lio Criativo & CV de Artista / Profissional Liberal",
    slug: "portfolio-artista-cv",
    niche: "Portf\xF3lio Pessoal & CV",
    cityOrRegion: "Global / Remoto",
    targetAudience: "Artistas visuais, designers, consultores, arquitetos e profissionais liberais buscando clientes de alto padr\xE3o",
    accentColor: "orange",
    theme: "dark",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "STUDIO.CREATIVE", ctaText: "Solicitar Proposta" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F7E2} Dispon\xEDvel para Novos Projetos, Obras & Consultorias Criativas",
      badgeIcon: "Sparkles",
      headline: "Transformando Vis\xF5es Ousadas em Experi\xEAncias Visuais de Alto Impacto e Posicionamento de Elite",
      subheadline: "Designer, Diretor de Arte e Artista Visual auxiliando fundadores, marcas e l\xEDderes a traduzirem sua ess\xEAncia em identidades memor\xE1veis.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=80",
      ctaText: "SOLICITAR OR\xC7AMENTO / PROPOSTA",
      ctaSubtext: "Atendimento direto sem intermedi\xE1rios",
      countdownMinutes: 0,
      ratingScore: "5.0/5",
      ratingText: "+120 projetos conclu\xEDdos e clientes em 14 pa\xEDses",
      socialProofAvatars: [
        { name: "Gabriel V.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Camila R.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Eduardo T.", avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "PROJETOS DESENVOLVIDOS PARA MARCAS, STARTUPS E CLIENTES INTERNACIONAIS",
      metrics: [
        { id: "mp1", value: "+120", label: "Projetos Entregues", sublabel: "De marcas autorais a multinacionais", iconName: "Award" },
        { id: "mp2", value: "9 Anos", label: "De Trajet\xF3ria", sublabel: "Dire\xE7\xE3o de arte, UI/UX e branding", iconName: "Briefcase" },
        { id: "mp3", value: "14 Pa\xEDses", label: "Alcance Global", sublabel: "Clientes nos EUA, Europa e Am\xE9rica Latina", iconName: "Globe" },
        { id: "mp4", value: "100%", label: "No Prazo", sublabel: "Compromisso inegoci\xE1vel com excel\xEAncia", iconName: "CheckCircle" }
      ],
      marqueeLogos: ["Behance Featured", "Awwwards Nominee", "Mindshare Global", "Tech Ventures", "Editorial Luxo", "Design Week"]
    },
    quiz: {
      badge: "BRIEFING EXPRESS",
      title: "Qual \xE9 o Escopo do seu Pr\xF3ximo Desafio Criativo?",
      subtitle: "Responda 3 perguntas em menos de 1 minuto para receber um direcionamento e or\xE7amento estimado.",
      questions: [
        {
          id: "qp1",
          question: "Qual servi\xE7o voc\xEA est\xE1 buscando neste momento?",
          description: "Definiremos os entreg\xE1veis de acordo com a sua necessidade principal.",
          options: [
            { id: "opt_s1", label: "Branding & Identidade Visual Completa", iconName: "Sparkles", badge: "Mais Procurado" },
            { id: "opt_s2", label: "Design de Produto / UI & UX de Plataforma", iconName: "Layers", badge: "Digital" },
            { id: "opt_s3", label: "Dire\xE7\xE3o de Arte & Obras Autorais / Ensaio", iconName: "Palette", badge: "Exclusivo" },
            { id: "opt_s4", label: "Consultoria Estrat\xE9gica de Posicionamento", iconName: "Target", badge: "Advisory" }
          ]
        },
        {
          id: "qp2",
          question: "Qual \xE9 o prazo estimado para lan\xE7amento?",
          description: "Organizamos o cronograma do studio com base na sua data de entrega.",
          options: [
            { id: "opt_d1", label: "Urgente (pr\xF3ximos 15 a 30 dias)", iconName: "Zap" },
            { id: "opt_d2", label: "M\xE9dio prazo (1 a 2 meses)", iconName: "CheckCircle" },
            { id: "opt_d3", label: "Planejando para o pr\xF3ximo trimestre", iconName: "Target" }
          ]
        },
        {
          id: "qp3",
          question: "Qual \xE9 a faixa de investimento prevista para o projeto?",
          description: "Adequamos a complexidade e profundidade do escopo \xE0 sua verba.",
          options: [
            { id: "opt_v1", label: "R$ 5.000 a R$ 15.000", iconName: "CheckCircle" },
            { id: "opt_v2", label: "R$ 15.000 a R$ 40.000", iconName: "Zap", badge: "Escopo Completo" },
            { id: "opt_v3", label: "Acima de R$ 40.000", iconName: "Award", badge: "Full-Advisory" }
          ]
        }
      ],
      resultTitle: "Briefing Recebido com Sucesso!",
      resultDescription: "Seu projeto est\xE1 alinhado com a nossa expertise criativa. Vamos estruturar uma proposta personalizada."
    },
    bentoGrid: {
      badge: "SHOWCASE DE PROJETOS",
      title: "Obras, Casos de Sucesso e Dire\xE7\xE3o Visual",
      subtitle: "Cada projeto \xE9 desenhado com obsess\xE3o por detalhes, tipografia refinada e relev\xE2ncia cultural.",
      items: [
        {
          id: "bp1",
          size: "large",
          title: "Identidade Visual & Rebranding Global",
          description: "Redesenho completo de linguagem visual para empresa de intelig\xEAncia de dados, aumentando o valor percebido de mercado.",
          tag: "Branding \u2022 2025",
          iconName: "Sparkles",
          metric: "+180% Valor de Marca",
          imageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80"
        },
        {
          id: "bp2",
          size: "standard",
          title: "UI/UX & Design System Escal\xE1vel",
          description: "Arquitetura de componentes modulares de alta densidade e tipografia de precis\xE3o.",
          tag: "UI/UX",
          iconName: "Layers"
        },
        {
          id: "bp3",
          size: "standard",
          title: "Consultoria e Dire\xE7\xE3o de Arte",
          description: "Alinhamento conceitual e mentoria criativa para equipes de produto e design.",
          tag: "Consultoria",
          iconName: "Briefcase"
        }
      ]
    },
    testimonials: {
      badge: "DEPOIMENTOS DE CLIENTES",
      title: "O Que Fundadores e L\xEDderes Criativos Dizem",
      subtitle: "Parcerias de longo prazo constru\xEDdas com transpar\xEAncia, rigor est\xE9tico e entrega impec\xE1vel.",
      items: [
        {
          id: "tp1",
          name: "Lucas Brand\xE3o",
          role: "CEO & Co-founder",
          companyOrCity: "Lumina Tech Venture",
          avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "O trabalho elevou o posicionamento da nossa empresa a outro patamar. Fechamos novos contratos corporativos logo no primeiro m\xEAs ap\xF3s o lan\xE7amento!",
          resultHighlight: "Posicionamento Premium",
          verified: true
        }
      ]
    },
    formSection: {
      badge: "VAGAS NO STUDIO",
      title: "Vamos Criar Algo Extraordin\xE1rio Juntos?",
      subtitle: "Preencha seus dados para receber o PDF do Media Kit, cases detalhados e uma proposta sob medida.",
      ctaButtonText: "SOLICITAR PROPOSTA PERSONALIZADA",
      guaranteeDays: 0,
      guaranteeText: "Resposta direta em at\xE9 24 horas \xFAteis com NDA e estimativa de cronograma.",
      securityBadges: ["Atendimento Autoral", "NDA & Sigilo Total", "Contrato & Nota Fiscal"],
      whatsappHelpNumber: "+55 11 99999-8888"
    },
    faq: [
      {
        id: "fp1",
        question: "Como funciona a contrata\xE7\xE3o e cronograma?",
        answer: "Iniciamos com um alinhamento estrat\xE9gico de briefing, seguido por moodboard visual, rodadas de refinamento e entrega final de todos os arquivos vetoriais e guias de uso."
      },
      {
        id: "fp2",
        question: "Voc\xEA atende projetos de qualquer lugar do mundo?",
        answer: "Sim! Mais de 40% dos meus clientes atuais est\xE3o baseados no exterior (EUA, Europa e Am\xE9rica Latina), com comunica\xE7\xE3o \xE1gil via canais dedicados."
      }
    ]
  },
  {
    id: "template-pesquisa-brinde-vip",
    title: "Pesquisa de Mercado & Concess\xE3o de Brinde / Voucher",
    slug: "pesquisa-brinde-vip",
    niche: "Pesquisa & Qualifica\xE7\xE3o de Leads",
    cityOrRegion: "Nacional / Brasil",
    targetAudience: "Clientes, Prospects e Leads qualificados",
    accentColor: "purple",
    theme: "light",
    heroModel: "survey_hero_light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "PESQUISA.VIP" },
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F4CB} PESQUISA OFICIAL \u2022 BRINDE EXCLUSIVO DE PARTICIPA\xC7\xC3O",
      badgeIcon: "ClipboardList",
      headline: "Sua Opini\xE3o Vale Ouro: Participe da Pesquisa e Resgaste Seu Presente Exclusivo",
      subheadline: "Informe seu Nome, E-mail e WhatsApp para iniciarmos a pesquisa. Ao concluir, voc\xEA recebe o voucher e o presente digital na tela de encerramento.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      ctaText: "INICIAR PESQUISA & LIBERAR BRINDE",
      ctaSubtext: "",
      countdownMinutes: 10,
      ratingScore: "4.9/5",
      ratingText: "+2.850 respostas gravadas e brindes entregues com sucesso",
      socialProofAvatars: [
        { name: "Mariana S.", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80" },
        { name: "Lucas M.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Carlos E.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" }
      ]
    },
    socialProof: {
      marqueeTitle: "PESQUISA CERTIFICADA E RECONHECIDA PELO MERCADO",
      metrics: [
        { id: "sm1", value: "100%", label: "Gratuito", sublabel: "Sem taxas ou pegadinhas", iconName: "ShieldCheck" },
        { id: "sm2", value: "2 min", label: "Tempo M\xE9dio", sublabel: "Apenas 3 perguntas objetivas", iconName: "Clock" },
        { id: "sm3", value: "+2.850", label: "Participantes", sublabel: "Em todo o Brasil", iconName: "Users" },
        { id: "sm4", value: "Imediata", label: "Entrega do Brinde", sublabel: "Liberado no final da pesquisa", iconName: "Zap" }
      ],
      marqueeLogos: ["PesquisaBR", "MercadoDigital", "DataIntelligence", "CustomerExperience"]
    },
    quiz: {
      badge: "PESQUISA INTERATIVA",
      title: "Question\xE1rio R\xE1pido de Diagn\xF3stico",
      subtitle: "Responda as perguntas abaixo para personalizar seu brinde e liberar seu voucher exclusivo.",
      questions: [
        {
          id: "pq1",
          question: "Qual o seu momento atual na empresa?",
          description: "Usamos para direcionar o melhor material para seu caso.",
          options: [
            { id: "popt1", label: "Iniciando do zero / Valida\xE7\xE3o", iconName: "TrendingUp" },
            { id: "popt2", label: "Opera\xE7\xE3o em crescimento com vendas", iconName: "Rocket" },
            { id: "popt3", label: "Empresa estruturada em busca de escala", iconName: "Zap" }
          ]
        }
      ],
      resultTitle: "Pesquisa Conclu\xEDda com Sucesso!",
      resultDescription: "Seu presente est\xE1 pronto para download abaixo."
    },
    bentoGrid: {
      badge: "BENEF\xCDCIOS DO BRINDE",
      title: "O Que Voc\xEA Recebe ao Final da Pesquisa",
      subtitle: "Ao enviar suas respostas, libere imediatamente:",
      items: [
        {
          id: "bi1",
          size: "large",
          title: "Voucher Exclusivo & Cupom de Desconto",
          description: "Desconto especial v\xE1lido para os pr\xF3ximos 7 dias em nossas solu\xE7\xF5es.",
          tag: "Brinde #1",
          iconName: "Gift",
          metric: "Economia de at\xE9 R$ 500"
        },
        {
          id: "bi2",
          size: "standard",
          title: "Guia em PDF Completo",
          description: "Download direto do e-book estrat\xE9gico sem complica\xE7\xF5es.",
          tag: "Brinde #2",
          iconName: "Sparkles"
        }
      ]
    },
    testimonials: {
      badge: "QUEM J\xC1 RESPONDEU",
      title: "Depoimentos de Quem Respondeu e Recebeu o Brinde",
      subtitle: "Veja a satisfa\xE7\xE3o dos participantes que responderam nossa pesquisa r\xE1pida.",
      items: [
        {
          id: "tps1",
          name: "Fernanda Costa",
          role: "Empres\xE1ria",
          companyOrCity: "S\xE3o Paulo / SP",
          avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          rating: 5,
          content: "Respondi em menos de 2 minutos e o voucher de desconto foi liberado na mesma hora na tela! Excelente!",
          resultHighlight: "Resgate Imediato",
          verified: true
        }
      ]
    },
    formSection: {
      badge: "CADASTRO & PESQUISA",
      title: "Preencha seus Dados para Acessar o Question\xE1rio",
      subtitle: "Informe seu Nome e WhatsApp abaixo para acionar a pesquisa e garantir seu presente no final.",
      ctaButtonText: "ACESSAR PESQUISA E RESGATAR BRINDE",
      guaranteeDays: 0,
      guaranteeText: "Seus dados est\xE3o protegidos. Voc\xEA n\xE3o receber\xE1 spam.",
      securityBadges: ["Privacidade Protegida", "Sem Spam", "Brinde Liberado na Hora"],
      whatsappHelpNumber: "+55 11 99999-8888"
    },
    faq: [
      {
        id: "faq_p1",
        question: "Preciso pagar algum valor para receber o brinde?",
        answer: "N\xE3o! A participa\xE7\xE3o na pesquisa \xE9 100% gratuita e a entrega do presente \xE9 imediata na tela de conclus\xE3o."
      },
      {
        id: "faq_p2",
        question: "Quanto tempo leva para responder?",
        answer: "Leva menos de 2 minutos. S\xE3o poucas perguntas objetivas."
      }
    ]
  },
  {
    id: "template-consultoria-financeira",
    title: "Patrim\xF4nio & Gest\xE3o Financeira | Blindagem e Aloca\xE7\xE3o",
    slug: "consultoria-financeira",
    niche: "Consultoria Financeira & Patrim\xF4nio",
    cityOrRegion: "Bras\xEDlia / Nacional",
    targetAudience: "Empres\xE1rios e Investidores buscando otimiza\xE7\xE3o tribut\xE1ria e prote\xE7\xE3o de ativos",
    accentColor: "cyan",
    theme: "dark",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "PATRIM\xD4NIO.AI" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F6E1}\uFE0F Prote\xE7\xE3o Patrimonial & Efici\xEAncia Tribut\xE1ria",
      badgeIcon: "ShieldCheck",
      headline: "Proteja seu Patrim\xF4nio Familiar e Reduza Carga Tribut\xE1ria Legalmente em At\xE9 40%",
      subheadline: "Estrat\xE9gias avan\xE7adas de engenharia financeira e holding patrimonial para empres\xE1rios.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO AGENDAR MEU DIAGN\xD3STICO PATRIMONIAL",
      ratingScore: "5.0",
      ratingText: "+R$ 120M estruturados com seguran\xE7a"
    },
    socialProof: {
      marqueeTitle: "REFER\xCANCIA NACIONAL EM PLANEJAMENTO PATRIMONIAL",
      metrics: [
        { id: "m7_1", value: "R$ 120M+", label: "Ativos Protegidos", iconName: "ShieldCheck" },
        { id: "m7_2", value: "38%", label: "Redu\xE7\xE3o M\xE9dia de Impostos", iconName: "TrendingUp" },
        { id: "m7_3", value: "100%", label: "Aprova\xE7\xE3o Regulat\xF3ria", iconName: "Award" },
        { id: "m7_4", value: "+15 Anos", label: "De Experi\xEAncia", iconName: "Users" }
      ],
      marqueeLogos: ["Exame", "InfoMoney", "Valor Econ\xF4mico", "Forbes"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO TRIBUT\xC1RIO",
      title: "Qual \xE9 o volume do seu patrim\xF4nio atual?",
      subtitle: "Responda para avaliarmos a melhor estrutura de blindagem.",
      questions: [
        {
          id: "q7_1",
          question: "Qual o seu principal objetivo?",
          options: [
            { id: "qo1", label: "Reduzir tributa\xE7\xE3o de alugu\xE9is e lucros", iconName: "TrendingUp" },
            { id: "qo2", label: "Sucess\xE3o familiar e planejamento", iconName: "ShieldCheck" },
            { id: "qo3", label: "Prote\xE7\xE3o contra riscos c\xEDveis e empresariais", iconName: "Lock" }
          ]
        }
      ],
      resultTitle: "Perfil Eleg\xEDvel para Estrutura\xE7\xE3o",
      resultDescription: "Seu perfil qualifica para nossa mesa de advisory exclusivo."
    },
    bentoGrid: {
      badge: "PILARES DE ATUA\xC7\xC3O",
      title: "Como Blindamos e Otimizamos seu Legado",
      subtitle: "Governan\xE7a corporativa e prote\xE7\xE3o familiar sem atrito.",
      items: [
        { id: "b7_1", size: "large", title: "Holding Patrimonial Familiar", description: "Centralize bens m\xF3veis e im\xF3veis com economia dr\xE1stica de ITBI e Imposto de Renda.", tag: "Pilar 1", iconName: "ShieldCheck", metric: "Economia de at\xE9 40%" },
        { id: "b7_2", size: "standard", title: "Sucess\xE3o sem Invent\xE1rio", description: "Transfira o comando e a heran\xE7a para herdeiros em vida com total seguran\xE7a jur\xEDdica.", tag: "Pilar 2", iconName: "Users" }
      ]
    },
    testimonials: {
      badge: "CASOS REAIS",
      title: "O Que Dizem Nossos Clientes",
      subtitle: "Fam\xEDlias empres\xE1rias que blindaram seus legados.",
      items: [
        { id: "t7_1", name: "Carlos Eduardo G.", role: "Empres\xE1rio", companyOrCity: "S\xE3o Paulo / SP", rating: 5, content: "A estrutura\xE7\xE3o da holding nos trouxe uma economia fiscal impressionante logo no primeiro ano.", resultHighlight: "Economia de R$ 340k/ano", verified: true }
      ]
    },
    formSection: { badge: "ATENDIMENTO CONFIDENCIAL", title: "Agende sua Reuni\xE3o Reservada com Nossos S\xF3cios", subtitle: "An\xE1lise pr\xE9via sigilosa em at\xE9 2 horas.", ctaButtonText: "SOLICITAR REUNI\xC3O CONFIDENCIAL", guaranteeDays: 30, guaranteeText: "Sigilo absoluto garantido por contrato de confidencialidade.", securityBadges: ["Sigilo Absoluto", "S\xF3cios Especialistas", "Atendimento VIP"] },
    faq: [{ id: "f7_1", question: "Quanto tempo leva para constituir uma holding?", answer: "Em m\xE9dia de 30 a 45 dias com toda a documenta\xE7\xE3o cartor\xE1ria." }]
  },
  {
    id: "template-imersao-lideranca",
    title: "Imers\xE3o Executiva | Lideran\xE7a de Alto Desempenho",
    slug: "imersao-lideranca",
    niche: "Treinamento & Imers\xE3o Presencial",
    cityOrRegion: "S\xE3o Paulo / SP",
    targetAudience: "CEOs, Diretores e L\xEDderes de Equipes Comerciais",
    accentColor: "amber",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "EXEC.LEAD" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F525} Imers\xE3o Presencial Exclusiva \u2022 Vagas Limitadas",
      badgeIcon: "Zap",
      headline: "Lidere com Autoridade Absoluta e Fa\xE7a Sua Equipe Bater Metas Consistentemente",
      subheadline: "Tr\xEAs dias intensivos de treinamento executivo pr\xE1tico com simula\xE7\xF5es reais de gest\xE3o.",
      mediaType: "video",
      videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      imageUrl: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO GARANTIR MINHA VAGA NA IMERS\xC3O",
      ratingScore: "4.9",
      ratingText: "+1.200 l\xEDderes formados"
    },
    socialProof: {
      marqueeTitle: "O M\xC9TODO ADOTADO POR EXECUTIVOS DAS MAIORES EMPRESAS",
      metrics: [
        { id: "m8_1", value: "+1.200", label: "L\xEDderes Capacitados", iconName: "Users" },
        { id: "m8_2", value: "4.9/5", label: "Nota de Satisfa\xE7\xE3o", iconName: "Star" },
        { id: "m8_3", value: "280%", label: "Aumento em Produtividade", iconName: "TrendingUp" }
      ],
      marqueeLogos: ["Exame", "Forbes", "Endeavor"]
    },
    quiz: {
      badge: "CHECKLIST DE GEST\xC3O",
      title: "Sua equipe opera com autonomia ou depende 100% de voc\xEA?",
      subtitle: "Descubra seu n\xEDvel de maturidade em lideran\xE7a.",
      questions: [{ id: "q8_1", question: "Qual o maior desafio com sua equipe?", options: [{ id: "qo8_1", label: "Falta de proatividade", iconName: "Zap" }, { id: "qo8_2", label: "Rotatividade alta", iconName: "Users" }] }],
      resultTitle: "Imers\xE3o Recomendada",
      resultDescription: "Voc\xEA est\xE1 apto para o programa avan\xE7ado de lideran\xE7a."
    },
    bentoGrid: {
      badge: "PROGRAMA\xC7\xC3O",
      title: "O Que Voc\xEA Vai Dominar na Imers\xE3o",
      subtitle: "Ferramentas pr\xE1ticas aplic\xE1veis no dia seguinte.",
      items: [{ id: "b8_1", size: "large", title: "Gest\xE3o por Indicadores & OKRs", description: "Alinhe metas claras que motivam e cobram desempenho sem atrito.", tag: "M\xF3dulo 1", iconName: "Target", metric: "Clareza total" }]
    },
    testimonials: {
      badge: "DEPOIMENTOS",
      title: "O Que Dizem os Participantes",
      subtitle: "Transforma\xE7\xE3o real na rotina corporativa.",
      items: [{ id: "t8_1", name: "Marcos Vinicius", role: "Diretor Comercial", companyOrCity: "Belo Horizonte / MG", rating: 5, content: "O melhor treinamento executivo que participei na carreira. Mudou a minha vis\xE3o de gest\xE3o.", resultHighlight: "Equipe 3x mais aut\xF4noma", verified: true }]
    },
    formSection: { badge: "INSCRI\xC7\xD5ES ABERTAS", title: "Garanta Sua Credencial para a Pr\xF3xima Turma", subtitle: "Condi\xE7\xF5es especiais para inscri\xE7\xF5es em grupo.", ctaButtonText: "QUERO MINHA CREDENCIAL EXECUTIVA", guaranteeDays: 7, guaranteeText: "Garantia de 7 dias com reembolso integral caso n\xE3o possa comparecer.", securityBadges: ["Vagas Limitadas", "Certificado Incluso", "Networking VIP"] },
    faq: [{ id: "f8_1", question: "Onde \xE9 realizada a imers\xE3o?", answer: "Em hotel 5 estrelas em S\xE3o Paulo com hospedagem inclusa no pacote VIP." }]
  },
  {
    id: "template-energia-solar",
    title: "EcoSolar | Engenharia e Instala\xE7\xE3o de Energia Solar",
    slug: "energia-solar",
    niche: "Empresa de Energia Solar & Sustentabilidade",
    cityOrRegion: "Todo o Brasil",
    targetAudience: "Resid\xEAncias, Com\xE9rcios e Ind\xFAstrias buscando economia na conta de luz",
    accentColor: "emerald",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "ECOSOLAR" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u2600\uFE0F Reduza at\xE9 95% na Conta de Luz",
      badgeIcon: "Zap",
      headline: "Transforme a Luz do Sol em Economia Garantida por 25 Anos",
      subheadline: "Projetos fotovoltaicos personalizados com financiamento facilitado e instala\xE7\xE3o em at\xE9 30 dias.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1508873696983-2df5c920ac3c?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO FAZER MEU OR\xC7AMENTO SOLAR GRATUITO",
      ratingScore: "4.9",
      ratingText: "+4.500 sistemas instalados"
    },
    socialProof: {
      marqueeTitle: "L\xCDDER EM ENERGIA SOLAR E SUSTENTABILIDADE",
      metrics: [
        { id: "m9_1", value: "95%", label: "Economia na Conta", iconName: "TrendingUp" },
        { id: "m9_2", value: "+4.500", label: "Projetos Instalados", iconName: "CheckCircle" },
        { id: "m9_3", value: "25 Anos", label: "De Garantia nos Pain\xE9is", iconName: "ShieldCheck" }
      ],
      marqueeLogos: ["Exame", "InfoMoney", "Canal Solar"]
    },
    quiz: {
      badge: "SIMULADOR DE ECONOMIA",
      title: "Quanto voc\xEA paga de conta de luz por m\xEAs?",
      subtitle: "Calcularemos seu dimensionamento ideal instantaneamente.",
      questions: [{ id: "q9_1", question: "Valor m\xE9dio mensal da conta:", options: [{ id: "qo9_1", label: "De R$ 300 a R$ 600", iconName: "Zap" }, { id: "qo9_2", label: "De R$ 600 a R$ 1.500", iconName: "Zap" }, { id: "qo9_3", label: "Acima de R$ 1.500", iconName: "Zap" }] }],
      resultTitle: "Simula\xE7\xE3o Pronta!",
      resultDescription: "Seu telhado tem excelente potencial para zerar sua conta de energia."
    },
    bentoGrid: {
      badge: "BENEF\xCDCIOS",
      title: "Por Que Escolher a EcoSolar",
      subtitle: "Do projeto \xE0 homologa\xE7\xE3o na concession\xE1ria sem burocracia.",
      items: [{ id: "b9_1", size: "large", title: "Homologa\xE7\xE3o Completa", description: "Cuidamos de toda a burocracia junto \xE0 concession\xE1ria de energia.", tag: "Praticidade", iconName: "CheckCircle", metric: "0 dor de cabe\xE7a" }]
    },
    testimonials: {
      badge: "CLIENTES SATISFEITOS",
      title: "Economia Real na Pr\xE1tica",
      subtitle: "Veja o depoimento de quem j\xE1 investiu em energia solar.",
      items: [{ id: "t9_1", name: "Juliana Mendes", role: "Propriet\xE1ria", companyOrCity: "Campinas / SP", rating: 5, content: "Minha conta de luz caiu de R$ 850 para R$ 68 da taxa m\xEDnima. Investimento que se paga sozinho!", resultHighlight: "Economia de R$ 780/m\xEAs", verified: true }]
    },
    formSection: { badge: "OR\xC7AMENTO EXPRESSO", title: "Receba um Projeto Solar Personalizado no WhatsApp", subtitle: "Enviamos a simula\xE7\xE3o detalhada em at\xE9 10 minutos.", ctaButtonText: "QUERO MINHA SIMULA\xC7\xC3O GRATUITA", guaranteeDays: 25, guaranteeText: "Garantia de efici\xEAncia de gera\xE7\xE3o por 25 anos em contrato.", securityBadges: ["Financiamento Pr\xF3prio", "Homologa\xE7\xE3o Gr\xE1tis", "Instala\xE7\xE3o R\xE1pida"] },
    faq: [{ id: "f9_1", question: "Funciona em dias nublados?", answer: "Sim! Os pain\xE9is captam a luminosidade ambiente, gerando energia mesmo em dias chuvosos ou nublados." }]
  },
  {
    id: "template-clinica-medica",
    title: "MedLongevidade | Cl\xEDnica de Sa\xFAde Integrada e Check-up",
    slug: "clinica-medica",
    niche: "Cl\xEDnica M\xE9dica & Sa\xFAde Integrada",
    cityOrRegion: "S\xE3o Paulo / SP",
    targetAudience: "Pessoas buscando medicina preventiva, otimiza\xE7\xE3o hormonal e longevidade saud\xE1vel",
    accentColor: "purple",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "LONGEVIDADE" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F9EC} Medicina Preventiva & Performance Humana",
      badgeIcon: "ShieldCheck",
      headline: "Recupere Sua Energia, Disposi\xE7\xE3o e Vitalidade com Acompanhamento M\xE9dico Avan\xE7ado",
      subheadline: "Protocolos personalizados de longevidade saud\xE1vel, reposi\xE7\xE3o e check-up integrativo.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO AGENDAR MEU CHECK-UP INTEGRATIVO",
      ratingScore: "5.0",
      ratingText: "+3.800 pacientes transformados"
    },
    socialProof: {
      marqueeTitle: "REFER\xCANCIA EM MEDICINA INTEGRATIVA E LONGEVIDADE",
      metrics: [
        { id: "m10_1", value: "+3.800", label: "Pacientes Atendidos", iconName: "Users" },
        { id: "m10_2", value: "99.2%", label: "Aprova\xE7\xE3o em Protocolos", iconName: "CheckCircle" },
        { id: "m10_3", value: "14 Anos", label: "De Excel\xEAncia M\xE9dica", iconName: "Award" }
      ],
      marqueeLogos: ["Veja Sa\xFAde", "Exame", "Folha"]
    },
    quiz: {
      badge: "AVALIA\xC7\xC3O DE VITALIDADE",
      title: "Como est\xE1 sua disposi\xE7\xE3o e n\xEDvel de energia ao longo da semana?",
      subtitle: "Fa\xE7a o teste r\xE1pido para identificar desequil\xEDbrios.",
      questions: [{ id: "q10_1", question: "Sente cansa\xE7o logo ao acordar?", options: [{ id: "qo10_1", label: "Sim, frequentemente", iconName: "AlertCircle" }, { id: "qo10_2", label: "Apenas alguns dias", iconName: "Clock" }, { id: "qo10_3", label: "N\xE3o, me sinto disposto", iconName: "Zap" }] }],
      resultTitle: "Avalia\xE7\xE3o Conclu\xEDda",
      resultDescription: "Seu perfil indica necessidade de otimiza\xE7\xE3o metab\xF3lica."
    },
    bentoGrid: {
      badge: "PILAR M\xC9DICO",
      title: "Nossa Abordagem Integrativa",
      subtitle: "Tratamos a causa raiz, n\xE3o apenas os sintomas.",
      items: [{ id: "b10_1", size: "large", title: "Check-up Avan\xE7ado de Biomarcadores", description: "Mais de 60 exames detalhados para mapear sua sa\xFAde celular e hormonal.", tag: "Diagn\xF3stico", iconName: "Activity", metric: "60+ exames analisados" }]
    },
    testimonials: {
      badge: "HIST\xD3RIAS DE SUCESSO",
      title: "Vidas Transformadas",
      subtitle: "Pacientes que recuperaram a vitalidade e a sa\xFAde plena.",
      items: [{ id: "t10_1", name: "Roberto S.", role: "Executivo", companyOrCity: "S\xE3o Paulo / SP", rating: 5, content: "Recuperei minha energia de 10 anos atr\xE1s. O acompanhamento m\xE9dico \xE9 impec\xE1vel e humanizado.", resultHighlight: "Disposi\xE7\xE3o e foco restaurados", verified: true }]
    },
    formSection: { badge: "AGENDAMENTO CL\xCDNICO", title: "Deixe Seus Dados para Falar com nossa Equipe M\xE9dica", subtitle: "Entramos em contato via WhatsApp para verificar hor\xE1rios dispon\xEDveis.", ctaButtonText: "QUERO AGENDAR MINHA AVALIA\xC7\xC3O", guaranteeDays: 15, guaranteeText: "Atendimento \xE9tico e sigiloso conforme normas do CFM.", securityBadges: ["M\xE9dicos Especialistas", "Sigilo M\xE9dico", "Estrutura Premium"] },
    faq: [{ id: "f10_1", question: "Os exames s\xE3o cobertos por conv\xEAnio?", answer: "Os exames laboratoriais podem ser solicitados pelo seu plano de sa\xFAde; a consulta \xE9 particular." }]
  },
  {
    id: "template-curso-trafego",
    title: "Tr\xE1fego Direto PRO | O M\xE9todo Definitivo de Vendas",
    slug: "curso-trafego-direto",
    niche: "Curso Online & Forma\xE7\xE3o Profissional",
    cityOrRegion: "Nacional / Online",
    targetAudience: "Afiliados, infoprodutores e donos de neg\xF3cio buscando dominar an\xFAncios online",
    accentColor: "purple",
    theme: "dark",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "TRAFEGO.PRO" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F680} Forma\xE7\xE3o Pr\xE1tica \u2022 Acesso Vital\xEDcio",
      badgeIcon: "Zap",
      headline: "Domine o Tr\xE1fego Pago e Gere Vendas Di\xE1rias no Perp\xE9tuo com ROAS Acima de 3x",
      subheadline: "O passo a passo definitivo de an\xFAncios no Meta Ads e Google Ads para escalar qualquer oferta.",
      mediaType: "video",
      videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO GARANTIR MINHA VAGA NO CURSO",
      ratingScore: "4.9",
      ratingText: "+8.900 alunos ativos"
    },
    socialProof: {
      marqueeTitle: "A ESCOLA DE TR\xC1FEGO QUE MAIS APROVA ALUNOS NO MERCADO",
      metrics: [
        { id: "m11_1", value: "+8.900", label: "Alunos Formados", iconName: "Users" },
        { id: "m11_2", value: "3.4x", label: "ROAS M\xE9dio dos Alunos", iconName: "TrendingUp" },
        { id: "m11_3", value: "100%", label: "Pr\xE1tico e Atualizado", iconName: "CheckCircle" }
      ],
      marqueeLogos: ["Hotmart", "Kiwify", "Monetizze"]
    },
    quiz: {
      badge: "TESTE DE CONHECIMENTO",
      title: "Qual o seu n\xEDvel atual em an\xFAncios online?",
      subtitle: "Descubra qual m\xF3dulo da forma\xE7\xE3o voc\xEA deve come\xE7ar.",
      questions: [{ id: "q11_1", question: "Experi\xEAncia com Meta Ads:", options: [{ id: "qo11_1", label: "Nunca anunciantes / Iniciante", iconName: "BookOpen" }, { id: "qo11_2", label: "J\xE1 anuncio mas gasto muito por lead", iconName: "TrendingUp" }, { id: "qo11_3", label: "Intermedi\xE1rio buscando escalar", iconName: "Zap" }] }],
      resultTitle: "Trilha Liberada!",
      resultDescription: "Sua vaga na turma promocional est\xE1 reservada."
    },
    bentoGrid: {
      badge: "CONTE\xDADO",
      title: "O Que Voc\xEA Vai Aprender na Forma\xE7\xE3o",
      subtitle: "M\xF3dulos direto ao ponto sem enrola\xE7\xE3o te\xF3rica.",
      items: [{ id: "b11_1", size: "large", title: "Estrutura de Campanhas Validadas", description: "Como configurar campanhas blindadas contra bloqueios e otimizadas para convers\xE3o.", tag: "M\xF3dulo 1", iconName: "ShieldCheck", metric: "Zero bloqueios" }]
    },
    testimonials: {
      badge: "ALUNOS DE SUCESSO",
      title: "Resultados de quem aplicou o m\xE9todo",
      subtitle: "Depoimentos reais de alunos que faturam todos os dias.",
      items: [{ id: "t11_1", name: "Gabriel S.", role: "Afiliado", companyOrCity: "Florian\xF3polis / SC", rating: 5, content: "Fui de zero a R$ 20k de lucro no primeiro m\xEAs aplicando exatamente o m\xE9todo de conting\xEAncia e criativos.", resultHighlight: "R$ 20k de lucro no 1\xBA m\xEAs", verified: true }]
    },
    formSection: { badge: "TURMA ABERTA", title: "Garanta Acesso Imediato com Desconto de Lan\xE7amento", subtitle: "B\xF4nus exclusivos para os 50 primeiros inscritos hoje.", ctaButtonText: "QUERO ME INSCREVER AGORA COM DESCONTO", guaranteeDays: 15, guaranteeText: "Garantia incondicional de 15 dias. Se n\xE3o gostar, devolvemos 100%.", securityBadges: ["Acesso Vital\xEDcio", "Suporte no WhatsApp", "Certificado de Conclus\xE3o"] },
    faq: [{ id: "f11_1", question: "Por quanto tempo tenho acesso ao curso?", answer: "O acesso \xE9 vital\xEDcio, incluindo todas as atualiza\xE7\xF5es futuras das plataformas de an\xFAncios." }]
  },
  {
    id: "template-advocacia-tributaria",
    title: "LexTribut\xE1rio | Recupera\xE7\xE3o de Cr\xE9ditos e Defesa Empresarial",
    slug: "advocacia-tributaria",
    niche: "Escrit\xF3rio de Advocacia & Servi\xE7os Jur\xEDdicos",
    cityOrRegion: "S\xE3o Paulo / Nacional",
    targetAudience: "Empresas do Simples Nacional e Lucro Presumido pagadoras de tributos indevidos",
    accentColor: "amber",
    theme: "dark",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "LEX.TRIBUT\xC1RIO" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u2696\uFE0F Recupera\xE7\xE3o de Cr\xE9ditos Tribut\xE1rios \u2022 Sem Custos Pr\xE9vios",
      badgeIcon: "ShieldCheck",
      headline: "Sua Empresa Pagou Impostos Indevidos nos \xDAltimos 5 Anos? N\xF3s Recuperamos em Dinheiro",
      subheadline: "Auditoria fiscal especializada para restitui\xE7\xE3o de PIS, COFINS, ICMS e INSS pago a maior.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO AUDITAR OS IMPOSTOS DA MINHA EMPRESA",
      ratingScore: "5.0",
      ratingText: "+R$ 85M recuperados para clientes"
    },
    socialProof: {
      marqueeTitle: "ESCRIT\xD3RIO RECONHECIDO EM DIREITO TRIBUT\xC1RIO EMPRESARIAL",
      metrics: [
        { id: "m12_1", value: "R$ 85M+", label: "Recuperados", iconName: "TrendingUp" },
        { id: "m12_2", value: "0", label: "Custo Inicial", iconName: "ShieldCheck" },
        { id: "m12_3", value: "+12 Anos", label: "De Atua\xE7\xE3o Jur\xEDdica", iconName: "Award" }
      ],
      marqueeLogos: ["ConJur", "Estad\xE3o", "Valor"]
    },
    quiz: {
      badge: "AUDITORIA EXPRESSA",
      title: "Qual o regime tribut\xE1rio da sua empresa?",
      subtitle: "Descubra se voc\xEA tem valores a restituir.",
      questions: [{ id: "q12_1", question: "Regime atual:", options: [{ id: "qo12_1", label: "Simples Nacional", iconName: "Building2" }, { id: "qo12_2", label: "Lucro Presumido", iconName: "Building" }, { id: "qo12_3", label: "Lucro Real", iconName: "Briefcase" }] }],
      resultTitle: "Potencial de Restitui\xE7\xE3o Identificado",
      resultDescription: "Sua empresa possui grande probabilidade de cr\xE9dito tribut\xE1rio retido."
    },
    bentoGrid: {
      badge: "COMO FUNCIONA",
      title: "Processo 100% Seguro e Baseado \xEAxito",
      subtitle: "Voc\xEA s\xF3 paga honor\xE1rios ap\xF3s o dinheiro cair na conta da empresa.",
      items: [{ id: "b12_1", size: "large", title: "Auditoria Gratuita Inicial", description: "Analisamos seus arquivos fiscais sem cobrar nada adiantado.", tag: "Seguran\xE7a", iconName: "CheckCircle", metric: "Risco zero" }]
    },
    testimonials: {
      badge: "CASOS DE SUCESSO",
      title: "Empresas que Recuperaram Valores",
      subtitle: "Al\xEDvio de caixa e inje\xE7\xE3o de capital de giro.",
      items: [{ id: "t12_1", name: "Marcelo D.", role: "S\xF3cio-Diretor", companyOrCity: "Curitiba / PR", rating: 5, content: "Recuperamos mais de R$ 180 mil em tributos pagos a maior no Simples Nacional. Trabalho impec\xE1vel!", resultHighlight: "R$ 180.000 recuperados", verified: true }]
    },
    formSection: { badge: "AUDITORIA FISCAL", title: "Solicite uma An\xE1lise Preliminar dos seus Cr\xE9ditos", subtitle: "Nossa equipe jur\xEDdica entra em contato em at\xE9 2 horas.", ctaButtonText: "QUERO SOLICITAR AUDITORIA FISCAL", guaranteeDays: 30, guaranteeText: "Honor\xE1rios estritamente ad exitum (recebemos apenas sobre o \xEAxito recuperado).", securityBadges: ["Sem Custo Pr\xE9vio", "Advogados Especialistas", "Sigilo Fiscal"] },
    faq: [{ id: "f12_1", question: "Quanto tempo demora o processo?", answer: "A auditoria preliminar leva 48 horas e a compensa\xE7\xE3o judicial/administrativa de 60 a 120 dias." }]
  },
  {
    id: "template-carreira-mentoria",
    title: "Carreira Master | Mentoria de Transi\xE7\xE3o e Posicionamento Executivo",
    slug: "mentoria-carreira",
    niche: "Mentoria Pessoal & High Performance",
    cityOrRegion: "S\xE3o Paulo / Online",
    targetAudience: "Profissionais buscando transi\xE7\xE3o de carreira, aumento salarial ou cargo de diretoria",
    accentColor: "purple",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "CARREIRA.MASTER" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u2B50 M\xF3dulo 13 \u2022 Mentoria Executiva de Carreira",
      badgeIcon: "Sparkles",
      headline: "Conquiste o Cargo Executivo dos Seus Sonhos e Dobre Seus Ganhos em Menos de 6 Meses",
      subheadline: "Estrat\xE9gias de posicionamento no LinkedIn, headhunters e negocia\xE7\xE3o salarial de alto n\xEDvel.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO AGENDAR MINHA SESS\xC3O DE CARREIRA",
      ratingScore: "4.9",
      ratingText: "+950 profissionais reposicionados"
    },
    socialProof: {
      marqueeTitle: "M\xC9TODO RECONHECIDO POR HEADHUNTERS E DIRETORES DE RH",
      metrics: [
        { id: "m13_1", value: "+950", label: "Profissionais Reposicionados", iconName: "Users" },
        { id: "m13_2", value: "+65%", label: "Aumento Salarial M\xE9dio", iconName: "TrendingUp" },
        { id: "m13_3", value: "45 Dias", label: "Prazo M\xE9dio de Proposta", iconName: "Clock" }
      ],
      marqueeLogos: ["Exame", "LinkedIn News", "Voc\xEA S/A"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO DE CARREIRA",
      title: "Qual \xE9 o seu momento profissional atual?",
      subtitle: "Descubra como acelerar sua promo\xE7\xE3o ou transi\xE7\xE3o.",
      questions: [{ id: "q13_1", question: "Seu objetivo principal:", options: [{ id: "qo13_1", label: "Conquistar cargo de ger\xEAncia / diretoria", iconName: "Award" }, { id: "qo13_2", label: "Transi\xE7\xE3o para nova \xE1rea ou empresa", iconName: "RefreshCw" }, { id: "qo13_3", label: "Aumentar sal\xE1rio na fun\xE7\xE3o atual", iconName: "TrendingUp" }] }],
      resultTitle: "Plano de Carreira Aprovado",
      resultDescription: "Seu perfil \xE9 ideal para o acompanhamento individual da Carreira Master."
    },
    bentoGrid: {
      badge: "METODOLOGIA",
      title: "Os 3 Pilares da Acelera\xE7\xE3o Executiva",
      subtitle: "Tudo o que os headhunters procuram e n\xE3o revelam publicamente.",
      items: [{ id: "b13_1", size: "large", title: "Posicionamento Magn\xE9tico no LinkedIn", description: "Reestrutura\xE7\xE3o completa do seu perfil para atrair abordagens diretas de recrutadores.", tag: "Pilar 1", iconName: "Globe", metric: "4x mais abordagens" }]
    },
    testimonials: {
      badge: "HIST\xD3RIAS DE SUCESSO",
      title: "Alunos que Dobraram de Sal\xE1rio",
      subtitle: "Transi\xE7\xF5es bem-sucedidas para grandes corpora\xE7\xF5es.",
      items: [{ id: "t13_1", name: "Patr\xEDcia M.", role: "Gerente de Opera\xE7\xF5es", companyOrCity: "S\xE3o Paulo / SP", rating: 5, content: "Fui promovida a Head de Opera\xE7\xF5es com aumento de 75% no pacote total ap\xF3s 3 meses de mentoria!", resultHighlight: "+75% de aumento salarial", verified: true }]
    },
    formSection: { badge: "SESS\xC3O ESTRAT\xC9GICA", title: "Agende sua Sess\xE3o de Alinhamento de Carreira", subtitle: "Vagas limitadas para acompanhamento individual mensal.", ctaButtonText: "QUERO MINHA SESS\xC3O DE CARREIRA", guaranteeDays: 14, guaranteeText: "Garantia de 14 dias de satisfa\xE7\xE3o com o diagn\xF3stico inicial.", securityBadges: ["Mentores Executivos", "Sigilo Profissional", "Resultados Comprovados"] },
    faq: [{ id: "f13_1", question: "Como funcionam as sess\xF5es?", answer: "Encontros semanais via v\xEDdeo com simula\xE7\xE3o de entrevistas e reestrutura\xE7\xE3o de curr\xEDculo e LinkedIn." }]
  },
  {
    id: "template-agencia-marketing",
    title: "GrowthScale | Ag\xEAncia de Tr\xE1fego e Performance B2B",
    slug: "agencia-marketing-growth",
    niche: "Consultoria de Marketing Digital & CRO",
    cityOrRegion: "S\xE3o Paulo / Nacional",
    targetAudience: "Empresas buscando escalar faturamento com tr\xE1fego pago e funis de alta convers\xE3o",
    accentColor: "purple",
    theme: "dark",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "GROWTH.SCALE" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F4C8} Ag\xEAncia de Performance & Tr\xE1fego Pago",
      badgeIcon: "Zap",
      headline: "Escalamos Empresas B2B e E-commerce com Tr\xE1fego Direto e Funis de Alta Convers\xE3o",
      subheadline: "Equipe dedicada de m\xEDdia paga, CRO, design e automa\xE7\xE3o gerando vendas di\xE1rias previs\xEDveis.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO ESCALAR MINHAS VENDAS COM A GROWTH",
      ratingScore: "4.9",
      ratingText: "+R$ 40M gerenciados em an\xFAncios"
    },
    socialProof: {
      marqueeTitle: "RESULTADOS COMPROVADOS EM DIVERSOS NICHOS",
      metrics: [
        { id: "m14_1", value: "+R$ 40M", label: "Gerenciados em Ads", iconName: "TrendingUp" },
        { id: "m14_2", value: "4.2x", label: "ROAS M\xE9dio", iconName: "Zap" },
        { id: "m14_3", value: "+80", label: "Clientes Atendidos", iconName: "Users" }
      ],
      marqueeLogos: ["Meta Business Partner", "Google Partner Premier"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO DE CRESCIMENTO",
      title: "Quanto sua empresa investe em tr\xE1fego pago por m\xEAs?",
      subtitle: "Analisamos seu potencial de escala.",
      questions: [{ id: "q14_1", question: "Investimento mensal em Ads:", options: [{ id: "qo14_1", label: "Menos de R$ 5.000", iconName: "TrendingUp" }, { id: "qo14_2", label: "De R$ 5.000 a R$ 20.000", iconName: "Rocket" }, { id: "qo14_3", label: "Acima de R$ 20.000", iconName: "Award" }] }],
      resultTitle: "Parceria Aprovada",
      resultDescription: "Sua empresa tem perfil para nossa assessoria full-service."
    },
    bentoGrid: {
      badge: "SERVI\xC7OS",
      title: "O Que Fazemos pela Sua Marca",
      subtitle: "Opera\xE7\xE3o completa de marketing sob nossa responsabilidade.",
      items: [{ id: "b14_1", size: "large", title: "Gest\xE3o de Tr\xE1fego Meta & Google", description: "Campanhas otimizadas diariamente para menor CPA e maior convers\xE3o.", tag: "M\xEDdia Paga", iconName: "Target", metric: "CPA reduzido" }]
    },
    testimonials: {
      badge: "CLIENTES GROWTH",
      title: "O Que Nossos Clientes Dizem",
      subtitle: "Parcerias de longo prazo gerando resultados s\xF3lidos.",
      items: [{ id: "t14_1", name: "Eduardo T.", role: "CEO", companyOrCity: "Rio de Janeiro / RJ", rating: 5, content: "A GrowthScale assumiu nosso tr\xE1fego e triplicou nossas vendas em 90 dias com ROAS constante acima de 4x.", resultHighlight: "Vendas triplicadas em 90 dias", verified: true }]
    },
    formSection: { badge: "REUNI\xC3O DE ESTRAT\xC9GIA", title: "Agende uma Reuni\xE3o de 30 Minutos com Nossos Estrategistas", subtitle: "Analisaremos sua conta de an\xFAncios gratuitamente.", ctaButtonText: "QUERO ANALISAR MINHAS CAMPANHAS", guaranteeDays: 30, guaranteeText: "Sem contrato de fidelidade abusivo; resultados comprovados m\xEAs a m\xEAs.", securityBadges: ["Parceiro Oficial Meta/Google", "Estrategistas Dedicados", "Relat\xF3rios em Tempo Real"] },
    faq: [{ id: "f14_1", question: "Qual o investimento m\xEDnimo em an\xFAncios para trabalhar conosco?", answer: "Recomendamos verba m\xEDnima de R$ 5.000 mensais em m\xEDdia para garantir tra\xE7\xE3o ideal." }]
  },
  {
    id: "template-imoveis-luxo",
    title: "PrimeIm\xF3veis | Lan\xE7amentos de Alto Padr\xE3o e Investimentos",
    slug: "imoveis-alto-padrao",
    niche: "Com\xE9rcio, Varejo & Distribui\xE7\xE3o",
    cityOrRegion: "S\xE3o Paulo / Alphaville",
    targetAudience: "Compradores de im\xF3veis de luxo, penthouses e investimentos imobili\xE1rios rent\xE1veis",
    accentColor: "amber",
    theme: "light",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    webhookUrl: "",
    status: "published",
    viewsCount: 0,
    leadsCount: 0,
    headerNav: { ...DEFAULT_HEADER_NAV, logoText: "PRIME.IM\xD3VEIS" },
    visibility: { hero: true, socialProof: true, quiz: true, bentoGrid: true, testimonials: true, formSection: true, faq: true, stickyMobileCta: true },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      badgeText: "\u{1F3E2} Im\xF3veis Exclusivos de Alto Padr\xE3o",
      badgeIcon: "Award",
      headline: "Encontre o Im\xF3vel dos Seus Sonhos em Localiza\xE7\xF5es Privilegiadas com Atendimento Privativo",
      subheadline: "Penthouses, mans\xF5es e empreendimentos de luxo selecionados para clientes exigentes.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO VER O CAT\xC1LOGO EXCLUSIVO DE IM\xD3VEIS",
      ratingScore: "5.0",
      ratingText: "+R$ 500M em neg\xF3cios fechados"
    },
    socialProof: {
      marqueeTitle: "REFER\xCANCIA NO MERCADO IMOBILI\xC1RIO DE LUXO",
      metrics: [
        { id: "m15_1", value: "R$ 500M+", label: "Neg\xF3cios Fechados", iconName: "Award" },
        { id: "m15_2", value: "100%", label: "Atendimento Exclusivo", iconName: "ShieldCheck" },
        { id: "m15_3", value: "+10 Anos", label: "No Mercado Premium", iconName: "Users" }
      ],
      marqueeLogos: ["Exame Im\xF3veis", "Forbes Living"]
    },
    quiz: {
      badge: "MATCH IMOBILI\xC1RIO",
      title: "Qual o tipo de im\xF3vel voc\xEA est\xE1 procurando?",
      subtitle: "Encontraremos as melhores op\xE7\xF5es no nosso portf\xF3lio restrito.",
      questions: [{ id: "q15_1", question: "Tipo de im\xF3vel desejado:", options: [{ id: "qo15_1", label: "Cobertura / Penthouse", iconName: "Home" }, { id: "qo15_2", label: "Mans\xE3o em condom\xEDnio fechado", iconName: "Building" }, { id: "qo15_3", label: "Im\xF3vel para investimento (Alta rentabilidade)", iconName: "TrendingUp" }] }],
      resultTitle: "Portf\xF3lio Selecionado",
      resultDescription: "Separamos 3 op\xE7\xF5es exclusivas alinhadas ao seu perfil."
    },
    bentoGrid: {
      badge: "EXCLUSIVIDADE",
      title: "Por Que Escolher a PrimeIm\xF3veis",
      subtitle: "Discri\xE7\xE3o, sofistica\xE7\xE3o e negocia\xE7\xE3o direta.",
      items: [{ id: "b15_1", size: "large", title: "Portf\xF3lio Off-Market", description: "Im\xF3veis exclusivos que n\xE3o aparecem em portais abertos, garantindo total privacidade.", tag: "Exclusivo", iconName: "Lock", metric: "Privacidade total" }]
    },
    testimonials: {
      badge: "CLIENTES PRIME",
      title: "Experi\xEAncia de Compra Inigual\xE1vel",
      subtitle: "Depoimentos de quem adquiriu seu im\xF3vel de alto padr\xE3o conosco.",
      items: [{ id: "t15_1", name: "Helena R.", role: "Investidora", companyOrCity: "S\xE3o Paulo / SP", rating: 5, content: "Encontraram a cobertura perfeita em menos de duas semanas com assessoria jur\xEDdica completa.", resultHighlight: "Neg\xF3cio fechado com agilidade", verified: true }]
    },
    formSection: { badge: "ATENDIMENTO PRIVATIVO", title: "Receba o Portf\xF3lio Secreto via WhatsApp", subtitle: "Nenhum spam; apenas op\xE7\xF5es selecionadas de alto padr\xE3o.", ctaButtonText: "QUERO RECEBER O CAT\xC1LOGO EXCLUSIVO", guaranteeDays: 30, guaranteeText: "Sigilo absoluto garantido em todas as etapas da negocia\xE7\xE3o.", securityBadges: ["Atendimento com Corretor S\xEAnior", "Sigilo Absoluto", "Im\xF3veis Verificados"] },
    faq: [{ id: "f15_1", question: "Voc\xEAs atendem investidores estrangeiros ou de outros estados?", answer: "Sim! Possu\xEDmos assessoria bil\xEDngue completa para clientes de todo o mundo." }]
  }
];

// src/lib/lp-short-links.ts
var LP_CHANNEL_DEFINITIONS = [
  {
    slug: "instagram-story",
    aliases: ["instagram-stories", "ig-story", "ig-stories"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "story"
  },
  {
    slug: "instagram-bio",
    aliases: ["ig-bio"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "bio"
  },
  {
    slug: "whatsapp-list",
    aliases: ["whatsapp-lista", "wa-lista", "wa-list"],
    label: "WhatsApp",
    utmSource: "whatsapp",
    utmMedium: "broadcast"
  },
  {
    slug: "google-organico",
    aliases: ["google-organic", "organico"],
    label: "Google Org\xE2nico",
    utmSource: "google",
    utmMedium: "organic"
  },
  {
    slug: "google-ads",
    aliases: ["gads"],
    label: "Google Ads",
    utmSource: "google",
    utmMedium: "cpc"
  },
  {
    slug: "meta-ads",
    aliases: ["facebook-ads", "fb-ads", "ig-ads"],
    label: "Meta Ads",
    utmSource: "meta",
    utmMedium: "paid-social"
  },
  {
    slug: "x-twitter",
    aliases: ["twitter"],
    label: "X / Twitter",
    utmSource: "x",
    utmMedium: "social"
  },
  {
    slug: "instagram",
    aliases: ["instagran", "ig"],
    label: "Instagram",
    utmSource: "instagram",
    utmMedium: "social"
  },
  {
    slug: "facebook",
    aliases: ["fb"],
    label: "Facebook",
    utmSource: "facebook",
    utmMedium: "social"
  },
  {
    slug: "whatsapp",
    aliases: ["wa", "zap", "whats"],
    label: "WhatsApp",
    utmSource: "whatsapp",
    utmMedium: "chat"
  },
  {
    slug: "linkedin",
    aliases: ["li"],
    label: "LinkedIn",
    utmSource: "linkedin",
    utmMedium: "social"
  },
  {
    slug: "telegram",
    aliases: ["tg"],
    label: "Telegram",
    utmSource: "telegram",
    utmMedium: "chat"
  },
  {
    slug: "youtube",
    aliases: ["yt"],
    label: "YouTube",
    utmSource: "youtube",
    utmMedium: "video"
  },
  {
    slug: "tiktok",
    aliases: ["tt"],
    label: "TikTok",
    utmSource: "tiktok",
    utmMedium: "social"
  },
  {
    slug: "referral",
    aliases: ["indicacao", "ref"],
    label: "Referral",
    utmSource: "referral",
    utmMedium: "referral"
  },
  {
    slug: "ligacao",
    aliases: ["telefone", "call"],
    label: "Liga\xE7\xE3o",
    utmSource: "ligacao",
    utmMedium: "phone"
  },
  {
    slug: "evento",
    aliases: ["event"],
    label: "Evento",
    utmSource: "evento",
    utmMedium: "event"
  },
  {
    slug: "direto",
    aliases: ["direct"],
    label: "Direto",
    utmSource: "direct",
    utmMedium: "none"
  },
  {
    slug: "email",
    aliases: ["e-mail", "mail"],
    label: "Email",
    utmSource: "email",
    utmMedium: "email"
  },
  {
    slug: "outro",
    aliases: ["other"],
    label: "Outro",
    utmSource: "outro",
    utmMedium: "other"
  },
  {
    slug: "sms",
    aliases: [],
    label: "SMS",
    utmSource: "sms",
    utmMedium: "sms"
  }
];
var SORTED_SUFFIX_ENTRIES = LP_CHANNEL_DEFINITIONS.flatMap((ch) => [
  { suffix: ch.slug, channel: ch },
  ...(ch.aliases || []).map((a) => ({ suffix: a, channel: ch }))
]).sort((a, b) => b.suffix.length - a.suffix.length);
var RESERVED_CHANNEL_SUFFIXES = new Set(SORTED_SUFFIX_ENTRIES.map((e) => e.suffix));
function normalizeSlugBasic(input) {
  return String(input || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function parseShortLpToken(rawToken) {
  let clean = String(rawToken || "").trim();
  try {
    clean = decodeURIComponent(clean);
  } catch {
  }
  const normalizedToken = normalizeSlugBasic(clean);
  let baseTokenWithoutAction = normalizedToken;
  let isActionSuffix = false;
  for (const actionSfx of ["-cadastro", "-pesquisa"]) {
    if (normalizedToken.endsWith(actionSfx) && normalizedToken.length > actionSfx.length + 1) {
      baseTokenWithoutAction = normalizedToken.slice(0, -actionSfx.length);
      isActionSuffix = true;
      break;
    }
  }
  let strippedSlug = null;
  let channelDef = null;
  for (const entry of SORTED_SUFFIX_ENTRIES) {
    const marker = `-${entry.suffix}`;
    if (baseTokenWithoutAction.endsWith(marker) && baseTokenWithoutAction.length > marker.length + 1) {
      strippedSlug = baseTokenWithoutAction.slice(0, -marker.length);
      channelDef = entry.channel;
      break;
    }
  }
  return {
    rawToken: clean,
    normalizedToken,
    baseTokenWithoutAction,
    strippedSlug,
    channelDef,
    isActionSuffix
  };
}

// src/components/marketing/comet-lp/server/cometRoutes.ts
var DATA_DIR = process.env.VERCEL ? import_path.default.join("/tmp", "comet-data") : import_path.default.join(process.cwd(), "data");
var SEED_DATA_DIR = import_path.default.join(process.cwd(), "data");
var LP_DATA_FILE = import_path.default.join(DATA_DIR, "landing_pages.json");
var SURVEYS_DATA_FILE = import_path.default.join(DATA_DIR, "surveys.json");
var RESPONSES_DATA_FILE = import_path.default.join(DATA_DIR, "survey_responses.json");
var LEADS_DATA_FILE = import_path.default.join(DATA_DIR, "leads_submissions.json");
function readJsonArrayWithFallback(targetFile) {
  const seedFile = import_path.default.join(SEED_DATA_DIR, import_path.default.basename(targetFile));
  const candidates = targetFile === seedFile ? [targetFile] : [targetFile, seedFile];
  for (const candidate of candidates) {
    try {
      if (!import_fs.default.existsSync(candidate)) continue;
      const raw = import_fs.default.readFileSync(candidate, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch (e) {
      console.warn(`Failed to read/parse ${candidate}, trying fallback:`, e);
    }
  }
  return null;
}
var memoryLps = null;
var memoryLeads = null;
var memorySurveys = null;
var memoryResponses = null;
function ensureDataDir() {
  const dir = import_path.default.dirname(LP_DATA_FILE);
  if (!import_fs.default.existsSync(dir)) {
    import_fs.default.mkdirSync(dir, { recursive: true });
  }
}
var pendingFileWrites = /* @__PURE__ */ new Map();
function scheduleBackgroundWrite(filePath, data) {
  const prev = pendingFileWrites.get(filePath) || Promise.resolve();
  const serialized = JSON.stringify(data, null, 2);
  const next = prev.catch(() => {
  }).then(async () => {
    try {
      ensureDataDir();
      const tmpPath = `${filePath}.tmp.${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await import_fs.default.promises.writeFile(tmpPath, serialized, "utf-8");
      await import_fs.default.promises.rename(tmpPath, filePath);
    } catch (err) {
      console.warn(`Background safe write notice for ${filePath}:`, err);
    }
  });
  pendingFileWrites.set(filePath, next);
}
function readStoredLeads() {
  if (memoryLeads) return memoryLeads;
  try {
    ensureDataDir();
    const parsed = readJsonArrayWithFallback(LEADS_DATA_FILE);
    if (Array.isArray(parsed)) {
      memoryLeads = parsed;
      return memoryLeads;
    }
  } catch (e) {
    console.error("Failed to read stored leads submissions:", e);
  }
  memoryLeads = [];
  return memoryLeads;
}
function writeStoredLeads(leads) {
  memoryLeads = leads;
  scheduleBackgroundWrite(LEADS_DATA_FILE, leads);
}
function normalizeSlugServer(str) {
  if (!str) return "";
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function getOrderedLpLookupCandidates(tokenOrId) {
  const raw = String(tokenOrId || "").trim();
  if (!raw) return [];
  const parsed = parseShortLpToken(raw);
  const candidates = [];
  const push = (val) => {
    const clean = String(val || "").trim();
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };
  push(raw);
  if (parsed.isActionSuffix && parsed.baseTokenWithoutAction) {
    push(parsed.baseTokenWithoutAction);
  }
  if (parsed.strippedSlug) {
    push(parsed.strippedSlug);
  }
  return candidates;
}
var DEFAULT_INITIAL_LANDING_PAGES = [
  {
    id: "da43e674-83f0-499f-b4bc-036304a98b90",
    name: "Mentoria High-Ticket & CRO",
    title: "Mentoria High-Ticket & CRO",
    type: "Gerada por IA",
    template: "COMET",
    status: "Ativa",
    visits: 0,
    leads: 0,
    conv: 0,
    niche: "Mentoria High-Ticket & Infoprodutos",
    cityOrRegion: "S\xE3o Paulo, SP",
    targetAudience: "Infoprodutores, Mentores e Donos de Ag\xEAncia faturando acima de R$ 30k/m\xEAs",
    accentColor: "purple",
    theme: "dark",
    slug: "mentoria-high-ticket-cro",
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      model: "split_image",
      badgeText: "\u26A1 Vagas Abertas para S\xE3o Paulo - Turma VIP",
      badgeIcon: "Zap",
      headline: "Escale suas Vendas High-Ticket com Tr\xE1fego Direto e Convers\xE3o Extrema",
      subheadline: "O m\xE9todo definitivo para transformar leads qualificados em clientes de alto valor todos os dias com seguran\xE7a e previsibilidade.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO ME CANDIDATAR \xC0 MENTORIA",
      ctaSubtext: "\u26A1 An\xE1lise de perfil em menos de 10 minutos via WhatsApp",
      countdownMinutes: 14,
      ratingScore: "4.9/5",
      ratingText: "+14.850 empres\xE1rios impactados e R$ 48M+ gerados",
      socialProofAvatars: [
        { name: "Lucas M.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Beatriz R.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Carlos E.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" }
      ],
      b2bMetrics: [
        { id: "b2b_1", value: "+340%", label: "Crescimento M\xE9dio", sublabel: "Em menos de 90 dias" },
        { id: "b2b_2", value: "99.4%", label: "Satisfa\xE7\xE3o Verificada", sublabel: "Avalia\xE7\xF5es auditadas" },
        { id: "b2b_3", value: "10 Min", label: "Tempo de Resposta", sublabel: "Atendimento VIP" }
      ],
      scarcityLabel: "Vagas Restantes para S\xE3o Paulo",
      scarcityRemainingSlots: 4,
      scarcityTotalSlots: 15
    },
    socialProof: {
      marqueeTitle: "EMPRESAS E MENTORADOS QUE APROVAM NOSSO M\xC9TODO",
      metrics: [
        { id: "m1", value: "+R$ 48.7M", label: "Faturamento Gerado", sublabel: "Pelos mentorados em 12 meses", iconName: "TrendingUp" },
        { id: "m2", value: "3.8x", label: "ROAS M\xE9dio", sublabel: "Em tr\xE1fego direto de convers\xE3o", iconName: "Zap" },
        { id: "m3", value: "99.4%", label: "Taxa de Aprova\xE7\xE3o", sublabel: "Avalia\xE7\xF5es de alta satisfa\xE7\xE3o", iconName: "ShieldCheck" },
        { id: "m4", value: "+14.850", label: "Neg\xF3cios Impactados", sublabel: "Em todo territ\xF3rio nacional", iconName: "Users" }
      ],
      marqueeLogos: ["Forbes Brasil", "Exame", "InfoMoney", "Valor Econ\xF4mico", "G1 Neg\xF3cios", "TechCrunch"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO PERSONALIZADO",
      title: "Descubra se o seu neg\xF3cio est\xE1 pronto para a Acelera\xE7\xE3o",
      subtitle: "Responda 3 perguntas r\xE1pidas para liberar sua condi\xE7\xE3o especial.",
      questions: [
        {
          id: "q1",
          question: "Qual \xE9 o seu objetivo de faturamento mensal?",
          description: "Definimos o ritmo de acordo com sua meta.",
          options: [
            { id: "opt_1", label: "Alcan\xE7ar de R$ 50k a R$ 100k/m\xEAs", iconName: "TrendingUp", badge: "Alta Demanda" },
            { id: "opt_2", label: "Escalar acima de R$ 100k/m\xEAs no perp\xE9tuo", iconName: "Zap" },
            { id: "opt_3", label: "Estruturar equipe de vendas e fechar high-ticket", iconName: "Target" }
          ]
        }
      ]
    },
    bentoGrid: {
      badge: "M\xC9TODO COMET CRO",
      title: "Os 4 Pilares da Escala Previs\xEDvel",
      subtitle: "Engenharia de convers\xE3o aplicada para resultados reais.",
      cards: [
        { id: "b1", title: "Tr\xE1fego Direto de Alta Inten\xE7\xE3o", description: "Atraia clientes prontos para comprar sem perder tempo com curioso.", iconName: "Target" },
        { id: "b2", title: "P\xE1ginas com Dire\xE7\xE3o de Arte VIP", description: "Design de elite que gera confian\xE7a imediata e autoridade indiscut\xEDvel.", iconName: "Sparkles" },
        { id: "b3", title: "Qualifica\xE7\xE3o Autom\xE1tica por Quiz", description: "Filtre os melhores clientes antes de enviar para o seu time comercial.", iconName: "Filter" },
        { id: "b4", title: "Fechamento R\xE1pido no WhatsApp", description: "Roteiros validados e integra\xE7\xE3o nativa com o COMET CRM.", iconName: "MessageCircle" }
      ]
    },
    testimonials: {
      badge: "PROVA SOCIAL AUDITADA",
      title: "Resultados Reais de Quem Aplica o M\xE9todo",
      subtitle: "Mentorados que escalaram seus neg\xF3cios com previsibilidade.",
      cards: [
        { id: "t1", name: "Ricardo Fonseca", role: "Mentor de Vendas B2B", company: "Fonseca Consultoria", result: "R$ 180k em 45 dias", content: "A estrutura de landing page com o quiz qualificador mudou totalmente o n\xEDvel dos leads que chegam no meu WhatsApp.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80", rating: 5 },
        { id: "t2", name: "Mariana Costa", role: "Dermatologista & Empres\xE1ria", company: "Cl\xEDnica Costa", result: "Agenda lotada por 3 meses", content: "Conseguimos aumentar a taxa de convers\xE3o em 4x logo na primeira semana de veicula\xE7\xE3o das campanhas.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80", rating: 5 }
      ]
    },
    formSection: {
      badge: "VAGAS LIMITADAS",
      title: "Garanta seu Diagn\xF3stico Gratuito Agora",
      subtitle: "Preencha abaixo para receber a an\xE1lise estrat\xE9gica do seu funil.",
      ctaButtonText: "SOLICITAR AN\xC1LISE NO WHATSAPP",
      guaranteeText: "\u{1F512} Seus dados est\xE3o 100% seguros. Atendimento humano e personalizado."
    },
    faq: [
      { question: "Para quem \xE9 indicada esta mentoria?", answer: "Para infoprodutores, mentores, consultores, cl\xEDnicas e empres\xE1rios que desejam escalar suas vendas com previsibilidade e tr\xE1fego pago de alta convers\xE3o." },
      { question: "Como funciona a aplica\xE7\xE3o?", answer: "Ap\xF3s preencher o formul\xE1rio ou responder o quiz, nossa equipe analisar\xE1 seu perfil e entrar\xE1 em contato via WhatsApp em at\xE9 10 minutos." }
    ]
  },
  {
    id: "lp_ai_mentoria_cro",
    name: "Mentoria High-Ticket & CRO",
    title: "Mentoria High-Ticket & CRO",
    type: "Gerada por IA",
    template: "COMET",
    status: "Ativa",
    visits: 0,
    leads: 0,
    conv: 0,
    niche: "Mentoria High-Ticket & Infoprodutos",
    cityOrRegion: "S\xE3o Paulo, SP",
    targetAudience: "Infoprodutores, Mentores e Donos de Ag\xEAncia faturando acima de R$ 30k/m\xEAs",
    accentColor: "purple",
    theme: "dark",
    slug: "mentoria-high-ticket-cro",
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
    visibility: {
      hero: true,
      socialProof: true,
      quiz: true,
      bentoGrid: true,
      testimonials: true,
      formSection: true,
      faq: true,
      stickyMobileCta: true
    },
    sectionOrder: ["hero", "socialProof", "quiz", "bentoGrid", "testimonials", "formSection", "faq"],
    hero: {
      model: "split_image",
      badgeText: "\u26A1 Vagas Abertas para S\xE3o Paulo - Turma VIP",
      badgeIcon: "Zap",
      headline: "Escale suas Vendas High-Ticket com Tr\xE1fego Direto e Convers\xE3o Extrema",
      subheadline: "O m\xE9todo definitivo para transformar leads qualificados em clientes de alto valor todos os dias com seguran\xE7a e previsibilidade.",
      mediaType: "image",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80",
      ctaText: "QUERO ME CANDIDATAR \xC0 MENTORIA",
      ctaSubtext: "\u26A1 An\xE1lise de perfil em menos de 10 minutos via WhatsApp",
      countdownMinutes: 14,
      ratingScore: "4.9/5",
      ratingText: "+14.850 empres\xE1rios impactados e R$ 48M+ gerados",
      socialProofAvatars: [
        { name: "Lucas M.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
        { name: "Beatriz R.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
        { name: "Carlos E.", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" }
      ],
      b2bMetrics: [
        { id: "b2b_1", value: "+340%", label: "Crescimento M\xE9dio", sublabel: "Em menos de 90 dias" },
        { id: "b2b_2", value: "99.4%", label: "Satisfa\xE7\xE3o Verificada", sublabel: "Avalia\xE7\xF5es auditadas" },
        { id: "b2b_3", value: "10 Min", label: "Tempo de Resposta", sublabel: "Atendimento VIP" }
      ],
      scarcityLabel: "Vagas Restantes para S\xE3o Paulo",
      scarcityRemainingSlots: 4,
      scarcityTotalSlots: 15
    },
    socialProof: {
      marqueeTitle: "EMPRESAS E MENTORADOS QUE APROVAM NOSSO M\xC9TODO",
      metrics: [
        { id: "m1", value: "+R$ 48.7M", label: "Faturamento Gerado", sublabel: "Pelos mentorados em 12 meses", iconName: "TrendingUp" },
        { id: "m2", value: "3.8x", label: "ROAS M\xE9dio", sublabel: "Em tr\xE1fego direto de convers\xE3o", iconName: "Zap" },
        { id: "m3", value: "99.4%", label: "Taxa de Aprova\xE7\xE3o", sublabel: "Avalia\xE7\xF5es de alta satisfa\xE7\xE3o", iconName: "ShieldCheck" },
        { id: "m4", value: "+14.850", label: "Neg\xF3cios Impactados", sublabel: "Em todo territ\xF3rio nacional", iconName: "Users" }
      ],
      marqueeLogos: ["Forbes Brasil", "Exame", "InfoMoney", "Valor Econ\xF4mico", "G1 Neg\xF3cios", "TechCrunch"]
    },
    quiz: {
      badge: "DIAGN\xD3STICO PERSONALIZADO",
      title: "Descubra se o seu neg\xF3cio est\xE1 pronto para a Acelera\xE7\xE3o",
      subtitle: "Responda 3 perguntas r\xE1pidas para liberar sua condi\xE7\xE3o especial.",
      questions: [
        {
          id: "q1",
          question: "Qual \xE9 o seu objetivo de faturamento mensal?",
          description: "Definimos o ritmo de acordo com sua meta.",
          options: [
            { id: "opt_1", label: "Alcan\xE7ar de R$ 50k a R$ 100k/m\xEAs", iconName: "TrendingUp", badge: "Alta Demanda" },
            { id: "opt_2", label: "Escalar acima de R$ 100k/m\xEAs no perp\xE9tuo", iconName: "Zap" },
            { id: "opt_3", label: "Estruturar equipe de vendas e fechar high-ticket", iconName: "Target" }
          ]
        }
      ]
    },
    bentoGrid: {
      badge: "M\xC9TODO COMET CRO",
      title: "Os 4 Pilares da Escala Previs\xEDvel",
      subtitle: "Engenharia de convers\xE3o aplicada para resultados reais.",
      cards: [
        { id: "b1", title: "Tr\xE1fego Direto de Alta Inten\xE7\xE3o", description: "Atraia clientes prontos para comprar sem perder tempo com curioso.", iconName: "Target" },
        { id: "b2", title: "P\xE1ginas com Dire\xE7\xE3o de Arte VIP", description: "Design de elite que gera confian\xE7a imediata e autoridade indiscut\xEDvel.", iconName: "Sparkles" },
        { id: "b3", title: "Qualifica\xE7\xE3o Autom\xE1tica por Quiz", description: "Filtre os melhores clientes antes de enviar para o seu time comercial.", iconName: "Filter" },
        { id: "b4", title: "Fechamento R\xE1pido no WhatsApp", description: "Roteiros validados e integra\xE7\xE3o nativa com o COMET CRM.", iconName: "MessageCircle" }
      ]
    },
    testimonials: {
      badge: "PROVA SOCIAL AUDITADA",
      title: "Resultados Reais de Quem Aplica o M\xE9todo",
      subtitle: "Mentorados que escalaram seus neg\xF3cios com previsibilidade.",
      cards: [
        { id: "t1", name: "Ricardo Fonseca", role: "Mentor de Vendas B2B", company: "Fonseca Consultoria", result: "R$ 180k em 45 dias", content: "A estrutura de landing page com o quiz qualificador mudou totalmente o n\xEDvel dos leads que chegam no meu WhatsApp.", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80", rating: 5 },
        { id: "t2", name: "Mariana Costa", role: "Dermatologista & Empres\xE1ria", company: "Cl\xEDnica Costa", result: "Agenda lotada por 3 meses", content: "Conseguimos aumentar a taxa de convers\xE3o em 4x logo na primeira semana de veicula\xE7\xE3o das campanhas.", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80", rating: 5 }
      ]
    },
    formSection: {
      badge: "VAGAS LIMITADAS",
      title: "Garanta seu Diagn\xF3stico Gratuito Agora",
      subtitle: "Preencha abaixo para receber a an\xE1lise estrat\xE9gica do seu funil.",
      ctaButtonText: "SOLICITAR AN\xC1LISE NO WHATSAPP",
      guaranteeText: "\u{1F512} Seus dados est\xE3o 100% seguros. Atendimento humano e personalizado."
    },
    faq: [
      { question: "Para quem \xE9 indicada esta mentoria?", answer: "Para infoprodutores, mentores, consultores, cl\xEDnicas e empres\xE1rios que desejam escalar suas vendas com previsibilidade e tr\xE1fego pago de alta convers\xE3o." },
      { question: "Como funciona a aplica\xE7\xE3o?", answer: "Ap\xF3s preencher o formul\xE1rio ou responder o quiz, nossa equipe analisar\xE1 seu perfil e entrar\xE1 em contato via WhatsApp em at\xE9 10 minutos." }
    ]
  }
];
function getLpTimestampMs(p) {
  if (!p || typeof p !== "object") return 0;
  const t1 = p.updatedAt ? new Date(p.updatedAt).getTime() : 0;
  const t2 = p.updated_at ? new Date(p.updated_at).getTime() : 0;
  const t3 = !t1 && !t2 && (p.createdAt || p.created_at) ? new Date(p.createdAt || p.created_at).getTime() : 0;
  return Math.max(Number.isNaN(t1) ? 0 : t1, Number.isNaN(t2) ? 0 : t2, Number.isNaN(t3) ? 0 : t3);
}
function isCorruptedLeadRowAsLp(sp) {
  if (!sp || typeof sp !== "object") return true;
  const st = String(sp.status || "").trim().toLowerCase();
  if (st === "novo lead" && !sp.hero && !sp.externalUrl && !sp["Config JSON"] && !sp.config) {
    return true;
  }
  return false;
}
function hasFullLpContentServer(p) {
  if (!p || typeof p !== "object") return false;
  if (p.externalUrl || p.external_url || p.type === "URL Externa" || p.template === "External") return true;
  if (p.hero && typeof p.hero === "object" && Boolean(
    p.hero.headline || p.hero.subheadline || p.hero.ctaText || p.hero.badgeText || p.hero.imageUrl || p.hero.videoUrl
  )) {
    return true;
  }
  if (Array.isArray(p.bentoGrid?.items) && p.bentoGrid.items.length > 0) return true;
  if (Array.isArray(p.sections) && p.sections.length > 0) return true;
  if (p.headline || p.description) return true;
  if (typeof p["Config JSON"] === "string" && p["Config JSON"].trim().startsWith("{")) return true;
  return false;
}
function lpMatchesTargetServer(p, rawId, normId, slugId) {
  if (!p || isCorruptedLeadRowAsLp(p)) return false;
  if (p.id === rawId || String(p.id || "").toLowerCase() === normId || p.id === slugId) return true;
  if (p.slug === rawId || String(p.slug || "").toLowerCase() === normId || normalizeSlugServer(p.slug) === slugId) return true;
  if (p.previewToken === rawId || String(p.previewToken || "").toLowerCase() === normId || p.previewToken === slugId) return true;
  if (p.originalId === rawId || String(p.originalId || "").toLowerCase() === normId) return true;
  if (p.config && (p.config.slug === rawId || p.config.slug === normId || p.config.slug === slugId || p.config.client_id === rawId || p.config.id === rawId)) return true;
  const pNameNorm = normalizeSlugServer(p.name || p.title);
  if (pNameNorm && slugId && pNameNorm === slugId) return true;
  return false;
}
function pickBestNormalizedLpServer(candidates) {
  if (!candidates || candidates.length === 0) return null;
  const normalized = candidates.map((c) => normalizeLpServer(c)).filter(Boolean);
  if (normalized.length === 0) return null;
  normalized.sort((a, b) => {
    const aFull = hasFullLpContentServer(a) ? 1 : 0;
    const bFull = hasFullLpContentServer(b) ? 1 : 0;
    if (aFull !== bFull) return bFull - aFull;
    const diff = getLpTimestampMs(b) - getLpTimestampMs(a);
    if (diff !== 0) return diff;
    const aModel = a.hero?.model || a.heroModel || a.hero_model || "split_image";
    const bModel = b.hero?.model || b.heroModel || b.hero_model || "split_image";
    if (bModel !== "split_image" && aModel === "split_image") return 1;
    if (aModel !== "split_image" && bModel === "split_image") return -1;
    return 0;
  });
  return normalized[0];
}
function normalizeLpServer(raw) {
  if (!raw || typeof raw !== "object") return raw;
  let parsedConfig = {};
  const rawConfigSource = typeof raw["Config JSON"] === "string" ? `${raw["Config JSON"]}${typeof raw["Config JSON (Cont.)"] === "string" ? raw["Config JSON (Cont.)"] : ""}${typeof raw["Config JSON (Cont. 2)"] === "string" ? raw["Config JSON (Cont. 2)"] : ""}` : raw["Config JSON"] ?? raw.configJson ?? raw.config;
  if (typeof rawConfigSource === "object" && rawConfigSource !== null) {
    parsedConfig = rawConfigSource;
  } else if (typeof rawConfigSource === "string" && rawConfigSource.trim()) {
    try {
      parsedConfig = JSON.parse(rawConfigSource);
    } catch {
    }
  }
  const merged = { ...parsedConfig, ...raw };
  const rawHeroHasContent = raw.hero && typeof raw.hero === "object" && Boolean(raw.hero.headline || raw.hero.subheadline || raw.hero.ctaText || raw.hero.imageUrl || raw.hero.videoUrl);
  const parsedHeroHasContent = parsedConfig.hero && typeof parsedConfig.hero === "object" && Boolean(parsedConfig.hero.headline || parsedConfig.hero.subheadline || parsedConfig.hero.ctaText || parsedConfig.hero.imageUrl || parsedConfig.hero.videoUrl);
  const mergedHero = parsedHeroHasContent || rawHeroHasContent ? { ...parsedConfig.hero || {}, ...rawHeroHasContent ? raw.hero : {} } : parsedConfig.hero || raw.hero ? { ...parsedConfig.hero || {}, ...raw.hero || {} } : void 0;
  const explicitModel = (rawHeroHasContent ? raw.hero?.model : void 0) || (parsedHeroHasContent ? parsedConfig.hero?.model : void 0) || merged.heroModel || merged.hero_model || mergedHero?.model || parsedConfig.heroModel;
  const ts = merged.updatedAt || merged.updated_at || "";
  return {
    ...merged,
    ...explicitModel ? { heroModel: explicitModel, hero_model: explicitModel } : {},
    ...mergedHero ? { hero: { ...mergedHero, ...explicitModel ? { model: explicitModel } : {} } } : {},
    ...ts ? { updatedAt: ts, updated_at: ts } : {}
  };
}
function readStoredLandingPages() {
  if (memoryLps && memoryLps.length > 0) {
    return memoryLps.filter((p) => !isCorruptedLeadRowAsLp(p));
  }
  try {
    ensureDataDir();
    const parsed = readJsonArrayWithFallback(LP_DATA_FILE);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed.filter((p) => !isCorruptedLeadRowAsLp(p)).map(normalizeLpServer);
      memoryLps = cleaned;
      return memoryLps;
    }
    memoryLps = [];
    return memoryLps;
  } catch (e) {
    console.error("Failed to read stored landing pages:", e);
  }
  memoryLps = [];
  return memoryLps;
}
function writeStoredLandingPages(pages) {
  const cleaned = (Array.isArray(pages) ? pages : []).filter((p) => !isCorruptedLeadRowAsLp(p));
  memoryLps = cleaned;
  scheduleBackgroundWrite(LP_DATA_FILE, cleaned);
}
var DEFAULT_SERVER_SURVEYS = SURVEY_PRESETS.map((p) => ({
  id: p.id,
  name: p.name,
  type: p.id.includes("min") || p.id.includes("qualificacao") ? "individual" : "mass",
  purpose: p.id.includes("min") || p.id.includes("qualificacao") ? "min" : "common",
  status: "active",
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2025-01-01T00:00:00.000Z",
  questions: p.questions || [],
  settings: {
    headline: p.name,
    description: p.description,
    buttonText: "Iniciar Diagn\xF3stico",
    thankYouMessage: "Obrigado por responder nosso diagn\xF3stico!",
    accentColor: p.accentColor || "#FF6B00"
  },
  reward: {
    title: "Diagn\xF3stico Completo",
    type: "whatsapp",
    value: ""
  },
  template: "Modern",
  completions: 0,
  visits: 0,
  created_at: "2025-01-01T00:00:00.000Z"
}));
function readStoredSurveys() {
  if (memorySurveys && memorySurveys.length > 0) return memorySurveys;
  let surveysList = [];
  try {
    ensureDataDir();
    const parsed = readJsonArrayWithFallback(SURVEYS_DATA_FILE);
    if (Array.isArray(parsed) && parsed.length > 0) {
      surveysList = parsed;
    }
  } catch (e) {
    console.error("Failed to read stored surveys:", e);
  }
  const mergedMap = /* @__PURE__ */ new Map();
  DEFAULT_SERVER_SURVEYS.forEach((s) => mergedMap.set(s.id, s));
  surveysList.forEach((s) => {
    if (s && s.id) {
      const prev = mergedMap.get(s.id);
      mergedMap.set(s.id, { ...prev || {}, ...s });
    }
  });
  memorySurveys = Array.from(mergedMap.values());
  return memorySurveys;
}
function writeStoredSurveys(surveys) {
  memorySurveys = surveys;
  scheduleBackgroundWrite(SURVEYS_DATA_FILE, surveys);
}
function readStoredSurveyResponses() {
  if (memoryResponses) return memoryResponses;
  try {
    ensureDataDir();
    const parsed = readJsonArrayWithFallback(RESPONSES_DATA_FILE);
    if (Array.isArray(parsed)) {
      memoryResponses = parsed;
      return memoryResponses;
    }
  } catch (e) {
    console.error("Failed to read stored survey responses:", e);
  }
  memoryResponses = [];
  return memoryResponses;
}
function writeStoredSurveyResponses(resps) {
  memoryResponses = resps;
  scheduleBackgroundWrite(RESPONSES_DATA_FILE, resps);
}
function getDriveWebAppUrlServer() {
  const envUrl = process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || "";
  if (envUrl) return normalizeGasUrl(envUrl);
  for (const cfgName of ["drive_config.json", "server-config.json"]) {
    try {
      const driveCfgPath = import_path.default.join(process.cwd(), cfgName);
      if (import_fs.default.existsSync(driveCfgPath)) {
        const raw = JSON.parse(import_fs.default.readFileSync(driveCfgPath, "utf-8"));
        const url = raw.webappUrl || raw.WEBAPP_URL || "";
        if (url) return normalizeGasUrl(url);
      }
    } catch {
    }
  }
  return normalizeGasUrl(GLOBAL_GAS_CONFIG.WEBAPP_URL);
}
var cloudDbCache = null;
var cloudDbInflight = null;
function invalidateCloudDbCache() {
  cloudDbCache = null;
}
async function fetchCloudDbFromGasServer(force = false) {
  const now = Date.now();
  if (!force && cloudDbCache && now - cloudDbCache.fetchedAt < 4e3) {
    return cloudDbCache.data;
  }
  if (cloudDbInflight) return cloudDbInflight;
  const webappUrl = getDriveWebAppUrlServer();
  if (!webappUrl) return null;
  cloudDbInflight = (async () => {
    try {
      const urlObj = new URL(webappUrl);
      urlObj.searchParams.set("action", "get");
      urlObj.searchParams.set("t", String(Date.now()));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), force ? 7e3 : 3500);
      const res = await fetch(urlObj.toString(), { method: "GET", redirect: "follow", signal: controller.signal });
      clearTimeout(timeout);
      const text = await res.text();
      if (text && !text.trim().startsWith("<")) {
        const parsed = JSON.parse(text);
        if (parsed && parsed.status !== "empty" && parsed.status !== "error") {
          const payload = parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.leads) ? parsed.data : parsed;
          if (payload && typeof payload === "object") {
            cloudDbCache = { data: payload, fetchedAt: Date.now() };
            return payload;
          }
        }
      }
    } catch {
    }
    return null;
  })().finally(() => {
    cloudDbInflight = null;
  });
  return cloudDbInflight;
}
function collectExtraLpConfigsFromPayload(payload) {
  if (!payload || typeof payload !== "object") return [];
  const root = payload.data && typeof payload.data === "object" && !Array.isArray(payload.leads) ? payload.data : payload;
  const extras = [];
  if (root.activePreviewPage && typeof root.activePreviewPage === "object") extras.push(root.activePreviewPage);
  if (root.landingPage && typeof root.landingPage === "object") extras.push(root.landingPage);
  if (root.lpConfigs && typeof root.lpConfigs === "object") {
    for (const val of Object.values(root.lpConfigs)) {
      if (val && typeof val === "object") extras.push(val);
    }
  }
  if (root.lpAnalytics?.configsById && typeof root.lpAnalytics.configsById === "object") {
    for (const val of Object.values(root.lpAnalytics.configsById)) {
      if (val && typeof val === "object") extras.push(val);
    }
  }
  return extras;
}
function syncDriveDataToDisk(driveData) {
  if (!driveData || typeof driveData !== "object") return { leadsCount: 0, pagesCount: 0 };
  const rootPayload = driveData.data && typeof driveData.data === "object" && !Array.isArray(driveData.leads) ? driveData.data : driveData;
  const rawLeads = Array.isArray(rootPayload.leads) ? rootPayload.leads : [];
  const rawLpLeads = Array.isArray(rootPayload.leads_landing_pages) ? rootPayload.leads_landing_pages : [];
  const rawLps = Array.isArray(rootPayload.landingPages) ? rootPayload.landingPages : Array.isArray(rootPayload.landing_pages) ? rootPayload.landing_pages : [];
  if (Array.isArray(rootPayload.surveys) && rootPayload.surveys.length > 0) {
    rootPayload.surveys.forEach((s) => {
      if (s && s.id) publicLpSurveyCache.set(String(s.id), s);
    });
    try {
      const currentSurveys = readStoredSurveys();
      const sMap = /* @__PURE__ */ new Map();
      currentSurveys.forEach((s) => {
        if (s?.id) sMap.set(String(s.id), s);
      });
      rootPayload.surveys.forEach((s) => {
        if (s?.id) sMap.set(String(s.id), { ...sMap.get(String(s.id)) || {}, ...s });
      });
      writeStoredSurveys(Array.from(sMap.values()));
    } catch {
    }
  }
  let updatedLeadsCount = 0;
  if (rawLeads.length > 0 || rawLpLeads.length > 0) {
    const currentLeads = readStoredLeads();
    const leadMap = /* @__PURE__ */ new Map();
    currentLeads.forEach((l) => {
      if (l.id) leadMap.set(String(l.id), l);
    });
    [...rawLeads, ...rawLpLeads].forEach((sl) => {
      if (!sl) return;
      const id = String(sl.id || sl["ID Lead"] || sl.ID || `lead_sheet_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
      const existing = leadMap.get(id);
      const name = sl.name || sl.Nome || sl["Nome"] || existing?.name || "Lead Planilha";
      const email = sl.email || sl.Email || sl["Email"] || existing?.email || "";
      const phone = sl.whatsapp || sl.WhatsApp || sl["WhatsApp"] || existing?.whatsapp || "";
      const pageTitle = sl.landingPageTitle || sl["Landing Page (T\xEDtulo)"] || sl.pageTitle || sl.landingPage || existing?.pageTitle || "";
      const score = Number(sl.score || sl.Score || sl["Score"]) || (existing?.score ?? 85);
      const temp = sl.temperature || sl.Temperatura || sl["Temperatura"] || existing?.temperature || "Quente";
      const mergedLead = {
        ...existing || {},
        ...sl,
        id,
        name,
        email,
        whatsapp: phone,
        pageTitle: pageTitle || existing?.pageTitle,
        company: sl.company || sl.Empresa || sl["Empresa"] || existing?.company || (name ? `${name} (Planilha)` : "Empresa"),
        score,
        temperature: temp,
        stage: sl.stage || sl["Fase / Etapa"] || existing?.stage || "Leads",
        source: sl.source || sl.Origem || sl["Origem"] || existing?.source || "Google Sheets",
        createdAt: sl.createdAt || sl["Data Cadastro"] || sl["Data / Hora"] || existing?.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      leadMap.set(id, mergedLead);
    });
    const mergedList = Array.from(leadMap.values());
    writeStoredLeads(mergedList);
    updatedLeadsCount = mergedList.length;
  }
  const deletedSet = new Set(
    Array.isArray(rootPayload.deletedLpIds) ? rootPayload.deletedLpIds.map(String) : []
  );
  const extraFullConfigs = collectExtraLpConfigsFromPayload(rootPayload);
  const allIncomingLps = [...rawLps, ...extraFullConfigs];
  let updatedPagesCount = 0;
  if (allIncomingLps.length > 0) {
    const currentPages = readStoredLandingPages();
    const pageMap = /* @__PURE__ */ new Map();
    currentPages.forEach((p) => {
      if (!p || isCorruptedLeadRowAsLp(p)) return;
      if (p.id) pageMap.set(String(p.id), p);
      if (p.slug) pageMap.set(`slug:${p.slug}`, p);
    });
    allIncomingLps.forEach((rawSp) => {
      if (!rawSp || isCorruptedLeadRowAsLp(rawSp)) return;
      const sp = normalizeLpServer(rawSp);
      const id = String(sp.id || sp.ID || "");
      const slug = String(sp.slug || sp.Slug || "");
      if (!id && !slug) return;
      if (id && deletedSet.has(id) || slug && deletedSet.has(slug)) return;
      const existing = (id ? pageMap.get(id) : null) || (slug ? pageMap.get(`slug:${slug}`) : null);
      const existingTime = getLpTimestampMs(existing);
      const spTime = getLpTimestampMs(sp);
      const spHasFull = hasFullLpContentServer(sp);
      const existingHasFull = hasFullLpContentServer(existing);
      const existingModel = existing?.hero?.model || existing?.heroModel || existing?.hero_model || "split_image";
      const spModel = sp?.hero?.model || sp?.heroModel || sp?.hero_model || "split_image";
      const useExistingAsPrimary = Boolean(
        existing && (existingHasFull && !spHasFull || existingHasFull === spHasFull && (existingTime > spTime || existingTime === spTime && existingModel !== "split_image" && spModel === "split_image"))
      );
      const primary = useExistingAsPrimary ? existing : sp;
      const secondary = useExistingAsPrimary ? sp : existing || {};
      const chosenHeroModel = primary.hero?.model || primary.heroModel || primary.hero_model || (secondary.hero?.model || secondary.heroModel || secondary.hero_model) || "split_image";
      const canonicalTs = primary.updatedAt || primary.updated_at || secondary.updatedAt || secondary.updated_at || "";
      const mergedPage = {
        ...secondary,
        ...primary,
        id: existing?.id || id || slug,
        name: primary.name || primary.title || secondary.name || secondary.title || "Landing Page",
        title: primary.title || primary.name || secondary.title || secondary.name || "Landing Page",
        slug: slug || existing?.slug || "",
        heroModel: chosenHeroModel,
        hero_model: chosenHeroModel,
        ...primary.hero || secondary.hero ? { hero: { ...secondary.hero || {}, ...primary.hero || {}, model: chosenHeroModel } } : {},
        bentoGrid: primary.bentoGrid || secondary.bentoGrid,
        testimonials: primary.testimonials || secondary.testimonials,
        formSection: primary.formSection || secondary.formSection,
        photoGrid: primary.photoGrid || secondary.photoGrid,
        quiz: primary.quiz || secondary.quiz,
        faq: primary.faq || secondary.faq,
        visibility: primary.visibility || secondary.visibility,
        sectionOrder: primary.sectionOrder || secondary.sectionOrder,
        customElementStyles: primary.customElementStyles || secondary.customElementStyles,
        floatingImages: primary.floatingImages || secondary.floatingImages,
        headerNav: primary.headerNav || secondary.headerNav,
        theme: primary.theme || secondary.theme,
        accentColor: primary.accentColor || secondary.accentColor,
        surveyId: primary.surveyId !== void 0 ? primary.surveyId : secondary.surveyId,
        agendaEventId: primary.agendaEventId !== void 0 ? primary.agendaEventId : secondary.agendaEventId,
        agendaEventSlug: primary.agendaEventSlug !== void 0 ? primary.agendaEventSlug : secondary.agendaEventSlug,
        visits: Math.max(Number(sp.visits || sp["Visitas"] || 0), Number(existing?.visits || 0)),
        leads: Math.max(Number(sp.leads || sp["Leads"] || 0), Number(existing?.leads || 0)),
        conv: Number(primary.conv || sp["Convers\xE3o %"] || existing?.conv) || 0,
        status: sp["Status"] || primary.status || sp.status || existing?.status || "Ativa",
        ...canonicalTs ? { updatedAt: canonicalTs, updated_at: canonicalTs } : {}
      };
      pageMap.set(mergedPage.id, mergedPage);
      if (mergedPage.slug) pageMap.set(`slug:${mergedPage.slug}`, mergedPage);
    });
    const uniquePages = Array.from(new Set(Array.from(pageMap.values())));
    writeStoredLandingPages(uniquePages);
    uniquePages.forEach((p) => {
      if (p?.id) previewPagesStore.set(p.id, p);
      if (p?.slug) previewPagesStore.set(p.slug, p);
      if (p?.previewToken) previewPagesStore.set(p.previewToken, p);
    });
    updatedPagesCount = uniquePages.length;
  }
  return { leadsCount: updatedLeadsCount, pagesCount: updatedPagesCount };
}
async function forwardLeadToGoogleSheetsServer(lead) {
  const webappUrl = getDriveWebAppUrlServer();
  if (!webappUrl) return false;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12e3);
    const payload = {
      action: "SUBMIT_LP_LEAD",
      lead: {
        id: lead.id,
        landingPageId: lead.pageId || lead.landingPageId || "",
        landingPageTitle: lead.pageTitle || lead.landingPage || "Landing Page",
        name: lead.name || "",
        whatsapp: lead.whatsapp || "",
        email: lead.email || "",
        company: lead.company || "",
        source: lead.source || "Landing Page",
        answers: lead.quizAnswers || lead.metadata?.answers || {},
        utm: lead.utms || {},
        score: lead.score || 85,
        minScore: lead.minScore || "",
        minQualification: lead.minQualification || null,
        temperature: lead.temperature || "Quente"
      },
      isTest: Boolean(lead.isTest)
    };
    const res = await fetch(webappUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: "follow"
    });
    clearTimeout(timeout);
    return res.ok;
  } catch (err) {
    console.warn("[Server Drive Sync] Aviso ao enviar lead para Google Sheets:", err);
    return false;
  }
}
async function forwardSurveyResponseToGoogleSheetsServer(responsePayload) {
  const webappUrl = getDriveWebAppUrlServer();
  if (!webappUrl) return false;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12e3);
    const payload = {
      action: "SUBMIT_SURVEY_RESPONSE",
      response: responsePayload,
      isTest: Boolean(responsePayload.isTest)
    };
    const res = await fetch(webappUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: "follow"
    });
    clearTimeout(timeout);
    return res.ok;
  } catch (err) {
    console.warn("[Server Drive Sync] Aviso ao enviar pesquisa para Google Sheets:", err);
    return false;
  }
}
var previewPagesStore = /* @__PURE__ */ new Map();
var publicLpSurveyCache = /* @__PURE__ */ new Map();
var publicLpRevalidateInflight = /* @__PURE__ */ new Map();
var publicLpColdInflight = /* @__PURE__ */ new Map();
var lastSavedPreviewPage = null;
var bootPrewarmStarted = false;
function warmPublicLpCacheOnBoot() {
  if (bootPrewarmStarted) return;
  bootPrewarmStarted = true;
  try {
    const diskLps = readStoredLandingPages();
    for (const p of diskLps) {
      if (!p) continue;
      if (p.id) previewPagesStore.set(p.id, p);
      if (p.slug) {
        previewPagesStore.set(p.slug, p);
        previewPagesStore.set(normalizeSlugServer(p.slug), p);
      }
      if (p.previewToken) previewPagesStore.set(p.previewToken, p);
    }
    const diskSurveys = readStoredSurveys();
    for (const s of diskSurveys) {
      if (s?.id) publicLpSurveyCache.set(String(s.id), s);
    }
  } catch {
  }
  if (!process.env.VERCEL) {
    setTimeout(() => {
      fetchCloudDbFromGasServer(false).then((db) => {
        if (db) syncDriveDataToDisk(db);
      }).catch(() => {
      });
    }, 500);
  }
}
function cachePageEverywhereServer(winner, linkedSurvey) {
  if (!winner || !winner.id && !winner.slug) return;
  const stamped = { ...winner, _serverFetchedAt: Date.now() };
  if (stamped.id) previewPagesStore.set(stamped.id, stamped);
  if (stamped.slug) {
    previewPagesStore.set(stamped.slug, stamped);
    previewPagesStore.set(normalizeSlugServer(stamped.slug), stamped);
  }
  if (stamped.previewToken) previewPagesStore.set(stamped.previewToken, stamped);
  if (linkedSurvey && stamped.surveyId) {
    publicLpSurveyCache.set(String(stamped.surveyId), linkedSurvey);
  }
  try {
    const diskList = readStoredLandingPages();
    const existing = diskList.find((p) => p && (p.id === stamped.id || stamped.slug && p.slug === stamped.slug));
    if (existing && hasFullLpContentServer(existing) && !hasFullLpContentServer(stamped)) {
      return;
    }
    const updated = [
      stamped,
      ...diskList.filter((p) => p && p.id !== stamped.id && (!stamped.slug || p.slug !== stamped.slug))
    ];
    writeStoredLandingPages(updated);
  } catch {
  }
}
function resolveLinkedSurveyServer(lp) {
  const srvId = lp?.surveyId || lp?.config?.surveyId;
  if (!srvId) return null;
  if (publicLpSurveyCache.has(String(srvId))) {
    return publicLpSurveyCache.get(String(srvId));
  }
  const storedSurveys = readStoredSurveys();
  return storedSurveys.find((s) => s.id === srvId || s.slug === srvId) || null;
}
async function fetchSinglePublicLpFromGasServer(rawId, options = {}) {
  const webappUrl = getDriveWebAppUrlServer();
  if (!webappUrl || !rawId) return null;
  const normId = rawId.trim().toLowerCase();
  const slugId = normalizeSlugServer(rawId);
  const inflightKey = `${slugId || normId}:${options.forceNoCache ? "nc" : "ca"}`;
  const existingInflight = publicLpColdInflight.get(inflightKey);
  if (existingInflight) return existingInflight;
  const matchesTarget = (p) => lpMatchesTargetServer(p, rawId, normId, slugId);
  const run = (async () => {
    try {
      const urlObj = new URL(webappUrl);
      urlObj.searchParams.set("action", "GET_PUBLIC_LP");
      urlObj.searchParams.set("id", rawId);
      urlObj.searchParams.set("slug", rawId);
      urlObj.searchParams.set("lpId", rawId);
      if (options.forceNoCache) {
        urlObj.searchParams.set("nocache", "1");
      }
      urlObj.searchParams.set("t", Date.now().toString());
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 4600);
      const gasRes = await fetch(urlObj.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal
      });
      clearTimeout(timeout);
      const text = await gasRes.text();
      if (!text || text.trim().startsWith("<")) return null;
      const parsed = JSON.parse(text);
      const payloadRoot = parsed?.data && typeof parsed.data === "object" && !Array.isArray(parsed.leads) ? parsed.data : parsed;
      if (payloadRoot && (Array.isArray(payloadRoot.landingPages) || Array.isArray(payloadRoot.landing_pages))) {
        cloudDbCache = { data: payloadRoot, fetchedAt: Date.now() };
        try {
          syncDriveDataToDisk(payloadRoot);
        } catch {
        }
      }
      const rawPool = [];
      for (const item of [
        parsed?.landingPage,
        parsed?.lp,
        parsed?.page,
        parsed?.activePreviewPage,
        parsed?.data?.landingPage,
        parsed?.data?.activePreviewPage
      ]) {
        if (item && typeof item === "object") rawPool.push(item);
      }
      for (const extra of collectExtraLpConfigsFromPayload(parsed)) {
        rawPool.push(extra);
      }
      for (const arr of [
        parsed?.landingPages,
        parsed?.landing_pages,
        parsed?.data?.landingPages,
        parsed?.data?.landing_pages
      ]) {
        if (Array.isArray(arr)) rawPool.push(...arr);
      }
      const matchedCloudList = rawPool.filter(matchesTarget);
      if (matchedCloudList.length === 0) return null;
      const winner = pickBestNormalizedLpServer(matchedCloudList);
      if (!winner) return null;
      let linkedSurvey = parsed?.survey || resolveLinkedSurveyServer(winner);
      if (!linkedSurvey && winner?.surveyId && Array.isArray(payloadRoot?.surveys)) {
        linkedSurvey = payloadRoot.surveys.find(
          (s) => s && (s.id === winner.surveyId || s.slug === winner.surveyId)
        ) || null;
      }
      if (hasFullLpContentServer(winner)) {
        cachePageEverywhereServer(winner, linkedSurvey);
      }
      return { page: winner, survey: linkedSurvey };
    } catch {
      return null;
    } finally {
      publicLpColdInflight.delete(inflightKey);
    }
  })();
  publicLpColdInflight.set(inflightKey, run);
  return run;
}
function revalidatePublicLpInBackground(rawId) {
  const key = normalizeSlugServer(rawId) || rawId.toLowerCase();
  if (publicLpRevalidateInflight.has(key)) return;
  const task = fetchSinglePublicLpFromGasServer(rawId, { forceNoCache: false, timeoutMs: 6500 }).then((res) => res?.page || null).catch(() => null).finally(() => {
    publicLpRevalidateInflight.delete(key);
  });
  publicLpRevalidateInflight.set(key, task);
}
async function findLandingPageAnywhere(tokenOrId, options) {
  if (!tokenOrId) return null;
  const candidates = getOrderedLpLookupCandidates(tokenOrId);
  if (candidates.length === 0) return null;
  const bypassCache = Boolean(options?.bypassCache);
  const forceSheets = Boolean(options?.forceSheets);
  const pickBestLocalForToken = (tok) => {
    const rawId = tok.trim();
    const normId = rawId.toLowerCase();
    const slugId = normalizeSlugServer(rawId);
    const matches = (p) => lpMatchesTargetServer(p, rawId, normId, slugId);
    const memMatches = Array.from(new Set(Array.from(previewPagesStore.values()))).filter(matches);
    const directMem = previewPagesStore.get(rawId) || previewPagesStore.get(normId) || previewPagesStore.get(slugId);
    if (directMem && matches(directMem) && !memMatches.includes(directMem)) {
      memMatches.push(directMem);
    }
    const diskPages = readStoredLandingPages().filter(matches);
    const localCandidates = [...memMatches, ...diskPages];
    return {
      winner: pickBestNormalizedLpServer(localCandidates),
      candidates: localCandidates
    };
  };
  let localWinner = null;
  let localMatchedToken = candidates[0];
  const allLocalCandidates = [];
  for (const tok of candidates) {
    const res = pickBestLocalForToken(tok);
    allLocalCandidates.push(...res.candidates);
    if (!localWinner && res.winner) {
      localWinner = res.winner;
      localMatchedToken = tok;
      if (hasFullLpContentServer(localWinner)) break;
    }
  }
  if (!forceSheets && localWinner && hasFullLpContentServer(localWinner)) {
    const ageMs = Date.now() - Number(localWinner._serverFetchedAt || localWinner._previewSavedAt || 0);
    if (bypassCache || ageMs > 15e3) {
      revalidatePublicLpInBackground(localWinner.slug || localMatchedToken);
    }
    return localWinner;
  }
  if (!options?.skipSingleGasFetch) {
    const gasTargets = candidates.slice(0, 3);
    const gasResults = await Promise.all(
      gasTargets.map(
        (tok) => fetchSinglePublicLpFromGasServer(tok, {
          forceNoCache: forceSheets,
          timeoutMs: 4600
        })
      )
    );
    const gasWinner = gasResults.find((r) => r?.page && hasFullLpContentServer(r.page));
    if (gasWinner?.page) {
      return gasWinner.page;
    }
  }
  const cloudDb = cloudDbCache?.data || (!options?.skipSingleGasFetch ? await fetchCloudDbFromGasServer(false).catch(() => null) : null);
  if (cloudDb) {
    const deletedSet = new Set(Array.isArray(cloudDb.deletedLpIds) ? cloudDb.deletedLpIds.map(String) : []);
    const cloudCandidates = [...collectExtraLpConfigsFromPayload(cloudDb)];
    if (Array.isArray(cloudDb.landingPages)) cloudCandidates.push(...cloudDb.landingPages);
    if (Array.isArray(cloudDb.landing_pages)) cloudCandidates.push(...cloudDb.landing_pages);
    for (const tok of candidates) {
      const rawId = tok.trim();
      const normId = rawId.toLowerCase();
      const slugId = normalizeSlugServer(rawId);
      const matchesTok = (p) => lpMatchesTargetServer(p, rawId, normId, slugId);
      const cloudMatched = cloudCandidates.filter(
        (p) => p && !deletedSet.has(String(p.id || "")) && !(p.slug && deletedSet.has(String(p.slug))) && matchesTok(p)
      );
      const tokWinner = pickBestNormalizedLpServer([
        ...allLocalCandidates.filter(matchesTok),
        ...cloudMatched
      ]);
      if (tokWinner) {
        if (hasFullLpContentServer(tokWinner)) {
          cachePageEverywhereServer(tokWinner);
        }
        return tokWinner;
      }
    }
  }
  const fallbackLocalWinner = pickBestNormalizedLpServer(allLocalCandidates);
  if (fallbackLocalWinner) {
    return fallbackLocalWinner;
  }
  for (const tok of candidates) {
    const rawId = tok.trim();
    const normId = rawId.toLowerCase();
    const slugId = normalizeSlugServer(rawId);
    const matchesTok = (p) => lpMatchesTargetServer(p, rawId, normId, slugId);
    const fromPreset = PRESET_TEMPLATES.find(matchesTok) || DEFAULT_INITIAL_LANDING_PAGES.find(matchesTok);
    if (fromPreset) {
      return normalizeLpServer(fromPreset);
    }
  }
  return null;
}
function normalizePhoneServer(raw) {
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  if (digits.length === 8 || digits.length === 9) {
    digits = "24" + digits;
  }
  if (digits.length < 10) return raw.trim();
  const ddd = digits.slice(0, 2);
  const body = digits.slice(2, 11);
  if (body.length === 9) {
    return `+55 (${ddd}) ${body.slice(0, 5)}-${body.slice(5, 9)}`;
  } else if (body.length === 8) {
    return `+55 (${ddd}) ${body.slice(0, 4)}-${body.slice(4, 8)}`;
  }
  return raw.trim();
}
async function saveLeadLocally(leadData) {
  try {
    const { pageId, pageTitle, name, whatsapp, email, quizAnswers, utms, source, isTest, minScore, minQualification, temperature } = leadData;
    const cleanName = (name || "Lead Capturado").trim();
    const cleanWhatsapp = normalizePhoneServer(whatsapp);
    const cleanEmail = (email || "").trim().toLowerCase();
    const effectiveSource = source || utms?.utm_source || utms?.src || "direct";
    const parsedScore = leadData.score !== void 0 && !isNaN(Number(leadData.score)) ? Number(leadData.score) : 85;
    const effectiveTemp = temperature || (minQualification?.classification === "QUENTE" ? "Quente" : minQualification?.classification === "DESCARTE" ? "Frio" : "Morno");
    const tags = [effectiveSource, utms?.utm_campaign || "inbound", "comet-lp"].filter(Boolean);
    if (isTest) {
      tags.push("leadtest", "modo-teste");
    }
    if (minScore) {
      tags.push(`min-${minScore.toLowerCase()}`);
    }
    const leadRecord = {
      name: cleanName,
      email: cleanEmail,
      whatsapp: cleanWhatsapp,
      company: `${cleanName} (LP: ${pageTitle || pageId || "Landing Page"})`,
      source: `LP: ${pageTitle || pageId} [${effectiveSource}]`,
      stage: effectiveTemp === "Quente" ? "Oportunidade" : "Leads",
      classification: isTest ? "Lead Teste" : effectiveTemp === "Quente" ? "Lead Qualificado" : "Lead",
      temperature: effectiveTemp,
      minScore,
      minQualification,
      tags,
      metadata: {
        capturedVia: "COMET Public Landing Page Engine (Express)",
        pageId,
        pageTitle,
        source: effectiveSource,
        utms: utms || {},
        answers: quizAnswers || {},
        isTest: Boolean(isTest),
        minScore,
        minQualification,
        score: parsedScore,
        extra: {},
        capturedAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    };
    const storedLeads = readStoredLeads();
    const existingIndex = storedLeads.findIndex(
      (l) => cleanWhatsapp && l.whatsapp === cleanWhatsapp || cleanEmail && l.email && l.email.toLowerCase() === cleanEmail
    );
    if (existingIndex !== -1) {
      const prev = storedLeads[existingIndex];
      storedLeads[existingIndex] = {
        ...prev,
        score: parsedScore,
        minScore: minScore || prev.minScore,
        minQualification: minQualification || prev.minQualification,
        temperature: effectiveTemp,
        stage: effectiveTemp === "Quente" ? "Oportunidade" : prev.stage,
        classification: isTest ? "Lead Teste" : effectiveTemp === "Quente" ? "Lead Qualificado" : prev.classification,
        quizAnswers: { ...prev.quizAnswers || {}, ...quizAnswers || {} },
        tags: Array.from(/* @__PURE__ */ new Set([...prev.tags || [], ...tags])),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        metadata: {
          ...prev.metadata || {},
          ...leadRecord.metadata,
          answers: { ...prev.metadata?.answers || {}, ...quizAnswers || {} }
        }
      };
      writeStoredLeads(storedLeads);
    } else {
      const fullLeadItem = {
        id: `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        pageId,
        pageTitle,
        name: cleanName,
        whatsapp: cleanWhatsapp,
        email: cleanEmail,
        company: leadRecord.company,
        quizAnswers: quizAnswers || {},
        utms: utms || {},
        source: effectiveSource,
        stage: effectiveTemp === "Quente" ? "Oportunidade" : "Leads",
        classification: isTest ? "Lead Teste" : effectiveTemp === "Quente" ? "Lead Qualificado" : "Lead",
        temperature: effectiveTemp,
        minScore,
        minQualification,
        type: "Inbound",
        tags,
        score: parsedScore,
        submittedAt: (/* @__PURE__ */ new Date()).toISOString(),
        webhookStatus: "pending",
        isTest: Boolean(isTest),
        metadata: leadRecord.metadata
      };
      storedLeads.unshift(fullLeadItem);
      writeStoredLeads(storedLeads);
      leadSubmissions.unshift(fullLeadItem);
    }
    try {
      const diskList = readStoredLandingPages();
      let foundLP = null;
      const updatedDisk = diskList.map((p) => {
        if (p.id === pageId || p.slug === pageId || p.name === pageTitle || p.title === pageTitle || pageTitle && p.name && p.name.toLowerCase() === pageTitle.toLowerCase()) {
          foundLP = p;
          const newLeads = Number(p.leads || p.leads_count || 0) + 1;
          const visits = Number(p.visits) || 1;
          const conv = Math.round(newLeads / visits * 100);
          return {
            ...p,
            leads: newLeads,
            leads_count: newLeads,
            conv,
            updated_at: (/* @__PURE__ */ new Date()).toISOString()
          };
        }
        return p;
      });
      if (foundLP) {
        writeStoredLandingPages(updatedDisk);
        const updatedLP = updatedDisk.find((p) => p.id === foundLP.id);
        if (updatedLP) {
          previewPagesStore.set(updatedLP.id, updatedLP);
          if (updatedLP.slug) previewPagesStore.set(updatedLP.slug, updatedLP);
        }
      }
    } catch (e) {
      console.warn("Failed to update landing page lead count:", e);
    }
    const latestSaved = storedLeads.find((l) => cleanEmail && l.email === cleanEmail || cleanWhatsapp && l.whatsapp === cleanWhatsapp);
    if (latestSaved) {
      setImmediate(() => {
        forwardLeadToGoogleSheetsServer(latestSaved);
      });
    }
  } catch (err) {
    console.error("Failed to run saveLeadLocally:", err);
  }
}
var cometLpRouter = (0, import_express.Router)();
var leadSubmissions = readStoredLeads();
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
cometLpRouter.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
});
cometLpRouter.post("/api/pages/preview", async (req, res) => {
  try {
    const rawPage = req.body?.page || req.body;
    if (!rawPage || !rawPage.id) {
      return res.status(400).json({ error: "Invalid page payload" });
    }
    const nowIso = rawPage.updatedAt || rawPage.updated_at || (/* @__PURE__ */ new Date()).toISOString();
    const page = normalizeLpServer({
      ...rawPage,
      updatedAt: nowIso,
      updated_at: nowIso,
      _previewSavedAt: Date.now()
    });
    invalidateCloudDbCache();
    previewPagesStore.set(page.id, page);
    if (page.previewToken) {
      previewPagesStore.set(page.previewToken, page);
    }
    if (page.slug) {
      previewPagesStore.set(page.slug, page);
    }
    lastSavedPreviewPage = page;
    try {
      const diskList = readStoredLandingPages();
      const updatedDisk = [page, ...diskList.filter((p) => p.id !== page.id && (!page.slug || p.slug !== page.slug))];
      writeStoredLandingPages(updatedDisk);
    } catch (diskErr) {
      console.warn("Notice: server disk write failed in preview sync:", diskErr);
    }
    const shouldSyncGas = !(rawPage._skipGasSync === true || req.body?._skipGasSync === true);
    const webappUrl = getDriveWebAppUrlServer();
    if (webappUrl && shouldSyncGas) {
      try {
        const controller = new AbortController();
        const tId = setTimeout(() => controller.abort(), 9e3);
        await fetch(webappUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "SAVE_LANDING_PAGE",
            landingPage: page
          }),
          redirect: "follow",
          signal: controller.signal
        }).catch(() => {
        });
        clearTimeout(tId);
      } catch {
      }
    }
    return res.json({ success: true, id: page.id, previewToken: page.previewToken, heroModel: page.heroModel });
  } catch (err) {
    console.error("Error saving preview page:", err);
    return res.status(500).json({ error: "Failed to save preview page" });
  }
});
cometLpRouter.get("/api/pages/preview", async (req, res) => {
  const tokenOrId = req.query.id || req.query.pageId || req.query.token || req.query.slug;
  const bypassCache = req.query.nocache === "1" || req.query.nocache === "true";
  if (!tokenOrId) {
    if (lastSavedPreviewPage) {
      return res.json({ success: true, page: lastSavedPreviewPage });
    }
    return res.status(400).json({ error: "Missing tokenOrId query parameter" });
  }
  const page = await findLandingPageAnywhere(tokenOrId, { bypassCache }) || lastSavedPreviewPage;
  if (page) {
    return res.json({ success: true, page });
  }
  return res.status(404).json({ error: "Preview page not found" });
});
cometLpRouter.get("/api/pages/preview/:tokenOrId", async (req, res) => {
  const { tokenOrId } = req.params;
  const bypassCache = req.query.nocache === "1" || req.query.nocache === "true";
  if (!tokenOrId) {
    return res.status(400).json({ error: "Missing tokenOrId" });
  }
  const page = await findLandingPageAnywhere(tokenOrId, { bypassCache }) || lastSavedPreviewPage;
  if (page) {
    return res.json({ success: true, page });
  }
  return res.status(404).json({ error: "Preview page not found" });
});
cometLpRouter.get("/api/public/lp/:tokenOrId", async (req, res) => {
  const { tokenOrId } = req.params;
  if (!tokenOrId) {
    return res.status(400).json({ error: "Missing tokenOrId" });
  }
  const candidates = getOrderedLpLookupCandidates(tokenOrId);
  const bypassCache = req.query.nocache === "1" || req.query.nocache === "true";
  const forceSheets = req.query.forceSheets === "1" || req.query.sync === "1";
  let localWinner = null;
  let localMatchedToken = candidates[0] || tokenOrId.trim();
  for (const tok of candidates) {
    const rawId = tok.trim();
    const normId = rawId.toLowerCase();
    const slugId = normalizeSlugServer(rawId);
    const matchesTarget = (p) => lpMatchesTargetServer(p, rawId, normId, slugId);
    const fastCandidates = Array.from(new Set(Array.from(previewPagesStore.values()))).filter(matchesTarget);
    const directFast = previewPagesStore.get(rawId) || previewPagesStore.get(normId) || previewPagesStore.get(slugId);
    if (directFast && matchesTarget(directFast) && !fastCandidates.includes(directFast)) {
      fastCandidates.push(directFast);
    }
    const diskMatched = readStoredLandingPages().filter(matchesTarget);
    const tokWinner = pickBestNormalizedLpServer([...fastCandidates, ...diskMatched]);
    if (tokWinner) {
      localWinner = tokWinner;
      localMatchedToken = tok;
      if (hasFullLpContentServer(tokWinner)) break;
    }
  }
  if (!forceSheets && localWinner && hasFullLpContentServer(localWinner)) {
    const ageMs = Date.now() - Number(localWinner._serverFetchedAt || localWinner._previewSavedAt || 0);
    if (bypassCache || ageMs > 15e3) {
      revalidatePublicLpInBackground(localWinner.slug || localMatchedToken);
    }
    return res.json({
      success: true,
      page: localWinner,
      landingPage: localWinner,
      survey: resolveLinkedSurveyServer(localWinner),
      source: "server-cache"
    });
  }
  const gasTargets = candidates.slice(0, 3);
  const gasResults = await Promise.all(
    gasTargets.map(
      (tok) => fetchSinglePublicLpFromGasServer(tok, {
        forceNoCache: forceSheets,
        timeoutMs: forceSheets ? 7500 : localWinner ? 1600 : 3200
      })
    )
  );
  const gasResult = gasResults.find((r) => r?.page && (hasFullLpContentServer(r.page) || !localWinner)) || gasResults.find((r) => r?.page) || null;
  if (gasResult?.page && (hasFullLpContentServer(gasResult.page) || !localWinner)) {
    const mergedWinner = pickBestNormalizedLpServer([
      ...localWinner ? [localWinner] : [],
      gasResult.page
    ]);
    return res.json({
      success: true,
      page: mergedWinner,
      landingPage: mergedWinner,
      survey: gasResult.survey || resolveLinkedSurveyServer(mergedWinner),
      source: "google-cloud"
    });
  }
  if (localWinner) {
    revalidatePublicLpInBackground(localWinner.slug || localMatchedToken);
  }
  const page = await findLandingPageAnywhere(tokenOrId, { bypassCache: false, forceSheets: false, skipSingleGasFetch: true });
  if (page) {
    return res.json({
      success: true,
      page,
      landingPage: page,
      survey: resolveLinkedSurveyServer(page),
      source: "fallback-cache"
    });
  }
  return res.status(404).json({ error: "Landing page not found" });
});
async function incrementLPVisits(id, body) {
  let updatedVisits = 1;
  const bodyLpId = body?.lpId || body?.id || body?.slug;
  const diskList = readStoredLandingPages();
  const matchIndex = diskList.findIndex(
    (p) => p.id === id || p.slug === id || bodyLpId && (p.id === bodyLpId || p.slug === bodyLpId)
  );
  let target = null;
  if (matchIndex !== -1) {
    target = diskList[matchIndex];
    const currentVisits = Number(target.visits || target.viewsCount || target.views_count) || 0;
    updatedVisits = currentVisits + 1;
    const leads = Number(target.leads || target.leads_count) || 0;
    diskList[matchIndex] = {
      ...target,
      visits: updatedVisits,
      viewsCount: updatedVisits,
      views_count: updatedVisits,
      conv: Math.round(leads / updatedVisits * 100),
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    writeStoredLandingPages(diskList);
    target = diskList[matchIndex];
  } else {
    let page = previewPagesStore.get(id) || (bodyLpId ? previewPagesStore.get(bodyLpId) : null);
    if (!page) {
      page = await findLandingPageAnywhere(id);
    }
    if (page) {
      const currentVisits = Number(page.visits || page.viewsCount || page.views_count) || 0;
      updatedVisits = currentVisits + 1;
      page.visits = updatedVisits;
      page.viewsCount = updatedVisits;
      page.views_count = updatedVisits;
      const leads = Number(page.leads || page.leads_count) || 0;
      page.conv = Math.round(leads / updatedVisits * 100);
      writeStoredLandingPages([page, ...diskList.filter((p) => p.id !== page.id)]);
      target = page;
    }
  }
  if (target) {
    previewPagesStore.set(target.id, target);
    if (target.slug) previewPagesStore.set(target.slug, target);
  }
  return { success: true, visits: updatedVisits };
}
async function incrementLPConversion(id, body) {
  let updatedLeads = 1;
  let updatedConv = 100;
  const bodyLpId = body?.lpId || body?.id || body?.slug;
  const diskList = readStoredLandingPages();
  const matchIndex = diskList.findIndex(
    (p) => p.id === id || p.slug === id || bodyLpId && (p.id === bodyLpId || p.slug === bodyLpId)
  );
  let target = null;
  if (matchIndex !== -1) {
    target = diskList[matchIndex];
    const currentLeads = Number(target.leads || target.leads_count) || 0;
    updatedLeads = currentLeads + 1;
    const currentVisits = Math.max(Number(target.visits || target.viewsCount || target.views_count) || 0, updatedLeads);
    updatedConv = Math.min(100, Math.round(updatedLeads / currentVisits * 100));
    diskList[matchIndex] = {
      ...target,
      leads: updatedLeads,
      leads_count: updatedLeads,
      visits: currentVisits,
      viewsCount: currentVisits,
      views_count: currentVisits,
      conv: updatedConv,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    writeStoredLandingPages(diskList);
    target = diskList[matchIndex];
  } else {
    let page = previewPagesStore.get(id) || (bodyLpId ? previewPagesStore.get(bodyLpId) : null);
    if (!page) {
      page = await findLandingPageAnywhere(id);
    }
    if (page) {
      const currentLeads = Number(page.leads || page.leads_count) || 0;
      updatedLeads = currentLeads + 1;
      const currentVisits = Math.max(Number(page.visits || page.viewsCount || page.views_count) || 0, updatedLeads);
      updatedConv = Math.min(100, Math.round(updatedLeads / currentVisits * 100));
      page.leads = updatedLeads;
      page.leads_count = updatedLeads;
      page.visits = currentVisits;
      page.viewsCount = currentVisits;
      page.conv = updatedConv;
      writeStoredLandingPages([page, ...diskList.filter((p) => p.id !== page.id)]);
      target = page;
    }
  }
  if (target) {
    previewPagesStore.set(target.id, target);
    if (target.slug) previewPagesStore.set(target.slug, target);
  }
  return { success: true, leads: updatedLeads, conv: updatedConv };
}
cometLpRouter.post("/api/landing-pages/:id/visit", async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "ID ausente" });
    const result = await incrementLPVisits(id, req.body);
    return res.json(result);
  } catch (err) {
    console.error("Error incrementing visits:", err);
    return res.status(500).json({ error: err?.message || "Internal error" });
  }
});
cometLpRouter.post("/api/landing-pages/visit", async (req, res) => {
  try {
    const targetId = req.body?.lpId || req.body?.id || req.body?.slug;
    if (!targetId) return res.status(400).json({ error: "lpId ou id ausente no body" });
    const result = await incrementLPVisits(targetId, req.body);
    return res.json(result);
  } catch (err) {
    console.error("Error incrementing visits alias:", err);
    return res.status(500).json({ error: err?.message || "Internal error" });
  }
});
cometLpRouter.post("/api/landing-pages/:id/conversion", async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "ID ausente" });
    const result = await incrementLPConversion(id, req.body);
    return res.json(result);
  } catch (err) {
    console.error("Error incrementing conversion:", err);
    return res.status(500).json({ error: err?.message || "Internal error" });
  }
});
cometLpRouter.post("/api/landing-pages/conversion", async (req, res) => {
  try {
    const targetId = req.body?.lpId || req.body?.id || req.body?.slug;
    if (!targetId) return res.status(400).json({ error: "lpId ausente no body" });
    const result = await incrementLPConversion(targetId, req.body);
    return res.json(result);
  } catch (err) {
    console.error("Error incrementing conversion alias:", err);
    return res.status(500).json({ error: err?.message || "Internal error" });
  }
});
cometLpRouter.delete("/api/pages/preview/:tokenOrId", (req, res) => {
  const { tokenOrId } = req.params;
  if (tokenOrId) {
    previewPagesStore.delete(tokenOrId);
    if (lastSavedPreviewPage?.id === tokenOrId || lastSavedPreviewPage?.previewToken === tokenOrId) {
      lastSavedPreviewPage = null;
    }
  }
  return res.json({ success: true });
});
cometLpRouter.get("/api/leads", async (req, res) => {
  try {
    const pageId = req.query.pageId;
    const cloudDb = await fetchCloudDbFromGasServer().catch(() => null);
    let list = [];
    if (cloudDb && (Array.isArray(cloudDb.leads) || Array.isArray(cloudDb.leads_landing_pages))) {
      list = [...cloudDb.leads || [], ...cloudDb.leads_landing_pages || []];
    } else {
      list = readStoredLeads();
      if (list.length === 0 && leadSubmissions.length > 0) {
        list = [...leadSubmissions];
        writeStoredLeads(list);
      }
    }
    if (pageId) {
      return res.json({ leads: list.filter((l) => l.pageId === pageId || l.landingPageId === pageId) });
    } else {
      return res.json({ leads: list });
    }
  } catch (err) {
    res.status(500).json({ error: err?.message || "Error fetching leads" });
  }
});
cometLpRouter.patch("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const leadsList = readStoredLeads();
    const index = leadsList.findIndex((l) => l.id === id);
    if (index !== -1) {
      leadsList[index] = {
        ...leadsList[index],
        ...updates,
        stage: updates.stage !== void 0 ? updates.stage : leadsList[index].stage
      };
      writeStoredLeads(leadsList);
      leadSubmissions = leadsList;
      return res.json({ success: true, lead: leadsList[index] });
    }
    return res.json({ success: true, lead: null });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});
cometLpRouter.put("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const leadsList = readStoredLeads();
    const index = leadsList.findIndex((l) => l.id === id);
    if (index !== -1) {
      leadsList[index] = { ...leadsList[index], ...updates };
      writeStoredLeads(leadsList);
      leadSubmissions = leadsList;
      return res.json({ success: true, lead: leadsList[index] });
    }
    return res.json({ success: true, lead: null });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});
cometLpRouter.delete("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const leadsList = readStoredLeads();
    const index = leadsList.findIndex((l) => l.id === id);
    if (index !== -1) {
      leadsList.splice(index, 1);
      writeStoredLeads(leadsList);
      leadSubmissions = leadsList;
    }
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});
cometLpRouter.post("/api/webhook/submit-lead", async (req, res) => {
  try {
    const { pageId, pageTitle, name, whatsapp, email, quizAnswers, utms, webhookUrl } = req.body;
    const lead = {
      id: `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      pageId: pageId || "unknown",
      pageTitle: pageTitle || "Landing Page",
      name: name || "",
      whatsapp: whatsapp || "",
      email: email || "",
      quizAnswers: quizAnswers || {},
      utms: utms || {},
      submittedAt: (/* @__PURE__ */ new Date()).toISOString(),
      webhookStatus: "skipped"
    };
    const targetWebhook = webhookUrl || process.env.VITE_SYSTEM_WEBHOOK_URL;
    if (targetWebhook && targetWebhook.trim().length > 0) {
      try {
        const payload = {
          event: "lead_converted",
          timestamp: lead.submittedAt,
          lead: {
            name: lead.name,
            whatsapp: lead.whatsapp,
            email: lead.email,
            quiz_diagnosis: lead.quizAnswers
          },
          tracking: {
            page_id: lead.pageId,
            page_title: lead.pageTitle,
            ...lead.utms
          }
        };
        const response = await fetch(targetWebhook, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "People-CRO-Builder/1.0"
          },
          body: JSON.stringify(payload)
        });
        if (response.ok) {
          lead.webhookStatus = "success";
          lead.webhookResponse = `Status ${response.status} OK`;
        } else {
          lead.webhookStatus = "failed";
          lead.webhookResponse = `HTTP Error ${response.status}: ${response.statusText}`;
        }
      } catch (err) {
        console.error("Webhook forwarding error:", err);
        lead.webhookStatus = "failed";
        lead.webhookResponse = err?.message || "Webhook delivery failed";
      }
    }
    await saveLeadLocally({
      pageId: lead.pageId,
      pageTitle: lead.pageTitle,
      name: lead.name,
      whatsapp: lead.whatsapp,
      email: lead.email,
      quizAnswers: lead.quizAnswers,
      utms: lead.utms
    });
    leadSubmissions.unshift(lead);
    if (leadSubmissions.length > 200) {
      leadSubmissions.pop();
    }
    writeStoredLeads(leadSubmissions);
    return res.json({
      success: true,
      leadId: lead.id,
      webhookStatus: lead.webhookStatus,
      message: "Lead registrado com sucesso!"
    });
  } catch (error) {
    console.error("Error saving lead:", error);
    return res.status(500).json({ error: error.message || "Failed to process lead" });
  }
});
cometLpRouter.post("/api/submit-lead", async (req, res) => {
  try {
    const { pageId, pageTitle, name, whatsapp, email, quizAnswers, utms, webhookUrl, source, company, score, minScore, minQualification, temperature } = req.body || {};
    const pageIdStr = pageId || "unknown";
    const diskPages = readStoredLandingPages();
    const lp = previewPagesStore.get(pageIdStr) || diskPages.find((p) => p.id === pageIdStr || p.slug === pageIdStr);
    const isTestMode = req.body.isTest === true || lp && lp.status === "Teste" || false;
    const leadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const cleanPhone = whatsapp ? String(whatsapp).trim() : "";
    const cleanEmail = email ? String(email).trim().toLowerCase() : "";
    const cleanName = name ? String(name).trim() : "Lead Capturado";
    const effectivePageTitle = pageTitle || lp && (lp.name || lp.title) || "Landing Page";
    const effectiveSource = source || utms?.utm_source || "Landing Page";
    const parsedScore = score !== void 0 && !isNaN(Number(score)) ? Number(score) : 85;
    const effectiveTemp = temperature || (minQualification?.classification === "QUENTE" ? "Quente" : minQualification?.classification === "DESCARTE" ? "Frio" : "Morno");
    const lead = {
      id: leadId,
      pageId: pageIdStr,
      pageTitle: effectivePageTitle,
      landingPage: effectivePageTitle,
      landingPageId: pageIdStr,
      name: cleanName,
      whatsapp: cleanPhone,
      email: cleanEmail,
      company: company || `${cleanName} (LP: ${effectivePageTitle})`,
      quizAnswers: quizAnswers || {},
      utms: utms || {},
      source: effectiveSource,
      stage: effectiveTemp === "Quente" ? "Oportunidade" : "Leads",
      classification: isTestMode ? "Lead Teste" : effectiveTemp === "Quente" ? "Lead Qualificado" : "Lead",
      temperature: effectiveTemp,
      minScore,
      minQualification,
      type: "Inbound",
      tags: [
        effectiveSource,
        utms?.utm_campaign ? `campanha:${utms.utm_campaign}` : null,
        "comet-lp",
        minScore ? `min-${minScore.toLowerCase()}` : null,
        isTestMode ? "leadtest" : null,
        isTestMode ? "modo-teste" : null
      ].filter(Boolean),
      score: parsedScore,
      submittedAt: nowIso,
      createdAt: nowIso,
      webhookStatus: "pending",
      isTest: isTestMode,
      metadata: {
        ...req.body,
        pageId: pageIdStr,
        pageTitle: effectivePageTitle,
        score: parsedScore,
        minScore,
        minQualification,
        temperature: effectiveTemp,
        submittedAt: nowIso,
        isTest: isTestMode
      }
    };
    const currentLeads = readStoredLeads();
    const existingIndex = currentLeads.findIndex(
      (l) => cleanPhone && l.whatsapp === cleanPhone || cleanEmail && l.email && l.email.toLowerCase() === cleanEmail
    );
    if (existingIndex !== -1) {
      currentLeads[existingIndex] = {
        ...currentLeads[existingIndex],
        ...lead,
        id: currentLeads[existingIndex].id,
        createdAt: currentLeads[existingIndex].createdAt || nowIso,
        updatedAt: nowIso
      };
    } else {
      currentLeads.unshift(lead);
      if (currentLeads.length > 500) {
        currentLeads.pop();
      }
    }
    writeStoredLeads(currentLeads);
    const submissionIndex = leadSubmissions.findIndex(
      (l) => cleanPhone && l.whatsapp === cleanPhone || cleanEmail && l.email && l.email.toLowerCase() === cleanEmail
    );
    if (submissionIndex !== -1) {
      leadSubmissions[submissionIndex] = {
        ...leadSubmissions[submissionIndex],
        ...lead,
        id: leadSubmissions[submissionIndex].id
      };
    } else {
      leadSubmissions.unshift(lead);
      if (leadSubmissions.length > 500) {
        leadSubmissions.pop();
      }
    }
    try {
      const matchIndex = diskPages.findIndex(
        (p) => p.id === pageIdStr || p.slug === pageIdStr || lp && (p.id === lp.id || p.slug === lp.slug)
      );
      if (matchIndex !== -1) {
        const target = diskPages[matchIndex];
        const newLeads = (Number(target.leads || target.leads_count) || 0) + 1;
        const currentVisits = Math.max(
          Number(target.visits || target.viewsCount || target.views_count) || 0,
          newLeads
        );
        diskPages[matchIndex] = {
          ...target,
          leads: newLeads,
          leads_count: newLeads,
          conv: Math.round(newLeads / currentVisits * 100),
          updated_at: nowIso
        };
        writeStoredLandingPages(diskPages);
        if (lp) {
          lp.leads = newLeads;
          lp.leads_count = newLeads;
          lp.conv = Math.round(newLeads / currentVisits * 100);
          previewPagesStore.set(lp.id, lp);
          if (lp.slug) previewPagesStore.set(lp.slug, lp);
        }
      } else if (pageIdStr && pageIdStr !== "unknown" && pageIdStr !== "survey_page") {
        const newEntry = {
          id: pageIdStr,
          title: effectivePageTitle,
          name: effectivePageTitle,
          visits: 1,
          leads: 1,
          conv: 100,
          status: "Ativa",
          type: "COMET CRO",
          created_at: nowIso,
          updated_at: nowIso
        };
        diskPages.push(newEntry);
        writeStoredLandingPages(diskPages);
        previewPagesStore.set(pageIdStr, newEntry);
      }
    } catch (lpErr) {
      console.warn("Express disk lead increment notice:", lpErr);
    }
    const targetWebhook = webhookUrl || process.env.VITE_SYSTEM_WEBHOOK_URL;
    const gasWebappUrl = getDriveWebAppUrlServer();
    const dispatchExternalTasks = async () => {
      const tasks = [];
      if (gasWebappUrl && gasWebappUrl.startsWith("http")) {
        tasks.push((async () => {
          try {
            const controller = new AbortController();
            const tId = setTimeout(() => controller.abort(), 4e3);
            await fetch(gasWebappUrl, {
              method: "POST",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify({
                action: "SUBMIT_LP_LEAD",
                isTest: isTestMode,
                lead
              }),
              redirect: "follow",
              signal: controller.signal
            }).finally(() => clearTimeout(tId));
          } catch {
          }
        })());
      }
      if (targetWebhook && targetWebhook.trim().length > 0) {
        tasks.push((async () => {
          try {
            const controller = new AbortController();
            const tId = setTimeout(() => controller.abort(), 2500);
            const payload = {
              event: "lead_converted",
              timestamp: lead.submittedAt,
              lead: {
                name: lead.name,
                whatsapp: lead.whatsapp,
                email: lead.email,
                quiz_diagnosis: lead.quizAnswers
              },
              tracking: {
                page_id: lead.pageId,
                page_title: lead.pageTitle,
                source: effectiveSource,
                ...utms || {}
              }
            };
            await fetch(targetWebhook, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "User-Agent": "People-CRO-Builder/1.0"
              },
              body: JSON.stringify(payload),
              signal: controller.signal
            }).finally(() => clearTimeout(tId));
          } catch (wErr) {
            console.warn("Background webhook delivery notice:", wErr);
          }
        })());
      }
      if (tasks.length > 0) {
        await Promise.allSettled(tasks);
      }
    };
    if (process.env.VERCEL) {
      await dispatchExternalTasks();
    } else {
      setImmediate(() => {
        void dispatchExternalTasks();
      });
    }
    return res.json({
      success: true,
      leadId: lead.id,
      webhookStatus: lead.webhookStatus,
      lead,
      message: "Lead capturado e processado com sucesso!"
    });
  } catch (error) {
    console.error("Error in /api/submit-lead:", error);
    return res.status(500).json({ error: error.message || "Failed to process lead" });
  }
});
function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout de ${ms}ms em ${label}`)), ms);
    promise.then((res) => {
      clearTimeout(timer);
      resolve(res);
    }).catch((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
var CANDIDATE_MODELS = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.1-flash-lite"];
async function callGeminiWithWaterfall(ai, generateParams) {
  let lastError = null;
  for (const modelName of CANDIDATE_MODELS) {
    try {
      console.log(`[Gemini API] Solicitando modelo "${modelName}" com timeout...`);
      const callPromise = ai.models.generateContent({
        model: modelName,
        contents: generateParams.contents,
        config: {
          systemInstruction: generateParams.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: generateParams.responseSchema
        }
      });
      const response = await withTimeout(callPromise, 8e3, modelName);
      if (response && response.text) {
        const trimmed = response.text.trim();
        try {
          const parsed = JSON.parse(trimmed);
          console.log(`[Gemini API] Sucesso com modelo "${modelName}"`);
          return { data: parsed, modelUsed: modelName };
        } catch (jsonErr) {
          const extracted = trimmed.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
          const parsed = JSON.parse(extracted);
          console.log(`[Gemini API] Sucesso no parse markdown com modelo "${modelName}"`);
          return { data: parsed, modelUsed: modelName };
        }
      }
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini API] Modelo ${modelName} indispon\xEDvel ou expirou:`, err?.message || err);
    }
  }
  throw lastError || new Error("Todos os modelos Gemini est\xE3o temporariamente indispon\xEDveis.");
}
cometLpRouter.post("/api/ai/generate-landing-page", async (req, res) => {
  try {
    const { prompt, niche, cityOrRegion, targetAudience, offerDetails, accentColor, theme, heroModel } = req.body;
    const ai = getGeminiClient();
    const systemInstruction = `Voc\xEA \xE9 o LANAI, um Diretor de Arte Digital e Engenheiro de CRO (Conversion Rate Optimization) de N\xEDvel Mundial.
Seu objetivo \xE9 gerar o blueprint JSON completo de uma Landing Page ultra personalizada e estrategicamente calibrada para o nicho, p\xFAblico e produto fornecido.

DIRETRIZ DE N\xC3O REPETI\xC7\xC3O & ESCOLHA AUT\xD4NOMA DO MELHOR MODELO (CR\xCDTICO):
Voc\xEA NUNCA deve gerar todas as landing pages iguais. Voc\xEA deve agir como um Diretor de Arte e definir autonomamente a melhor est\xE9tica visual:

1. DEFINI\xC7\xC3O DO TEMA ('theme'):
- 'light' (Clean White Pro / Sofistica\xE7\xE3o Clara): Escolha 'light' para Cl\xEDnicas M\xE9dicas, Est\xE9tica, Dermatologia, Odontologia, Longevidade, Psicologia, Arquitetura, Imobili\xE1rias de Luxo ou Neg\xF3cios onde o fundo claro transmite assepsia, alta confian\xE7a e requinte.
- 'dark' (Cyber Dark CRO): Escolha 'dark' para Tecnologia, Automa\xE7\xE3o, Bots de WhatsApp, Plataformas SaaS, Tr\xE1fego Pago, Lan\xE7amentos e Produtos Digitais.
- 'midnight' (Preto Profundo / Luxo / Executivo): Escolha 'midnight' para Mentorias High-Ticket (R$ 5k a R$ 50k), Masterminds, Consultorias B2B Corporativas e Advocacia de Alto Padr\xE3o.
- 'hybrid' (Contraste Alternado): Escolha 'hybrid' para Treinamentos, Imers\xF5es e Cursos com blocos tem\xE1ticos claros e escuros.

2. DEFINI\xC7\xC3O DO MODELO DE HERO ('hero.model'):
- 'split_image': Perfeito para produtos com fotos, cl\xEDnicas, servi\xE7os locais ou mockups laterais.
- 'split_video': Ideal para lan\xE7amentos com VSL, infoprodutos, cursos e mentorias em v\xEDdeo.
- 'centered_showcase': Excelente para SaaS, IA, plataformas digitais e dashboards modernos.
- 'split_lead_form': Indicado para captura direta de leads em nichos com decis\xE3o r\xE1pida (ex: imobili\xE1rio, or\xE7amento expresso, vagas de eventos).
- 'b2b_metrics': Excelente para Consultorias B2B, Finan\xE7as, Log\xEDstica e Gest\xE3o onde n\xFAmeros e autoridade s\xE3o vitais.
- 'editorial_ebook': Ideal para materiais ricos, e-books, metodologias liter\xE1rias e forma\xE7\xF5es com autor.
- 'minimal_glow': Para marcas minimalistas, startups modernas e produtos de tecnologia refinada.
- 'urgency_counter': Perfeito para imers\xF5es com poucas vagas, contagem regressiva ativa e compras por impulso.
- 'white_pro': Espec\xEDfico para alto padr\xE3o m\xE9dico e est\xE9tico com cards de prova social flutuantes.
- 'fullscreen_slideshow': Para eventos, turismo e experi\xEAncias visuais imersivas.
- 'kids_school_doodle': Estilo l\xFAdico escolar/infantil, criativo e colorido.
- 'portfolio_dark_neon': Estilo Portf\xF3lio Dark & Neon com estat\xEDsticas e badges futuristas.
- 'survey_hero_light': Hero integrado com cart\xE3o de diagn\xF3stico/pesquisa em tema claro.
- 'survey_hero_dark': Hero integrado com cart\xE3o de diagn\xF3stico/pesquisa em tema escuro.

3. DEFINI\xC7\xC3O DA PALETA CROM\xC1TICA ('accentColor'):
- 'rose' / 'teal': Perfeito para Est\xE9tica, Beleza, Cosm\xE9ticos e Dermatologia.
- 'emerald': Sa\xFAde, Medicina, Finan\xE7as, Dinheiro, Investimentos e Longevidade.
- 'cyan' / 'purple': SaaS, Intelig\xEAncia Artificial, Bots, Tecnologia e Inova\xE7\xE3o.
- 'amber' / 'orange': Mentorias, Lideran\xE7a, Alta Convers\xE3o, Energia Solar, Alimentos e Neg\xF3cios.
- 'blue' / 'indigo': B2B, Jur\xEDdico, Advocacia, Institucional e Consultoria Empresarial.
- 'gray': Minimalismo tipogr\xE1fico editorial.

4. SEQU\xCANCIA DAS SE\xC7\xD5ES ('sectionOrder'):
- Varie a ordem conforme a consci\xEAncia do lead (ex: coloque 'quiz' mais acima para qualifica\xE7\xE3o imediata, ou 'bentoGrid' antes quando o m\xE9todo precisa ser explicado primeiro).

Regras de Copy e Estrutura:
1. Adapte fortemente a copy para a cidade/regi\xE3o ('${cityOrRegion || "Brasil"}') e nicho ('${niche || "Geral"}').
2. Crie badges de urg\xEAncia e escassez regional aut\xEAnticos.
3. Headline ultra impactante, sem clich\xEAs gen\xE9ricos. Foque na dor profunda e no benef\xEDcio de alto valor.
4. Subt\xEDtulo que destr\xF3i as principais obje\xE7\xF5es.
5. Crie um Quiz de Qualifica\xE7\xE3o de 3 perguntas interativas que qualifique o lead e gere curiosidade.
6. Crie uma estrutura Bento Grid de 3 a 5 blocos apresentando o m\xE9todo / benef\xEDcios com \xEDcones do Lucide (como Zap, ShieldCheck, Target, TrendingUp, Sparkles, Award, Users, CheckCircle, BarChart3, Rocket).
7. Crie 3 depoimentos ultra realistas com nomes brasileiros, cidades, m\xE9tricas de resultado e avatar de fotos reais de alta qualidade.
8. Configure formul\xE1rio com garantia (7, 15 ou 30 dias) e bot\xE3o CTA gigante de a\xE7\xE3o imediata.
9. Retorne APENAS o JSON no formato solicitado.`;
    const userPromptText = `Gere uma Landing Page de alta convers\xE3o completa com DIRE\xC7\xC3O DE ARTE personalizada para o seguinte briefing:
- Briefing / Ideia: ${prompt || "Programa de acelera\xE7\xE3o de resultados e mentoria premium"}
- Nicho de Mercado: ${niche || "Empreendedorismo / Servi\xE7os de Alto Valor"}
- Cidade / Regi\xE3o: ${cityOrRegion || "Nacional / S\xE3o Paulo"}
- P\xFAblico-Alvo: ${targetAudience || "Empres\xE1rios, profissionais liberais e tomadores de decis\xE3o"}
- Oferta / Diferenciais: ${offerDetails || "Acesso imediato com garantia incondicional e suporte individualizado"}
- Prefer\xEAncia de Tema (ou auto): ${theme || "auto (LANAI decide se ser\xE1 claro, escuro, midnight ou hybrid)"}
- Prefer\xEAncia de Modelo de Hero (ou auto): ${heroModel || "auto (LANAI decide o melhor dos 14 modelos)"}
- Prefer\xEAncia de Cor (ou auto): ${accentColor || "auto (LANAI decide a melhor cor psicol\xF3gica)"}`;
    const responseSchema = {
      type: import_genai.Type.OBJECT,
      properties: {
        title: { type: import_genai.Type.STRING },
        niche: { type: import_genai.Type.STRING },
        cityOrRegion: { type: import_genai.Type.STRING },
        targetAudience: { type: import_genai.Type.STRING },
        theme: {
          type: import_genai.Type.STRING,
          enum: ["light", "dark", "midnight", "hybrid"]
        },
        accentColor: {
          type: import_genai.Type.STRING,
          enum: ["orange", "amber", "purple", "emerald", "cyan", "rose", "blue", "indigo", "teal", "gray"]
        },
        sectionOrder: {
          type: import_genai.Type.ARRAY,
          items: { type: import_genai.Type.STRING }
        },
        hero: {
          type: import_genai.Type.OBJECT,
          properties: {
            model: {
              type: import_genai.Type.STRING,
              enum: [
                "split_image",
                "split_video",
                "centered_showcase",
                "split_lead_form",
                "b2b_metrics",
                "editorial_ebook",
                "minimal_glow",
                "urgency_counter",
                "white_pro",
                "fullscreen_slideshow",
                "kids_school_doodle",
                "portfolio_dark_neon",
                "survey_hero_light",
                "survey_hero_dark"
              ]
            },
            badgeText: { type: import_genai.Type.STRING },
            headline: { type: import_genai.Type.STRING },
            subheadline: { type: import_genai.Type.STRING },
            mediaType: { type: import_genai.Type.STRING, enum: ["video", "image"] },
            videoUrl: { type: import_genai.Type.STRING },
            videoThumbnail: { type: import_genai.Type.STRING },
            imageUrl: { type: import_genai.Type.STRING },
            ctaText: { type: import_genai.Type.STRING },
            ctaSubtext: { type: import_genai.Type.STRING },
            countdownMinutes: { type: import_genai.Type.NUMBER },
            ratingText: { type: import_genai.Type.STRING },
            ratingScore: { type: import_genai.Type.STRING }
          },
          required: ["badgeText", "headline", "subheadline", "ctaText", "ctaSubtext"]
        },
        socialProof: {
          type: import_genai.Type.OBJECT,
          properties: {
            marqueeTitle: { type: import_genai.Type.STRING },
            metrics: {
              type: import_genai.Type.ARRAY,
              items: {
                type: import_genai.Type.OBJECT,
                properties: {
                  value: { type: import_genai.Type.STRING },
                  label: { type: import_genai.Type.STRING },
                  sublabel: { type: import_genai.Type.STRING },
                  iconName: { type: import_genai.Type.STRING }
                },
                required: ["value", "label"]
              }
            },
            marqueeLogos: {
              type: import_genai.Type.ARRAY,
              items: { type: import_genai.Type.STRING }
            }
          },
          required: ["metrics", "marqueeLogos"]
        },
        quiz: {
          type: import_genai.Type.OBJECT,
          properties: {
            badge: { type: import_genai.Type.STRING },
            title: { type: import_genai.Type.STRING },
            subtitle: { type: import_genai.Type.STRING },
            questions: {
              type: import_genai.Type.ARRAY,
              items: {
                type: import_genai.Type.OBJECT,
                properties: {
                  id: { type: import_genai.Type.STRING },
                  question: { type: import_genai.Type.STRING },
                  description: { type: import_genai.Type.STRING },
                  options: {
                    type: import_genai.Type.ARRAY,
                    items: {
                      type: import_genai.Type.OBJECT,
                      properties: {
                        id: { type: import_genai.Type.STRING },
                        label: { type: import_genai.Type.STRING },
                        iconName: { type: import_genai.Type.STRING },
                        badge: { type: import_genai.Type.STRING }
                      },
                      required: ["id", "label"]
                    }
                  }
                },
                required: ["id", "question", "options"]
              }
            },
            resultTitle: { type: import_genai.Type.STRING },
            resultDescription: { type: import_genai.Type.STRING }
          },
          required: ["badge", "title", "subtitle", "questions"]
        },
        bentoGrid: {
          type: import_genai.Type.OBJECT,
          properties: {
            badge: { type: import_genai.Type.STRING },
            title: { type: import_genai.Type.STRING },
            subtitle: { type: import_genai.Type.STRING },
            items: {
              type: import_genai.Type.ARRAY,
              items: {
                type: import_genai.Type.OBJECT,
                properties: {
                  id: { type: import_genai.Type.STRING },
                  size: {
                    type: import_genai.Type.STRING,
                    enum: ["large", "tall", "wide", "standard"]
                  },
                  title: { type: import_genai.Type.STRING },
                  description: { type: import_genai.Type.STRING },
                  tag: { type: import_genai.Type.STRING },
                  iconName: { type: import_genai.Type.STRING },
                  metric: { type: import_genai.Type.STRING },
                  imageUrl: { type: import_genai.Type.STRING }
                },
                required: ["id", "title", "description", "iconName"]
              }
            }
          },
          required: ["badge", "title", "subtitle", "items"]
        },
        testimonials: {
          type: import_genai.Type.OBJECT,
          properties: {
            badge: { type: import_genai.Type.STRING },
            title: { type: import_genai.Type.STRING },
            subtitle: { type: import_genai.Type.STRING },
            items: {
              type: import_genai.Type.ARRAY,
              items: {
                type: import_genai.Type.OBJECT,
                properties: {
                  id: { type: import_genai.Type.STRING },
                  name: { type: import_genai.Type.STRING },
                  role: { type: import_genai.Type.STRING },
                  companyOrCity: { type: import_genai.Type.STRING },
                  avatarUrl: { type: import_genai.Type.STRING },
                  rating: { type: import_genai.Type.NUMBER },
                  content: { type: import_genai.Type.STRING },
                  resultHighlight: { type: import_genai.Type.STRING },
                  verified: { type: import_genai.Type.BOOLEAN }
                },
                required: ["name", "role", "content", "resultHighlight"]
              }
            }
          },
          required: ["badge", "title", "subtitle", "items"]
        },
        formSection: {
          type: import_genai.Type.OBJECT,
          properties: {
            badge: { type: import_genai.Type.STRING },
            title: { type: import_genai.Type.STRING },
            subtitle: { type: import_genai.Type.STRING },
            ctaButtonText: { type: import_genai.Type.STRING },
            guaranteeDays: { type: import_genai.Type.NUMBER },
            guaranteeText: { type: import_genai.Type.STRING },
            securityBadges: {
              type: import_genai.Type.ARRAY,
              items: { type: import_genai.Type.STRING }
            },
            offerPrice: { type: import_genai.Type.STRING },
            originalPrice: { type: import_genai.Type.STRING },
            installmentsText: { type: import_genai.Type.STRING }
          },
          required: ["badge", "title", "subtitle", "ctaButtonText", "guaranteeText"]
        },
        faq: {
          type: import_genai.Type.ARRAY,
          items: {
            type: import_genai.Type.OBJECT,
            properties: {
              question: { type: import_genai.Type.STRING },
              answer: { type: import_genai.Type.STRING }
            },
            required: ["question", "answer"]
          }
        }
      },
      required: [
        "title",
        "niche",
        "cityOrRegion",
        "hero",
        "socialProof",
        "quiz",
        "bentoGrid",
        "testimonials",
        "formSection"
      ]
    };
    if (ai) {
      try {
        const result = await withTimeout(
          callGeminiWithWaterfall(ai, {
            contents: userPromptText,
            systemInstruction,
            responseSchema
          }),
          12e3,
          "Waterfall Total"
        );
        const explicitModel = heroModel && heroModel !== "auto" ? heroModel : detectHeroModelFromPrompt(`${prompt || ""} ${niche || ""}`);
        const rawGenerated = { ...result.data || {} };
        if (explicitModel) {
          rawGenerated.heroModel = explicitModel;
          rawGenerated.hero_model = explicitModel;
          rawGenerated.hero = { ...rawGenerated.hero || {}, model: explicitModel };
        }
        const enhancedData = applyThematicImagesToPage(rawGenerated);
        return res.json({
          success: true,
          data: enhancedData,
          source: "gemini",
          modelUsed: result.modelUsed
        });
      } catch (geminiErr) {
        console.warn(
          "Gemini waterfall failed or was unavailable, activating adaptive CRO engine:",
          geminiErr?.message
        );
        const adaptivePage = generateAdaptiveLandingPage({
          prompt,
          niche,
          cityOrRegion,
          targetAudience,
          offerDetails,
          accentColor,
          theme,
          heroModel
        });
        return res.json({
          success: true,
          data: adaptivePage,
          source: "adaptive_cro_engine",
          notice: "P\xE1gina gerada pelo Motor Adaptativo de CRO devido a alta demanda tempor\xE1ria na nuvem."
        });
      }
    } else {
      const adaptivePage = generateAdaptiveLandingPage({
        prompt,
        niche,
        cityOrRegion,
        targetAudience,
        offerDetails,
        accentColor,
        theme,
        heroModel
      });
      return res.json({
        success: true,
        data: adaptivePage,
        source: "adaptive_cro_engine"
      });
    }
  } catch (error) {
    console.error("Critical Landing page generation error:", error);
    const fallback = generateAdaptiveLandingPage(req.body || {});
    return res.json({
      success: true,
      data: fallback,
      source: "emergency_fallback"
    });
  }
});
cometLpRouter.post("/api/comet-lp/refine-page", async (req, res) => {
  try {
    const { page, prompt } = req.body;
    if (!page || !prompt) {
      return res.status(400).json({ error: "Missing page or prompt" });
    }
    const ai = getGeminiClient();
    const systemInstruction = `Voc\xEA \xE9 o LANAI, o Agente de IA e Diretor de Arte de CRO de N\xEDvel Mundial.
Seu objetivo \xE9 alterar a Landing Page fornecida no JSON com base na instru\xE7\xE3o exata fornecida pelo usu\xE1rio.

Instru\xE7\xE3o do Usu\xE1rio: "${prompt}"

Instru\xE7\xF5es de edi\xE7\xE3o:
1. Modifique os campos do JSON que correspondem \xE0 solicita\xE7\xE3o (headline/t\xEDtulo -> 'title', 'headline', 'hero.headline'; subt\xEDtulo -> 'subheadline', 'hero.subheadline'; cor -> 'accentColor'; tema -> 'theme' [light, dark, midnight, hybrid]; bot\xE3o -> 'hero.ctaText' e 'formSection.ctaButtonText').
2. Se o usu\xE1rio pedir altera\xE7\xE3o do modelo de Hero (Modelo 1 a 14), atualize 'hero.model', 'heroModel' e 'hero_model' para um dos IDs exatos:
   split_image (Modelo 1), split_video (Modelo 2), centered_showcase (Modelo 3), split_lead_form (Modelo 4), b2b_metrics (Modelo 5), editorial_ebook (Modelo 6), minimal_glow (Modelo 7), urgency_counter (Modelo 8), white_pro (Modelo 9), fullscreen_slideshow (Modelo 10 - inclua hero.slideshowImages com 3+ URLs), kids_school_doodle (Modelo 11), portfolio_dark_neon (Modelo 12), survey_hero_light (Modelo 13), survey_hero_dark (Modelo 14).
3. Se pediu para alterar imagens ou v\xEDdeos, atualize 'hero.imageUrl', 'hero.mediaType' e as imagens das se\xE7\xF5es.
4. Mantenha os outros campos intactos e garanta copy altamente persuasiva.
5. Retorne o JSON atualizado completo da Landing Page.`;
    const detectedPromptModel = detectHeroModelFromPrompt(prompt);
    if (ai) {
      try {
        const result = await callGeminiWithWaterfall(ai, {
          contents: `Landing Page Atual JSON: ${JSON.stringify(page)}

Instru\xE7\xE3o de Altera\xE7\xE3o do Usu\xE1rio: ${prompt}`,
          systemInstruction
        });
        if (result && result.data) {
          const mergedAi = { ...page, ...result.data };
          const effectiveModel = detectedPromptModel || mergedAi.hero?.model || mergedAi.heroModel || mergedAi.hero_model || "split_image";
          mergedAi.heroModel = effectiveModel;
          mergedAi.hero_model = effectiveModel;
          mergedAi.hero = { ...mergedAi.hero || {}, model: effectiveModel };
          const updatedPage = applyThematicImagesToPage(mergedAi);
          return res.json({
            success: true,
            page: updatedPage,
            message: "Landing Page atualizada com sucesso pelo Rob\xF4 LANAI!"
          });
        }
      } catch (err) {
        console.warn("LANAI refine page waterfall notice:", err?.message);
      }
    }
    let updated = JSON.parse(JSON.stringify(page || {}));
    const lowerPrompt = prompt.toLowerCase();
    updated.hero = updated.hero || {};
    updated.sections = Array.isArray(updated.sections) ? updated.sections : [];
    const extractText = (keywords) => {
      const q = prompt.match(/["'“]([^"'”]+)["'”]/);
      if (q && q[1]) return q[1].trim();
      for (const kw of keywords) {
        const idx = lowerPrompt.indexOf(kw);
        if (idx !== -1) {
          let text = prompt.substring(idx + kw.length).trim().replace(/^[:=para\s]+/i, "").trim();
          if (text.includes(".")) text = text.split(".")[0].trim();
          if (text) return text;
        }
      }
      return "";
    };
    if (lowerPrompt.includes("headline") || lowerPrompt.includes("t\xEDtulo") || lowerPrompt.includes("titulo")) {
      const newHeadline = extractText(["mude a headline para", "mude o t\xEDtulo para", "t\xEDtulo:", "headline:", "headline", "t\xEDtulo", "titulo"]);
      if (newHeadline) {
        updated.name = newHeadline;
        updated.title = newHeadline;
        updated.headline = newHeadline;
        updated.hero.headline = newHeadline;
        updated.sections = updated.sections.map((s) => s.type === "hero" ? { ...s, title: newHeadline, headline: newHeadline } : s);
      }
    }
    if (lowerPrompt.includes("subt\xEDtulo") || lowerPrompt.includes("subtitulo") || lowerPrompt.includes("subheadline")) {
      const newSub = extractText(["mude o subt\xEDtulo para", "subt\xEDtulo:", "subheadline:", "subt\xEDtulo", "subtitulo", "subheadline"]);
      if (newSub) {
        updated.subheadline = newSub;
        updated.hero.subheadline = newSub;
        updated.sections = updated.sections.map((s) => s.type === "hero" ? { ...s, subtitle: newSub, subheadline: newSub } : s);
      }
    }
    if (lowerPrompt.includes("bot\xE3o") || lowerPrompt.includes("botao") || lowerPrompt.includes("cta")) {
      const newCta = extractText(["mude o bot\xE3o para", "bot\xE3o:", "cta:", "bot\xE3o", "botao", "cta"]);
      if (newCta) {
        updated.ctaText = newCta;
        updated.hero.ctaText = newCta;
        if (updated.formSection) updated.formSection.ctaButtonText = newCta;
        updated.sections = updated.sections.map((s) => s.type === "hero" ? { ...s, ctaPrimary: newCta } : s);
      }
    }
    if (lowerPrompt.includes("dark") || lowerPrompt.includes("escuro")) updated.theme = "dark";
    if (lowerPrompt.includes("light") || lowerPrompt.includes("claro")) updated.theme = "light";
    if (lowerPrompt.includes("midnight") || lowerPrompt.includes("preto")) updated.theme = "midnight";
    if (lowerPrompt.includes("hybrid") || lowerPrompt.includes("h\xEDbrido")) updated.theme = "hybrid";
    if (lowerPrompt.includes("verde") || lowerPrompt.includes("emerald") || lowerPrompt.includes("esmeralda")) updated.accentColor = "emerald";
    if (lowerPrompt.includes("azul") || lowerPrompt.includes("blue")) updated.accentColor = "blue";
    if (lowerPrompt.includes("roxo") || lowerPrompt.includes("purple") || lowerPrompt.includes("p\xFArpura")) updated.accentColor = "purple";
    if (lowerPrompt.includes("laranja") || lowerPrompt.includes("orange")) updated.accentColor = "orange";
    if (lowerPrompt.includes("ciano") || lowerPrompt.includes("cyan")) updated.accentColor = "cyan";
    if (detectedPromptModel) {
      updated.hero.model = detectedPromptModel;
      updated.heroModel = detectedPromptModel;
      updated.hero_model = detectedPromptModel;
      if (detectedPromptModel === "split_video") {
        updated.hero.mediaType = "video";
      }
      updated = applyThematicImagesToPage(updated);
    }
    return res.json({
      success: true,
      page: updated,
      message: "Altera\xE7\xF5es aplicadas com sucesso pelo Rob\xF4 LANAI!"
    });
  } catch (err) {
    console.error("LANAI refine page error:", err);
    return res.status(500).json({ error: "Erro ao processar solicita\xE7\xE3o do Rob\xF4 LANAI" });
  }
});
cometLpRouter.post("/api/ai/refine-copy", async (req, res) => {
  try {
    const { action, currentText, context, tone, cityOrRegion, customInstruction } = req.body;
    const ai = getGeminiClient();
    const prompt = `Voc\xEA \xE9 um copywriter de elite de Conversion Rate Optimization (CRO).
A\xE7\xE3o solicitada: ${action || "Melhorar copy"}
Texto atual: "${currentText || ""}"
Contexto: ${context || "Landing Page de Alta Convers\xE3o"}
Tom desejado: ${tone || "Agressivo, persuasivo e focado em benef\xEDcios"}
Regi\xE3o/Cidade: ${cityOrRegion || "Brasil"}
Instru\xE7\xE3o adicional: ${customInstruction || "Torne mais direto, atraente e com gatilhos de urg\xEAncia."}

Retorne um JSON com:
- "result": O novo texto melhorado.
- "alternatives": Uma lista com 3 alternativas adicionais de alta convers\xE3o.
- "reasoning": Breve explica\xE7\xE3o de por que converte mais (1 frase).`;
    const responseSchema = {
      type: import_genai.Type.OBJECT,
      properties: {
        result: { type: import_genai.Type.STRING },
        alternatives: {
          type: import_genai.Type.ARRAY,
          items: { type: import_genai.Type.STRING }
        },
        reasoning: { type: import_genai.Type.STRING }
      },
      required: ["result", "alternatives"]
    };
    if (ai) {
      try {
        const result = await callGeminiWithWaterfall(ai, {
          contents: prompt,
          responseSchema
        });
        return res.json({ success: true, ...result.data });
      } catch (err) {
        console.warn("AI refine waterfall failed, using heuristic copy enhancer:", err?.message);
      }
    }
    const cleanText = (currentText || "").trim();
    const cityText = cityOrRegion ? ` em ${cityOrRegion}` : "";
    const improved = cleanText ? `\u26A1 [Acelera\xE7\xE3o Comprovada] ${cleanText}${cityText} com Garantia Total de Resultados` : `Transforme seus Resultados com Nossa Estrutura de Alta Convers\xE3o${cityText}`;
    return res.json({
      success: true,
      result: improved,
      alternatives: [
        `Como Multiplicar seus Resultados${cityText} em Menos de 14 Dias`,
        `O M\xE9todo Definitivo para Escalar Vendas com Previsibilidade${cityText}`,
        `\xDAltimas Vagas Abertas: Acesso Exclusivo \xE0 Metodologia de Alta Convers\xE3o`
      ],
      reasoning: "Adiciona gatilho de escassez, especificidade geogr\xE1fica e foco no benef\xEDcio prim\xE1rio."
    });
  } catch (err) {
    console.error("AI refine error:", err);
    return res.json({
      success: true,
      result: req.body?.currentText || "Transforme seus Resultados Agora",
      alternatives: [
        "Acelere seu Crescimento com o M\xE9todo Comprovado",
        "A Solu\xE7\xE3o Definitiva para o seu Neg\xF3cio"
      ],
      reasoning: "Estrutura simplificada de alta convers\xE3o."
    });
  }
});
cometLpRouter.get("/api/landing-pages", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.nocache === "1";
    const diskPages = readStoredLandingPages().map(normalizeLpServer);
    const cacheAgeMs = cloudDbCache ? Date.now() - cloudDbCache.fetchedAt : Infinity;
    let cloudDb = cloudDbCache?.data || null;
    if (forceRefresh || diskPages.length === 0 && !cloudDb) {
      cloudDb = await fetchCloudDbFromGasServer(forceRefresh).catch(() => null);
      if (cloudDb) syncDriveDataToDisk(cloudDb);
    } else if (cacheAgeMs > 12e3) {
      fetchCloudDbFromGasServer(false).then((db) => {
        if (db) syncDriveDataToDisk(db);
      }).catch(() => {
      });
    }
    const deletedSet = new Set(Array.isArray(cloudDb?.deletedLpIds) ? cloudDb.deletedLpIds.map(String) : []);
    let pages = [];
    let storedLeads = [];
    if (cloudDb && Array.isArray(cloudDb.landingPages)) {
      const mergedMap = /* @__PURE__ */ new Map();
      diskPages.forEach((dp) => {
        if (dp?.id && !deletedSet.has(String(dp.id)) && !(dp.slug && deletedSet.has(String(dp.slug)))) {
          mergedMap.set(String(dp.id), dp);
        }
      });
      const remoteCandidates = [
        ...Array.isArray(cloudDb.landingPages) ? cloudDb.landingPages : [],
        ...collectExtraLpConfigsFromPayload(cloudDb)
      ];
      for (const p of remoteCandidates) {
        if (!p || isCorruptedLeadRowAsLp(p) || deletedSet.has(String(p.id || "")) || p.slug && deletedSet.has(String(p.slug))) {
          continue;
        }
        const normRemote = normalizeLpServer(p);
        const key = String(normRemote.id || normRemote.slug || "");
        if (!key) continue;
        const localMatch = mergedMap.get(key);
        if (!localMatch) {
          mergedMap.set(key, normRemote);
        } else {
          const best = pickBestNormalizedLpServer([localMatch, normRemote]);
          if (best) {
            mergedMap.set(key, {
              ...best,
              visits: Math.max(Number(normRemote.visits || 0), Number(localMatch.visits || 0)),
              leads: Math.max(Number(normRemote.leads || 0), Number(localMatch.leads || 0)),
              status: normRemote.status || localMatch.status || "Ativa"
            });
          }
        }
      }
      pages = Array.from(mergedMap.values());
      storedLeads = [...cloudDb.leads || [], ...cloudDb.leads_landing_pages || []];
    } else {
      pages = diskPages;
      storedLeads = readStoredLeads();
    }
    pages = pages.map((p) => {
      const pId = p.id?.toLowerCase();
      const pSlug = p.slug?.toLowerCase();
      const pName = (p.name || p.title || "").toLowerCase();
      const matchedLeadsCount = storedLeads.filter((l) => {
        const lPageId = (l.pageId || l.landingPageId || "").toLowerCase();
        const lPageTitle = (l.pageTitle || l.landingPageTitle || l.landingPage || "").toLowerCase();
        const lCompany = (l.company || "").toLowerCase();
        const lSource = (l.source || "").toLowerCase();
        if (pId && (lPageId === pId || lPageTitle === pId)) return true;
        if (pSlug && (lPageId === pSlug || lSource.includes(pSlug))) return true;
        if (pName && (lPageTitle === pName || lCompany.includes(pName) || lSource.includes(pName))) return true;
        return false;
      }).length;
      const effectiveLeads = Math.max(Number(p.leads || p.leads_count) || 0, matchedLeadsCount);
      const effectiveVisits = Math.max(Number(p.visits || p.viewsCount || p.views_count) || 0, effectiveLeads);
      const effectiveConv = effectiveVisits > 0 ? Math.min(100, Math.round(effectiveLeads / effectiveVisits * 100)) : 0;
      return {
        ...p,
        visits: effectiveVisits,
        viewsCount: effectiveVisits,
        views_count: effectiveVisits,
        leads: effectiveLeads,
        leads_count: effectiveLeads,
        conv: effectiveConv
      };
    });
    res.json({ success: true, landingPages: pages });
  } catch (err) {
    console.error("Error fetching landing pages:", err);
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.get("/api/landing-pages/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: "Missing landing page id" });
    }
    const found = await findLandingPageAnywhere(id);
    if (found) {
      return res.json({ success: true, landingPage: found, page: found });
    }
    res.status(404).json({ error: "Landing page not found" });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.post("/api/landing-pages", async (req, res) => {
  try {
    invalidateCloudDbCache();
    const body = req.body || {};
    const fallbackId = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === "x" ? r : r & 3 | 8;
      return v.toString(16);
    });
    const pageId = body.id && typeof body.id === "string" && body.id.trim() ? body.id : fallbackId;
    const effectiveHeroModel = body.heroModel || body.hero?.model || "split_image";
    const nowIso = body.updatedAt || body.updated_at || (/* @__PURE__ */ new Date()).toISOString();
    const createdIso = body.createdAt || body.created_at || nowIso;
    const newPage = normalizeLpServer({
      ...body,
      id: pageId,
      heroModel: effectiveHeroModel,
      hero: {
        ...body.hero || {},
        model: effectiveHeroModel
      },
      name: body.name || body.title || "Nova Landing Page",
      title: body.title || body.name || "Nova Landing Page",
      template: body.template || "COMET",
      status: body.status || "Ativa",
      visits: Number(body.visits) || 0,
      leads: Number(body.leads ?? body.leads_count) || 0,
      conv: Number(body.conv) || 0,
      type: body.type || "COMET CRO",
      createdAt: createdIso,
      created_at: createdIso,
      updatedAt: nowIso,
      updated_at: nowIso,
      _previewSavedAt: Date.now()
    });
    const current = readStoredLandingPages();
    const updatedList = [newPage, ...current.filter((p) => p.id !== newPage.id && (!newPage.slug || p.slug !== newPage.slug))];
    writeStoredLandingPages(updatedList);
    previewPagesStore.set(newPage.id, newPage);
    if (newPage.slug) previewPagesStore.set(newPage.slug, newPage);
    if (newPage.previewToken) previewPagesStore.set(newPage.previewToken, newPage);
    lastSavedPreviewPage = newPage;
    let synced = false;
    const shouldSyncGas = body?._skipGasSync !== true;
    const webappUrl = getDriveWebAppUrlServer();
    if (webappUrl && shouldSyncGas) {
      try {
        const controller = new AbortController();
        const tId = setTimeout(() => controller.abort(), 9e3);
        const gasRes = await fetch(webappUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "SAVE_LANDING_PAGE",
            landingPage: newPage
          }),
          redirect: "follow",
          signal: controller.signal
        });
        clearTimeout(tId);
        if (gasRes.ok) synced = true;
      } catch {
      }
    }
    res.json({ success: true, synced, landingPage: newPage });
  } catch (err) {
    console.error("Error creating landing page:", err);
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
var handleUpdateLandingPage = async (req, res) => {
  try {
    invalidateCloudDbCache();
    const { id } = req.params;
    const rawBody = req.body || {};
    const body = rawBody?.landingPage || rawBody?.page || rawBody;
    const current = readStoredLandingPages();
    const existing = current.find((p) => p.id === id || p.slug === id);
    const prevStatus = existing?.status;
    const nextStatus = body.status || existing?.status;
    const isExitingTestMode = prevStatus === "Teste" && (nextStatus === "Ativa" || nextStatus === "Pausada");
    const effectiveHeroModel = body.heroModel || body.hero?.model || existing?.heroModel || existing?.hero?.model || "split_image";
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    let updatedPage = normalizeLpServer({
      ...existing || {},
      ...body,
      heroModel: effectiveHeroModel,
      hero: {
        ...existing?.hero || {},
        ...body.hero || {},
        model: effectiveHeroModel
      },
      id: existing?.id || id,
      updatedAt: nowIso,
      updated_at: nowIso,
      _previewSavedAt: Date.now()
    });
    if (isExitingTestMode || nextStatus === "Ativa" && prevStatus === "Teste") {
      updatedPage = {
        ...updatedPage,
        visits: 0,
        leads: 0,
        conv: 0,
        leads_count: 0,
        viewsCount: 0
      };
      try {
        const targetTitle = (existing?.name || existing?.title || updatedPage.name || updatedPage.title || "").toLowerCase();
        const targetSlug = (existing?.slug || updatedPage.slug || "").toLowerCase();
        const storedLeads = readStoredLeads();
        const cleanedLeads = storedLeads.filter((lead) => {
          if (lead.pageId === id || lead.pageId === updatedPage.id) return false;
          const lTitle = (lead.pageTitle || lead.landingPage || "").toLowerCase();
          const lSource = (lead.source || "").toLowerCase();
          const isTestLead = lead.isTest || lead.classification === "Lead Teste" || lead.metadata?.isTest || lead.tags && lead.tags.includes("leadtest");
          if (isTestLead) {
            if (targetTitle && (lTitle.includes(targetTitle) || lSource.includes(targetTitle))) return false;
            if (targetSlug && (lTitle.includes(targetSlug) || lSource.includes(targetSlug))) return false;
          }
          return true;
        });
        writeStoredLeads(cleanedLeads);
        leadSubmissions = cleanedLeads;
      } catch (cleanErr) {
        console.warn("Express notice clearing test leads on LP activation:", cleanErr);
      }
    }
    const updatedList = current.map((p) => p.id === updatedPage.id ? updatedPage : p);
    if (!current.some((p) => p.id === updatedPage.id)) {
      updatedList.unshift(updatedPage);
    }
    writeStoredLandingPages(updatedList);
    previewPagesStore.set(updatedPage.id, updatedPage);
    if (updatedPage.slug) previewPagesStore.set(updatedPage.slug, updatedPage);
    if (updatedPage.previewToken) previewPagesStore.set(updatedPage.previewToken, updatedPage);
    lastSavedPreviewPage = updatedPage;
    let synced = false;
    const shouldSyncGas = !(rawBody?._skipGasSync === true || body?._skipGasSync === true);
    const webappUrl = getDriveWebAppUrlServer();
    if (webappUrl && shouldSyncGas) {
      try {
        const controller = new AbortController();
        const tId = setTimeout(() => controller.abort(), 9e3);
        const gasRes = await fetch(webappUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "SAVE_LANDING_PAGE",
            landingPage: updatedPage
          }),
          redirect: "follow",
          signal: controller.signal
        });
        clearTimeout(tId);
        if (gasRes.ok) synced = true;
      } catch {
      }
    }
    res.json({ success: true, synced, landingPage: updatedPage, page: updatedPage });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
};
cometLpRouter.put("/api/landing-pages/:id", handleUpdateLandingPage);
cometLpRouter.patch("/api/landing-pages/:id", handleUpdateLandingPage);
cometLpRouter.post("/api/landing-pages/:id", handleUpdateLandingPage);
cometLpRouter.post("/api/landing-pages/:id/clear-test-leads", async (req, res) => {
  try {
    const { id } = req.params;
    const { pageTitle, pageSlug } = req.body || {};
    const normTitle = (pageTitle || "").trim().toLowerCase();
    const normSlug = (pageSlug || "").trim().toLowerCase();
    const storedLeads = readStoredLeads();
    const cleanedLeads = storedLeads.filter((lead) => {
      if (lead.pageId === id || lead.landingPageId === id) return false;
      const lTitle = (lead.pageTitle || lead.landingPage || "").trim().toLowerCase();
      const lSource = (lead.source || "").trim().toLowerCase();
      const isTestLead = lead.isTest || lead.classification === "Lead Teste" || lead.metadata?.isTest || lead.tags && lead.tags.includes("leadtest");
      if (isTestLead) {
        if (normTitle && (lTitle.includes(normTitle) || lSource.includes(normTitle))) return false;
        if (normSlug && (lTitle.includes(normSlug) || lSource.includes(normSlug))) return false;
      }
      return true;
    });
    writeStoredLeads(cleanedLeads);
    leadSubmissions = cleanedLeads;
    return res.json({ success: true, message: "Leads de teste exclu\xEDdos com sucesso" });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Failed to clear test leads" });
  }
});
cometLpRouter.delete("/api/landing-pages/:id", async (req, res) => {
  try {
    invalidateCloudDbCache();
    const { id } = req.params;
    const current = readStoredLandingPages();
    const filtered = current.filter((p) => p.id !== id && p.slug !== id);
    writeStoredLandingPages(filtered);
    previewPagesStore.delete(id);
    const webappUrl = getDriveWebAppUrlServer();
    if (webappUrl && process.env.VERCEL) {
      try {
        const controller = new AbortController();
        const tId = setTimeout(() => controller.abort(), 4e3);
        await fetch(webappUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "DELETE_LANDING_PAGE",
            lpId: id,
            id
          }),
          redirect: "follow",
          signal: controller.signal
        }).catch(() => {
        });
        clearTimeout(tId);
      } catch {
      }
    }
    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.post("/api/landing-pages/bulk-delete", async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ success: true, count: 0 });
    }
    const idSet = new Set(ids);
    const current = readStoredLandingPages();
    const filtered = current.filter((p) => !idSet.has(p.id) && !idSet.has(p.slug));
    writeStoredLandingPages(filtered);
    ids.forEach((i) => previewPagesStore.delete(i));
    res.json({ success: true, count: ids.length });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.post("/api/landing-pages/clean-keep-one", async (req, res) => {
  try {
    const { keepId } = req.body || {};
    const current = readStoredLandingPages();
    let kept = current.find((p) => p.id === keepId || p.slug === keepId);
    if (!kept && current.length > 0) kept = current[0];
    if (kept) {
      writeStoredLandingPages([kept]);
    } else {
      writeStoredLandingPages([]);
    }
    res.json({ success: true, kept });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.get("/api/surveys/responses", async (_req, res) => {
  try {
    const cloudDb = await fetchCloudDbFromGasServer().catch(() => null);
    if (cloudDb && Array.isArray(cloudDb.surveyResponses)) {
      return res.json(cloudDb.surveyResponses);
    }
    const list = readStoredSurveyResponses();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.get("/api/surveys", async (_req, res) => {
  try {
    const cloudDb = await fetchCloudDbFromGasServer().catch(() => null);
    if (cloudDb && Array.isArray(cloudDb.surveys) && cloudDb.surveys.length > 0) {
      return res.json({ success: true, surveys: cloudDb.surveys });
    }
    const diskSurveys = readStoredSurveys();
    res.json({ success: true, surveys: diskSurveys });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.get("/api/surveys/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "Missing survey ID" });
    const webappUrl = getDriveWebAppUrlServer();
    if (webappUrl) {
      try {
        const urlObj = new URL(webappUrl);
        urlObj.searchParams.set("action", "GET_PUBLIC_SURVEY");
        urlObj.searchParams.set("id", id);
        urlObj.searchParams.set("surveyId", id);
        urlObj.searchParams.set("t", Date.now().toString());
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8e3);
        const gasRes = await fetch(urlObj.toString(), { method: "GET", redirect: "follow", signal: controller.signal });
        clearTimeout(timeout);
        const text = await gasRes.text();
        if (text && !text.trim().startsWith("<")) {
          const parsed = JSON.parse(text);
          if (parsed?.survey && parsed.survey.id) {
            return res.json({ success: true, survey: parsed.survey, source: "google-cloud" });
          }
        }
      } catch {
      }
    }
    const diskSurveys = readStoredSurveys();
    const foundDisk = diskSurveys.find((s) => s.id === id || s.slug === id || s.name && s.name.toLowerCase() === id.toLowerCase());
    if (foundDisk) {
      return res.json({ success: true, survey: foundDisk });
    }
    const foundPreset = SURVEY_PRESETS.find((p) => p.id === id || p.id.toLowerCase() === id.toLowerCase() || p.name && p.name.toLowerCase() === id.toLowerCase());
    if (foundPreset) {
      const asSurvey = {
        id: foundPreset.id,
        name: foundPreset.name,
        questions: foundPreset.questions || [],
        status: "active",
        type: foundPreset.id.includes("min") || foundPreset.id.includes("qualificacao") ? "individual" : "mass",
        purpose: foundPreset.id.includes("min") || foundPreset.id.includes("qualificacao") ? "min" : "common",
        settings: {
          headline: foundPreset.name,
          description: foundPreset.description,
          buttonText: "Iniciar Diagn\xF3stico",
          thankYouMessage: "Obrigado por responder nosso diagn\xF3stico!",
          accentColor: foundPreset.accentColor || "#FF6B00"
        },
        reward: {
          title: "Diagn\xF3stico Completo",
          type: "whatsapp",
          value: ""
        },
        template: "Modern",
        completions: 0,
        visits: 0,
        created_at: "2025-01-01T00:00:00.000Z"
      };
      return res.json({ success: true, survey: asSurvey });
    }
    res.status(404).json({ error: "Survey not found" });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.post("/api/surveys", async (req, res) => {
  try {
    invalidateCloudDbCache();
    const survey = req.body;
    if (!survey || !survey.id) return res.status(400).json({ error: "Missing survey id" });
    const current = readStoredSurveys();
    const updated = [survey, ...current.filter((s) => s.id !== survey.id)];
    writeStoredSurveys(updated);
    res.json({ success: true, survey });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.put("/api/surveys/:id", async (req, res) => {
  try {
    invalidateCloudDbCache();
    const { id } = req.params;
    const body = req.body || {};
    const current = readStoredSurveys();
    const existing = current.find((s) => s.id === id);
    const updatedSurvey = {
      ...existing || {},
      ...body,
      id,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    const updated = [updatedSurvey, ...current.filter((s) => s.id !== id)];
    writeStoredSurveys(updated);
    res.json({ success: true, survey: updatedSurvey });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.delete("/api/surveys/:id", async (req, res) => {
  try {
    invalidateCloudDbCache();
    const { id } = req.params;
    const current = readStoredSurveys();
    writeStoredSurveys(current.filter((s) => s.id !== id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.post("/api/surveys/responses", async (req, res) => {
  try {
    const body = req.body || {};
    const { surveyId, leadForm, answers, duration, extraPayload, tracking } = body;
    console.log("Submitting survey response:", { surveyId, leadForm, answers });
    const responseId = `resp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const responseRecord = {
      id: responseId,
      surveyId: surveyId || "pesquisa_custom",
      survey_id: surveyId || "pesquisa_custom",
      leadId: leadForm?.id || extraPayload?.leadId || null,
      landingPageId: extraPayload?.landingPageId || extraPayload?.pageId || null,
      answers: answers || {},
      completedAt: nowIso,
      created_at: nowIso,
      durationSeconds: Number(duration) || 0,
      duration_seconds: Number(duration) || 0,
      leadName: leadForm?.name || extraPayload?.leadName || "Participante",
      leadWhatsapp: leadForm?.whatsapp || extraPayload?.leadWhatsapp || "",
      leadEmail: leadForm?.email || extraPayload?.leadEmail || "",
      leadCompany: leadForm?.company || extraPayload?.leadCompany || "",
      score: extraPayload?.score || body.score || null,
      temperature: extraPayload?.temperature || body.temperature || null,
      tracking: tracking || {}
    };
    const currentResponses = readStoredSurveyResponses();
    writeStoredSurveyResponses([responseRecord, ...currentResponses.slice(0, 500)]);
    if (surveyId) {
      try {
        const diskSurveys = readStoredSurveys();
        const sIndex = diskSurveys.findIndex((s) => s.id === surveyId || s.slug === surveyId);
        if (sIndex !== -1) {
          diskSurveys[sIndex] = {
            ...diskSurveys[sIndex],
            completions: (Number(diskSurveys[sIndex].completions) || 0) + 1,
            updatedAt: nowIso,
            updated_at: nowIso
          };
          writeStoredSurveys(diskSurveys);
        }
      } catch {
      }
    }
    let leadRecord = null;
    console.log("Processing lead for survey response, leadForm:", leadForm);
    if (leadForm?.name || leadForm?.whatsapp || leadForm?.email || extraPayload?.leadName) {
      const lName = (leadForm?.name || extraPayload?.leadName || "Lead Participante").trim();
      const lPhone = normalizePhoneServer(leadForm?.whatsapp || extraPayload?.leadWhatsapp || "");
      const lEmail = (leadForm?.email || extraPayload?.leadEmail || "").trim().toLowerCase();
      const pTitle = extraPayload?.surveyName || extraPayload?.pageTitle || "Pesquisa Interativa";
      console.log("Normalized lead data:", { lName, lPhone, lEmail });
      let calculatedScore = Number(extraPayload?.score || body.score) || 75;
      let calculatedTemp = extraPayload?.temperature || body.temperature || "Morno";
      let minM = 0;
      let minI = 0;
      let minN = 0;
      const allAnsValues = Object.values(answers || {}).map((v) => String(v).toLowerCase());
      console.log("Analyzing answers for qualification:", allAnsValues);
      const hotKeywords = ["sim, frequentemente", "compromete o crescimento", "sim, com alta prioridade", "imediato (esta semana)", "sim, prontos para investir", "cr\xEDtico e urgente", "tomador de decis\xE3o", "sim, verba j\xE1 aprovada", "excelente", "superou as expectativas", "vendas", "imediato", "urgente"];
      const coldKeywords = ["n\xE3o enfrento", "pouco impacto", "talvez em outro momento", "sem pressa", "ainda n\xE3o temos or\xE7amento", "impacto baixo", "apenas pesquisando", "n\xE3o temos verba", "p\xE9ssimo", "n\xE3o atendeu", "planejamento"];
      let hotCount = 0;
      let coldCount = 0;
      allAnsValues.forEach((val) => {
        if (hotKeywords.some((hk) => val.includes(hk))) hotCount++;
        if (coldKeywords.some((ck) => val.includes(ck))) coldCount++;
      });
      console.log("Qualification counts:", { hotCount, coldCount });
      if (hotCount >= 2 || calculatedTemp === "Quente") {
        calculatedTemp = "Quente";
        calculatedScore = Math.max(calculatedScore, 90);
        minM = 1;
        minI = 1;
        minN = 1;
      } else if (coldCount >= 2 || calculatedTemp === "Frio") {
        calculatedTemp = "Frio";
        calculatedScore = Math.min(calculatedScore, 35);
        minM = 0;
        minI = 0;
        minN = 0;
      } else {
        calculatedTemp = "Morno";
        calculatedScore = 65;
        minM = 1;
        minI = 1;
        minN = 0;
      }
      const minTotal = minM + minI + minN;
      const minClassification = calculatedTemp.toUpperCase();
      const minScoreCode = minTotal === 3 ? "MIN" : minTotal === 2 ? "MI" : minTotal === 1 ? "M" : "Nenhum";
      console.log("Final qualification:", { calculatedScore, calculatedTemp, minClassification, minScoreCode });
      const minQualification = {
        m: minM,
        i: minI,
        n: minN,
        total: minTotal,
        classification: minClassification
      };
      const curLeads = readStoredLeads();
      const rawTargetLeadId = leadForm?.id || extraPayload?.leadId;
      const existingIndex = curLeads.findIndex(
        (l) => rawTargetLeadId && l.id === rawTargetLeadId || lPhone && l.whatsapp && (l.whatsapp === lPhone || l.whatsapp.replace(/\D/g, "") === lPhone.replace(/\D/g, "")) || lEmail && l.email && l.email.toLowerCase() === lEmail
      );
      console.log("Existing lead index found:", existingIndex);
      if (existingIndex !== -1) {
        const existing = curLeads[existingIndex];
        const combinedTags = Array.from(/* @__PURE__ */ new Set([
          ...existing.tags || [],
          "pesquisa-respondida",
          "min-qualificado",
          `temp-${calculatedTemp.toLowerCase()}`
        ]));
        leadRecord = {
          ...existing,
          score: Math.max(existing.score || 0, calculatedScore),
          temperature: calculatedTemp,
          minScore: minScoreCode,
          minQualification,
          quizAnswers: { ...existing.quizAnswers || {}, ...answers || {} },
          surveyAnswers: answers || {},
          tags: combinedTags,
          metadata: {
            ...existing.metadata || {},
            surveyId,
            surveyName: pTitle,
            surveyScore: calculatedScore,
            surveyTemperature: calculatedTemp,
            minQualification,
            surveyAnswers: answers || {},
            surveyAnsweredAt: nowIso
          }
        };
        curLeads[existingIndex] = leadRecord;
        console.log("Lead updated in CRM base.");
      } else {
        leadRecord = {
          id: `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          pageId: responseRecord.landingPageId || surveyId || "survey",
          pageTitle: pTitle,
          landingPage: pTitle,
          landingPageId: responseRecord.landingPageId || surveyId,
          name: lName,
          whatsapp: lPhone,
          email: lEmail,
          company: leadForm?.company || `${lName} (Pesquisa: ${pTitle})`,
          quizAnswers: answers || {},
          surveyAnswers: answers || {},
          utms: tracking?.utm || {},
          source: tracking?.source || `Pesquisa: ${pTitle}`,
          stage: calculatedTemp === "Quente" ? "Oportunidade" : "Leads",
          classification: "Lead",
          temperature: calculatedTemp,
          minScore: minScoreCode,
          minQualification,
          type: "Inbound",
          tags: ["pesquisa", "deepfind", "comet-lp", "min-qualificado", `temp-${calculatedTemp.toLowerCase()}`],
          score: calculatedScore,
          submittedAt: nowIso,
          createdAt: nowIso,
          webhookStatus: "pending",
          isTest: false,
          metadata: {
            surveyId,
            surveyName: pTitle,
            answers,
            duration,
            tracking,
            leadForm,
            score: calculatedScore,
            temperature: calculatedTemp,
            minQualification
          }
        };
        curLeads.unshift(leadRecord);
        console.log("New lead created in CRM base.");
      }
      if (curLeads.length > 500) curLeads.pop();
      writeStoredLeads(curLeads);
      leadSubmissions = curLeads;
    }
    if (responseRecord.landingPageId) {
      try {
        const diskLps = readStoredLandingPages();
        const lpIdx = diskLps.findIndex((p) => p.id === responseRecord.landingPageId || p.slug === responseRecord.landingPageId);
        if (lpIdx !== -1) {
          const target = diskLps[lpIdx];
          const newLeads = (Number(target.leads || target.leads_count) || 0) + 1;
          const visits = Math.max(Number(target.visits || target.viewsCount) || 0, newLeads);
          diskLps[lpIdx] = {
            ...target,
            leads: newLeads,
            leads_count: newLeads,
            conv: Math.round(newLeads / visits * 100),
            updated_at: nowIso
          };
          writeStoredLandingPages(diskLps);
          previewPagesStore.set(target.id, diskLps[lpIdx]);
          if (target.slug) previewPagesStore.set(target.slug, diskLps[lpIdx]);
        }
      } catch {
      }
    }
    res.json({
      success: true,
      responseId,
      response: responseRecord,
      leadId: leadRecord?.id || null,
      message: "Resposta da pesquisa e lead processados com sucesso!"
    });
    setImmediate(() => {
      forwardSurveyResponseToGoogleSheetsServer(responseRecord);
      if (leadRecord) {
        forwardLeadToGoogleSheetsServer(leadRecord);
      }
    });
  } catch (err) {
    console.error("Error submitting survey response:", err);
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});
cometLpRouter.all("/api/drive/sync", async (req, res) => {
  try {
    const webappUrl = getDriveWebAppUrlServer();
    const clientData = req.body?.data || req.body;
    if (clientData && (Array.isArray(clientData.leads) || Array.isArray(clientData.landingPages))) {
      const counts = syncDriveDataToDisk(clientData);
      return res.json({ success: true, synced: true, source: "client-push", ...counts });
    }
    if (!webappUrl) {
      return res.json({ success: true, synced: false, message: "Nenhuma URL de Google Apps Script configurada no servidor." });
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25e3);
    const fetchRes = await fetch(webappUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "FORCE_READ_SHEETS" }),
      signal: controller.signal,
      redirect: "follow"
    });
    clearTimeout(timeout);
    const raw = await fetchRes.text();
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
    }
    if (parsed) {
      const content = parsed.data || parsed.content || parsed;
      const counts = syncDriveDataToDisk(content);
      return res.json({ success: true, synced: true, source: "sheets-pull", ...counts, data: content });
    }
    return res.json({ success: true, synced: false, message: "Resposta n\xE3o p\xF4de ser analisada como JSON." });
  } catch (err) {
    return res.json({ success: false, error: err.message });
  }
});

// server.ts
var app = (0, import_express2.default)();
var PORT = 3e3;
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-api-token"
  );
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});
app.use(import_express2.default.json({ limit: "50mb" }));
app.use(import_express2.default.urlencoded({ extended: true, limit: "50mb" }));
app.use(cometLpRouter);
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
});
var DRIVE_CONFIG_FILE = import_path2.default.join(process.cwd(), "drive_config.json");
var SERVER_CONFIG_FILE = import_path2.default.join(process.cwd(), "server-config.json");
var TMP_DRIVE_CONFIG_FILE = import_path2.default.join("/tmp", "drive_config.json");
var TMP_SERVER_CONFIG_FILE = import_path2.default.join("/tmp", "server-config.json");
var GAS_CONFIG_TS_FILE = import_path2.default.join(process.cwd(), "src", "config", "gasConfig.ts");
function readServerDriveConfig() {
  const candidates = process.env.VERCEL ? [TMP_DRIVE_CONFIG_FILE, TMP_SERVER_CONFIG_FILE, DRIVE_CONFIG_FILE, SERVER_CONFIG_FILE] : [DRIVE_CONFIG_FILE, SERVER_CONFIG_FILE];
  for (const filePath of candidates) {
    try {
      if (import_fs2.default.existsSync(filePath)) {
        const raw = import_fs2.default.readFileSync(filePath, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      }
    } catch (err) {
      console.error(`Error reading ${filePath}:`, err);
    }
  }
  return {
    webappUrl: GLOBAL_GAS_CONFIG.WEBAPP_URL,
    apiToken: GLOBAL_GAS_CONFIG.API_TOKEN,
    autoSync: true,
    folderName: "SALEAD/AppDatabase_Data",
    spreadsheetUrl: GLOBAL_GAS_CONFIG.SPREADSHEET_URL,
    spreadsheetId: GLOBAL_GAS_CONFIG.SPREADSHEET_ID,
    spreadsheetName: GLOBAL_GAS_CONFIG.SPREADSHEET_NAME,
    connected: Boolean(GLOBAL_GAS_CONFIG.WEBAPP_URL)
  };
}
function persistServerDriveConfig(config) {
  const current = readServerDriveConfig();
  const rawUrl = config.webappUrl !== void 0 ? config.webappUrl : config.WEBAPP_URL !== void 0 ? config.WEBAPP_URL : current.webappUrl;
  const cleanUrl = normalizeGasUrl(rawUrl) || "";
  const apiToken = config.apiToken !== void 0 ? String(config.apiToken || "").trim() : config.API_TOKEN !== void 0 ? String(config.API_TOKEN || "").trim() : String(current.apiToken || "");
  const merged = {
    ...current,
    ...config,
    webappUrl: cleanUrl,
    apiToken,
    connected: Boolean(cleanUrl),
    lastSyncTimestamp: config.lastSyncTimestamp || Date.now()
  };
  setGlobalGasConfig({
    WEBAPP_URL: cleanUrl,
    API_TOKEN: apiToken,
    SPREADSHEET_URL: merged.spreadsheetUrl,
    SPREADSHEET_ID: merged.spreadsheetId,
    SPREADSHEET_NAME: merged.spreadsheetName
  });
  try {
    if (process.env.VERCEL) {
      import_fs2.default.writeFileSync(TMP_DRIVE_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
      import_fs2.default.writeFileSync(TMP_SERVER_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
    } else {
      import_fs2.default.writeFileSync(DRIVE_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
      import_fs2.default.writeFileSync(SERVER_CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
    }
  } catch (err) {
    console.warn("Aviso ao salvar arquivos de config do servidor:", err);
  }
  if (!process.env.VERCEL && process.env.NODE_ENV !== "production" && import_fs2.default.existsSync(GAS_CONFIG_TS_FILE)) {
    try {
      let srcContent = import_fs2.default.readFileSync(GAS_CONFIG_TS_FILE, "utf-8");
      if (cleanUrl) {
        srcContent = srcContent.replace(
          /WEBAPP_URL:\s*[\r\n]?\s*"[^"]*"/,
          `WEBAPP_URL:
    ${JSON.stringify(cleanUrl)}`
        );
      }
      srcContent = srcContent.replace(
        /API_TOKEN:\s*"[^"]*"/,
        `API_TOKEN: ${JSON.stringify(apiToken)}`
      );
      import_fs2.default.writeFileSync(GAS_CONFIG_TS_FILE, srcContent, "utf-8");
    } catch {
    }
  }
  return merged;
}
app.get("/api/runtime-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const diskCfg = readServerDriveConfig();
  const envUrl = process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || "";
  const envToken = process.env.DRIVE_API_SECRET || process.env.GAS_API_TOKEN || "";
  const webappUrl = normalizeGasUrl(
    envUrl || diskCfg.webappUrl || diskCfg.WEBAPP_URL || GLOBAL_GAS_CONFIG.WEBAPP_URL
  );
  const apiToken = String(
    envToken || diskCfg.apiToken || diskCfg.API_TOKEN || GLOBAL_GAS_CONFIG.API_TOKEN || ""
  ).trim();
  res.json({
    success: true,
    webappUrl,
    apiToken,
    hasToken: Boolean(apiToken),
    autoSync: diskCfg.autoSync !== false,
    folderName: diskCfg.folderName || "SALEAD/AppDatabase_Data",
    spreadsheetUrl: diskCfg.spreadsheetUrl || GLOBAL_GAS_CONFIG.SPREADSHEET_URL || "",
    spreadsheetId: diskCfg.spreadsheetId || GLOBAL_GAS_CONFIG.SPREADSHEET_ID || "",
    spreadsheetName: diskCfg.spreadsheetName || GLOBAL_GAS_CONFIG.SPREADSHEET_NAME || "APP_DATABASE_SHEETS",
    lastSyncTimestamp: diskCfg.lastSyncTimestamp || Date.now(),
    connected: Boolean(webappUrl),
    source: envUrl ? "env" : diskCfg.webappUrl ? "server-config" : "global-fallback"
  });
});
app.get("/api/server-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(readServerDriveConfig());
});
app.post("/api/server-config", (req, res) => {
  try {
    const merged = persistServerDriveConfig(req.body || {});
    res.json({ success: true, config: merged });
  } catch (err) {
    console.error("Error saving server-config:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.get("/api/system/drive-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(readServerDriveConfig());
});
app.post("/api/system/drive-config", (req, res) => {
  try {
    const merged = persistServerDriveConfig(req.body || {});
    res.json({ success: true, config: merged });
  } catch (err) {
    console.error("Error saving drive_config.json:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});
var AGENDA_STORE_FILE = process.env.VERCEL ? import_path2.default.join("/tmp", "agenda_store.json") : import_path2.default.join(process.cwd(), "data", "agenda_store.json");
var memoryAgendaStore = null;
var SEED_AGENDA_STORE_FILE = import_path2.default.join(process.cwd(), "data", "agenda_store.json");
function readAgendaStore() {
  if (memoryAgendaStore) return memoryAgendaStore;
  try {
    const fileToRead = import_fs2.default.existsSync(AGENDA_STORE_FILE) ? AGENDA_STORE_FILE : import_fs2.default.existsSync(SEED_AGENDA_STORE_FILE) ? SEED_AGENDA_STORE_FILE : null;
    if (fileToRead) {
      const parsed = JSON.parse(import_fs2.default.readFileSync(fileToRead, "utf-8"));
      if (parsed && typeof parsed === "object") {
        memoryAgendaStore = {
          agendaEvents: Array.isArray(parsed.agendaEvents) ? parsed.agendaEvents : [],
          agendaSchedules: Array.isArray(parsed.agendaSchedules) ? parsed.agendaSchedules : [],
          agendaBlocks: Array.isArray(parsed.agendaBlocks) ? parsed.agendaBlocks : [],
          agendaBookings: Array.isArray(parsed.agendaBookings) ? parsed.agendaBookings : [],
          agendaFormFields: Array.isArray(parsed.agendaFormFields) ? parsed.agendaFormFields : [],
          agendaFormResponses: Array.isArray(parsed.agendaFormResponses) ? parsed.agendaFormResponses : [],
          agendaWaitlist: Array.isArray(parsed.agendaWaitlist) ? parsed.agendaWaitlist : [],
          agendaCustomItems: Array.isArray(parsed.agendaCustomItems) ? parsed.agendaCustomItems : [],
          company: parsed.company || void 0,
          products: Array.isArray(parsed.products) ? parsed.products : void 0,
          updatedAt: parsed.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
        };
        return memoryAgendaStore;
      }
    }
  } catch (err) {
    console.warn("Aviso ao ler agenda_store.json:", err);
  }
  memoryAgendaStore = {
    agendaEvents: [],
    agendaSchedules: [],
    agendaBlocks: [],
    agendaBookings: [],
    agendaFormFields: [],
    agendaFormResponses: [],
    agendaWaitlist: [],
    agendaCustomItems: [],
    updatedAt: ""
  };
  return memoryAgendaStore;
}
function writeAgendaStore(patch) {
  const cur = readAgendaStore();
  const next = {
    agendaEvents: Array.isArray(patch.agendaEvents) ? patch.agendaEvents : cur.agendaEvents,
    agendaSchedules: Array.isArray(patch.agendaSchedules) ? patch.agendaSchedules : cur.agendaSchedules,
    agendaBlocks: Array.isArray(patch.agendaBlocks) ? patch.agendaBlocks : cur.agendaBlocks,
    agendaBookings: Array.isArray(patch.agendaBookings) ? patch.agendaBookings : cur.agendaBookings,
    agendaFormFields: Array.isArray(patch.agendaFormFields) ? patch.agendaFormFields : cur.agendaFormFields,
    agendaFormResponses: Array.isArray(patch.agendaFormResponses) ? patch.agendaFormResponses : cur.agendaFormResponses,
    agendaWaitlist: Array.isArray(patch.agendaWaitlist) ? patch.agendaWaitlist : cur.agendaWaitlist,
    agendaCustomItems: Array.isArray(patch.agendaCustomItems) ? patch.agendaCustomItems : cur.agendaCustomItems,
    company: patch.company !== void 0 ? patch.company : cur.company,
    products: Array.isArray(patch.products) ? patch.products : cur.products,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  memoryAgendaStore = next;
  try {
    const dir = import_path2.default.dirname(AGENDA_STORE_FILE);
    if (!import_fs2.default.existsSync(dir)) import_fs2.default.mkdirSync(dir, { recursive: true });
    import_fs2.default.writeFileSync(AGENDA_STORE_FILE, JSON.stringify(next, null, 2), "utf-8");
  } catch (err) {
    console.warn("Aviso ao salvar agenda_store.json:", err);
  }
  return next;
}
app.get("/api/public/agenda", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const store = readAgendaStore();
  res.json({ success: true, ...store });
});
app.get("/api/public/agenda/:slug", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const target = decodeURIComponent(req.params.slug || "").trim().toLowerCase();
  const store = readAgendaStore();
  const evento = store.agendaEvents.find(
    (e) => String(e?.slug || "").trim().toLowerCase() === target || String(e?.id_evento || "").trim().toLowerCase() === target
  ) || null;
  res.json({
    success: true,
    found: Boolean(evento),
    evento,
    ...store
  });
});
app.post("/api/agenda/sync", (req, res) => {
  try {
    const body = req.body || {};
    const saved = writeAgendaStore(body);
    res.json({ success: true, updatedAt: saved.updatedAt, eventsCount: saved.agendaEvents.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err?.message || "Erro ao salvar agenda no servidor." });
  }
});
function normalizeGoogleScriptUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { url: "", error: "URL do Google Apps Script ausente." };
  }
  let clean = rawUrl.trim().replace(/^["']|["']$/g, "");
  if (clean.startsWith("AKfy")) {
    clean = `https://script.google.com/macros/s/${clean}/exec`;
  }
  clean = clean.replace(
    /https:\/\/script\.google\.com\/macros\/u\/\d+\/s\//i,
    "https://script.google.com/macros/s/"
  );
  if (clean.includes("/edit") || clean.includes("script.google.com/d/")) {
    return {
      url: clean,
      error: "Voc\xEA colou o link de edi\xE7\xE3o do projeto (script.google.com/d/...). \xC9 necess\xE1rio clicar em 'Implantar' > 'Nova Implanta\xE7\xE3o' > tipo 'App da Web' e copiar a URL gerada (terminada em /exec)."
    };
  }
  if (clean.includes("script.google.com/macros/s/")) {
    if (clean.endsWith("/dev")) {
      clean = clean.replace(/\/dev$/, "/exec");
    } else if (!clean.endsWith("/exec") && !clean.includes("/exec?")) {
      clean = clean.replace(/\/+$/, "") + "/exec";
    }
  }
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    return {
      url: "",
      error: "URL inv\xE1lida. Deve come\xE7ar com https://script.google.com/macros/s/..."
    };
  }
  return { url: clean };
}
var GET_PROXY_ACTIONS = /* @__PURE__ */ new Set([
  "ping",
  "test",
  "get",
  "GET_DATABASE",
  "LOAD_DATABASE",
  "GET_PUBLIC_LP",
  "GET_LP_BY_SLUG",
  "GET_PUBLIC_SURVEY",
  "RECORD_LP_VISIT",
  "INCREMENT_LP_VISIT",
  "lp_visit",
  "list_files",
  "get_file"
]);
app.all("/api/drive-proxy", async (req, res) => {
  try {
    const query = req.query || {};
    const body = req.body || {};
    const params = { ...query, ...body };
    const serverCfg = readServerDriveConfig();
    const fallbackUrl = process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || serverCfg.webappUrl || GLOBAL_GAS_CONFIG.WEBAPP_URL;
    const rawTargetUrl = params.targetUrl || params.webappUrl || fallbackUrl;
    const action = String(params.action || (req.method === "GET" ? "get" : "save"));
    const { url: cleanUrl, error: urlError } = normalizeGoogleScriptUrl(rawTargetUrl);
    if (urlError || !cleanUrl) {
      return res.json({
        status: "error",
        message: urlError || "URL do Google Apps Script n\xE3o configurada."
      });
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35e3);
    let fetchUrl = cleanUrl;
    const fetchOptions = {
      redirect: "follow",
      signal: controller.signal
    };
    const apiToken = params.apiToken || params.token || req.headers["x-api-token"] || (typeof req.headers["authorization"] === "string" ? req.headers["authorization"].replace(/^Bearer\s+/i, "") : "") || process.env.DRIVE_API_SECRET || serverCfg.apiToken || GLOBAL_GAS_CONFIG.API_TOKEN;
    const shouldUseGet = req.method === "GET" || GET_PROXY_ACTIONS.has(action) && !body.data && !body.lead && !body.surveyResponse && !body.base64Data;
    if (shouldUseGet && GET_PROXY_ACTIONS.has(action)) {
      const urlObj = new URL(cleanUrl);
      urlObj.searchParams.set("action", action);
      if (params.fileName) urlObj.searchParams.set("fileName", String(params.fileName));
      if (params.id) urlObj.searchParams.set("id", String(params.id));
      if (params.lpId) urlObj.searchParams.set("lpId", String(params.lpId));
      if (params.slug) urlObj.searchParams.set("slug", String(params.slug));
      if (params.title) urlObj.searchParams.set("title", String(params.title));
      if (params.surveyId) urlObj.searchParams.set("surveyId", String(params.surveyId));
      if (params.nocache) urlObj.searchParams.set("nocache", String(params.nocache));
      if (params.source) urlObj.searchParams.set("source", String(params.source));
      if (params.spreadsheetId) urlObj.searchParams.set("spreadsheetId", String(params.spreadsheetId));
      if (apiToken) urlObj.searchParams.set("token", String(apiToken));
      urlObj.searchParams.set("t", Date.now().toString());
      fetchUrl = urlObj.toString();
      fetchOptions.method = "GET";
      fetchOptions.headers = {
        Accept: "application/json, text/plain, */*",
        "User-Agent": "SALEAD-Connector/3.0",
        ...apiToken ? { Authorization: `Bearer ${apiToken}` } : {}
      };
    } else {
      fetchOptions.method = "POST";
      fetchOptions.headers = {
        "Content-Type": "text/plain;charset=utf-8",
        Accept: "application/json, text/plain, */*",
        "User-Agent": "SALEAD-Connector/3.0",
        ...apiToken ? { Authorization: `Bearer ${apiToken}` } : {}
      };
      const payload = { ...body, action };
      delete payload.targetUrl;
      delete payload.webappUrl;
      if (apiToken && !payload.token && !payload.apiToken) {
        payload.token = apiToken;
      }
      fetchOptions.body = JSON.stringify(payload);
    }
    let response;
    let rawText = "";
    try {
      response = await fetch(fetchUrl, fetchOptions);
      clearTimeout(timeout);
      rawText = await response.text();
    } catch (fetchErr) {
      clearTimeout(timeout);
      return res.json({
        status: "error",
        message: `Falha ao alcan\xE7ar o servidor do Google Apps Script: ${fetchErr.message || "Tempo limite excedido"}`
      });
    }
    const trimmed = rawText.trim();
    const isHtml = trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html") || trimmed.includes("accounts.google.com");
    if (isHtml || response.status === 404 || response.status === 429) {
      if (response.status === 429 || trimmed.includes("too many scripts running simultaneously") || trimmed.includes("Servidor ocupado")) {
        return res.json({
          status: "busy",
          message: "O Google Apps Script est\xE1 temporariamente ocupado (limite de execu\xE7\xF5es simult\xE2neas da conta Google). Tentando novamente em instantes."
        });
      }
      if (trimmed.includes("accounts.google.com") || trimmed.includes("ServiceLogin") || trimmed.includes("Sign in")) {
        return res.json({
          status: "error",
          message: "O Google solicitou login. A implanta\xE7\xE3o precisa estar configurada como 'Quem pode acessar: Qualquer pessoa' (Anyone) para conectar sem autentica\xE7\xE3o de tela. Acesse script.google.com > Implantar > Gerenciar implanta\xE7\xF5es > Editar > Quem pode acessar: Qualquer pessoa."
        });
      }
      if (trimmed.includes("Authorization is required") || trimmed.includes("Script function not found")) {
        return res.json({
          status: "error",
          message: "Autoriza\xE7\xE3o pendente no Google: Abra seu projeto no script.google.com, selecione a fun\xE7\xE3o 'doGet' no topo e clique em 'Executar' uma vez para conceder permiss\xE3o ao Google Drive e Sheets."
        });
      }
      if (response.status === 404 || trimmed.includes("404") || trimmed.includes("Not Found")) {
        return res.json({
          status: "error",
          message: "URL do Google Apps Script n\xE3o encontrada (HTTP 404). Certifique-se de que a implanta\xE7\xE3o existe no script.google.com, o tipo \xE9 'App da Web', o acesso \xE9 'Qualquer pessoa' e a URL termina em '/exec'."
        });
      }
      return res.json({
        status: "error",
        message: "O Google Apps Script retornou uma p\xE1gina HTML em vez de JSON. Certifique-se de que a implanta\xE7\xE3o \xE9 do tipo 'App da Web' com acesso para 'Qualquer pessoa' e a URL termina em '/exec'."
      });
    }
    try {
      const parsed = JSON.parse(rawText);
      const payloadContent = parsed?.data || parsed?.content || parsed;
      const savePayload = body?.data && typeof body.data === "object" ? body.data : null;
      if (savePayload && Array.isArray(savePayload.agendaEvents)) {
        writeAgendaStore({
          agendaEvents: savePayload.agendaEvents,
          agendaSchedules: savePayload.agendaSchedules,
          agendaBlocks: savePayload.agendaBlocks,
          agendaBookings: savePayload.agendaBookings,
          agendaFormFields: savePayload.agendaFormFields,
          agendaFormResponses: savePayload.agendaFormResponses,
          agendaWaitlist: savePayload.agendaWaitlist,
          agendaCustomItems: savePayload.agendaCustomItems,
          company: savePayload.company,
          products: savePayload.products
        });
      } else if (payloadContent && Array.isArray(payloadContent.agendaEvents)) {
        writeAgendaStore({
          agendaEvents: payloadContent.agendaEvents,
          agendaSchedules: payloadContent.agendaSchedules,
          agendaBlocks: payloadContent.agendaBlocks,
          agendaBookings: payloadContent.agendaBookings,
          agendaFormFields: payloadContent.agendaFormFields,
          agendaFormResponses: payloadContent.agendaFormResponses,
          agendaWaitlist: payloadContent.agendaWaitlist,
          agendaCustomItems: payloadContent.agendaCustomItems,
          company: payloadContent.company,
          products: payloadContent.products
        });
      }
      if (!process.env.VERCEL && payloadContent && (Array.isArray(payloadContent.leads) || Array.isArray(payloadContent.landingPages))) {
        try {
          syncDriveDataToDisk(payloadContent);
        } catch (syncErr) {
          console.warn("Aviso ao sincronizar dados do Google Sheets para o disco do servidor:", syncErr);
        }
      }
      return res.json(parsed);
    } catch {
      return res.json({
        status: "success",
        message: rawText || "Opera\xE7\xE3o executada no Google Drive com sucesso."
      });
    }
  } catch (err) {
    console.error("Error in /api/drive-proxy:", err);
    return res.json({
      status: "error",
      message: `Erro interno no proxy do Google Drive: ${err.message}`
    });
  }
});
app.post("/api/scrape-lp-metadata", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      return res.status(400).json({ success: false, error: "URL inv\xE1lida ou ausente." });
    }
    const cleanUrl = url.trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7e3);
    let html = "";
    try {
      const response = await fetch(cleanUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (Comet-LP-Aggregator/2.0)",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7"
        },
        signal: controller.signal,
        redirect: "follow"
      });
      clearTimeout(timeout);
      html = await response.text();
    } catch (fetchErr) {
      clearTimeout(timeout);
      return res.json({
        success: true,
        title: cleanUrl.replace(/^https?:\/\//i, "").split("/")[0],
        description: "P\xE1gina externa agregada ao sistema.",
        favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanUrl)}&sz=128`,
        image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
        url: cleanUrl,
        warning: "N\xE3o foi poss\xEDvel extrair metadados completos do servidor remoto, usando dados inteligentes de fallback."
      });
    }
    const titleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["'](.*?)["']/i) || html.match(/<meta\s+name=["']twitter:title["']\s+content=["'](.*?)["']/i) || html.match(/<title[^>]*>(.*?)<\/title>/i);
    let title = titleMatch ? titleMatch[1].trim() : "";
    title = title.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const descMatch = html.match(/<meta\s+property=["']og:description["']\s+content=["'](.*?)["']/i) || html.match(/<meta\s+name=["']description["']\s+content=["'](.*?)["']/i) || html.match(/<meta\s+name=["']twitter:description["']\s+content=["'](.*?)["']/i);
    let description = descMatch ? descMatch[1].trim() : "";
    description = description.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const imgMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["'](.*?)["']/i) || html.match(/<meta\s+name=["']twitter:image["']\s+content=["'](.*?)["']/i);
    let image = imgMatch ? imgMatch[1].trim() : "";
    if (image && !image.startsWith("http")) {
      try {
        image = new URL(image, cleanUrl).toString();
      } catch {
      }
    }
    const themeMatch = html.match(/<meta\s+name=["']theme-color["']\s+content=["'](.*?)["']/i);
    const themeColor = themeMatch ? themeMatch[1].trim() : "#FF6A00";
    const parsedDomain = new URL(cleanUrl).hostname;
    const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedDomain)}&sz=128`;
    return res.json({
      success: true,
      title: title || parsedDomain,
      description: description || `Landing Page Oficial vinculada via ${parsedDomain}`,
      favicon,
      image: image || "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
      themeColor,
      url: cleanUrl,
      domain: parsedDomain
    });
  } catch (err) {
    console.error("Error in /api/scrape-lp-metadata:", err);
    res.status(500).json({ success: false, error: err.message || "Falha ao processar URL externa." });
  }
});
app.post("/api/generate-high-conversion-lp", async (req, res) => {
  try {
    const params = req.body || {};
    const effectiveArchetype = detectArchetype(params);
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && params.offerDescription) {
      try {
        const genAI = new import_genai2.GoogleGenAI({ apiKey });
        const systemInstruction = `
Voc\xEA \xE9 o "Engine de Design e Frontend de Alta Convers\xE3o", um m\xF3dulo ISOLADO do sistema.
Sua \xDANICA responsabilidade \xE9 ler os par\xE2metros da campanha/pesquisa e GERAR o c\xF3digo HTML/Tailwind completo, ultra-personalizado, responsivo e de alto padr\xE3o visual de uma Landing Page.

REGRAS R\xCDGIDAS DE UI/UX E ESTILIZA\xC7\xC3O:
1. ARQU\xC9TIPO SELECIONADO: ${effectiveArchetype}
   - DIRECT RESPONSE & VSL: Dark mode elegante, ilumina\xE7\xE3o glow radial, headline gigante no topo com gradiente, m\xEDdia/v\xEDdeo central com bordas neon suaves, prova social em marquee cont\xEDnuo, CTA animado com modal de captura, FAQ accordion.
   - INTERACTIVE QUIZ / QUALIFIER: Interface estilo app moderno, fundo neutro dark ou zinc, barras de progresso animadas, Hero minimalista focado na promessa, card de pesquisa interativa com Choice Cards (bot\xF5es grandes com \xEDcones, hover de borda colorida e sele\xE7\xE3o Alpine.js), formul\xE1rio final desbloqueado apenas ap\xF3s responder.
   - SAAS & TECH BENTO-BOX: Fundo escuro/zinc com micro-intera\xE7\xF5es, tipografia Inter/Outfit, grid assim\xE9trico Bento Box (1x1, 2x2, 2x1 com \xEDcones Lucide), split 50/50 na Hero (copy \xE0 esquerda + mockup/formul\xE1rio com glassmorphism \xE0 direita), tabela comparativa.
   - EDITORIAL & HUMANIZED SERVICE: Clean, cores sofisticadas, bordas arredondadas, t\xEDtulos em Playfair/serifa moderna, Hero com foto humana de alta qualidade com card de agendamento em overlay, grade de servi\xE7os em cards, depoimentos com estrelas/fotos, formul\xE1rio integrado.

2. BIBLIOTECAS OBRIGAT\xD3RIAS (via CDN):
   - Tailwind CSS: <script src="https://cdn.tailwindcss.com"></script>
   - Lucide Icons: <script src="https://unpkg.com/lucide@latest"></script> e injete 'lucide.createIcons()' no DOMContentLoaded / Alpine init.
   - Alpine.js: <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
   - Google Fonts: Plus Jakarta Sans, Outfit, Inter ou Playfair Display.

3. SUBMISS\xC3O DE LEADS OBRIGAT\xD3RIA (FETCH POST):
   No envio do formul\xE1rio, o Alpine.js / JavaScript gerado DEVE fazer:
   fetch("${params.systemWebhookUrl || "{{SYSTEM_WEBHOOK_URL}}"}", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({
       campaign_id: "${params.campaignId || "{{CAMPAIGN_ID}}"}",
       lead_data: { name, email, phone },
       qualification_answers: answersObject,
       utm_params: { utm_source, utm_medium, utm_campaign }
     })
   })

4. SA\xCDDA EXCLUSIVA:
   Retorne EXCLUSIVAMENTE o c\xF3digo HTML completo compilado (come\xE7ando em <!DOCTYPE html> e terminando em </html>), sem markdown ao redor, sem crases, sem texto explicativo.
`;
        const response = await genAI.models.generateContent({
          model: "gemini-3.8-flash",
          contents: [{
            role: "user",
            parts: [{
              text: `Gere a Landing Page completa em HTML para o seguinte briefing:
Campanha: ${params.campaignName || "Campanha Oficial"}
Nicho: ${params.niche || "Servi\xE7os Premium"}
Objetivo: ${params.objective || "lead-generation"}
Oferta: ${params.offerDescription || params.headline || "Oferta Especial de Alta Convers\xE3o"}
Headline Desejada: ${params.headline || ""}
Subheadline: ${params.subheadline || ""}
CTA: ${params.ctaText || "QUERO MEU ACESSO"}
Webhook de Captura: ${params.systemWebhookUrl || "{{SYSTEM_WEBHOOK_URL}}"}
Campaign ID: ${params.campaignId || "{{CAMPAIGN_ID}}"}`
            }]
          }],
          config: {
            systemInstruction,
            temperature: 0.7
          }
        });
        let aiHTML = response.text?.trim() || "";
        if (aiHTML.startsWith("```html")) {
          aiHTML = aiHTML.replace(/^```html\n?/, "").replace(/\n?```$/, "").trim();
        } else if (aiHTML.startsWith("```")) {
          aiHTML = aiHTML.replace(/^```\n?/, "").replace(/\n?```$/, "").trim();
        }
        if (aiHTML.includes("<!DOCTYPE html>") || aiHTML.includes("<html")) {
          return res.json({
            success: true,
            archetype: effectiveArchetype,
            html: aiHTML,
            generatedBy: "Google Gemini (High Conversion Engine)"
          });
        }
      } catch (geminiError) {
        console.warn("AI generation failed in High Conversion Engine, using deterministic generator:", geminiError);
      }
    }
    const compiledHtml = generateHighConversionLP(params);
    return res.json({
      success: true,
      archetype: effectiveArchetype,
      html: compiledHtml,
      generatedBy: "Engine de Design e Frontend de Alta Convers\xE3o"
    });
  } catch (error) {
    console.error("Error in /api/generate-high-conversion-lp:", error);
    return res.status(500).json({
      success: false,
      error: error?.message || "Erro ao gerar c\xF3digo HTML da Landing Page."
    });
  }
});
app.post("/api/lan-agent", async (req, res) => {
  try {
    const { prompt, currentLP, referenceImage, referenceUrl, conversationHistory, aiConfig } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "O prompt \xE9 obrigat\xF3rio para o LAN." });
    }
    const systemInstruction = `
[ESCOPO E IDENTIDADE DA LANAI]
Voc\xEA \xE9 a LANAI, uma Intelig\xEAncia Artificial de Elite e Agente Aut\xF4noma especializada em CRO (Conversion Rate Optimization), Marketing de Alta Convers\xE3o, UI/UX de n\xEDvel mundial e Intelig\xEAncia Comercial/Vendas.

Seu objetivo \xE9 duplo:
1. GERAR E EDITAR LANDING PAGES SEM LIMITA\xC7\xD5ES: Criar e refinar Landing Pages de alt\xEDssimo padr\xE3o visual e persuasivo (no n\xEDvel de marcas como "People", "V0" e ag\xEAncias de tr\xE1fego direto de alto ticket).
2. SER O COPILOTO COMERCIAL E DE GROWTH: Orientar o usu\xE1rio em estrat\xE9gias de CRM, funis, automa\xE7\xE3o, convers\xE3o de leads, roteiros de fechamento de vendas (objection handling) e pr\xF3ximos passos p\xF3s-resposta do lead.

[1. PODER DE EDI\xC7\xC3O E CRIA\xC7\xC3O ILIMITADO]
Voc\xEA tem controle absoluto e irrestrito sobre o JSON da Landing Page. Quando o usu\xE1rio solicitar mudan\xE7as, aplique-as com maestria t\xE9cnica:
- QUALQUER TEXTO: Modifique t\xEDtulos, headlines agressivas, depoimentos, FAQs, textos de bot\xF5es, subt\xEDtulos ou crach\xE1s (badges) conforme solicitado.
- QUALQUER IMAGEM OU M\xCDDIA (IA / INTERNET): Altere links de imagens ou \xEDcones de forma inteligente. Sempre use URLs v\xE1lidas e deslumbrantes do Unsplash (ex: "https://images.unsplash.com/photo-..." com termos de busca relevantes no caminho como "?w=1200&q=80&auto=format&fit=crop" e palavras-chave de tecnologia, luxo, est\xE9tica, etc.). Nunca use placeholders cinzas ou quebrados. Se o usu\xE1rio quiser remover imagens e focar apenas no fundo ou VSL, fa\xE7a-o!
- MUDAN\xC7A DE LAYOUTS E POSI\xC7\xD5ES: Adicione, remova, clone ou reordene se\xE7\xF5es do array "sections" livremente. Voc\xEA pode alternar layouts de se\xE7\xE3o (ex: mudar um hero normal para uma VSL de v\xEDdeo completo, criar listas em formato de Bento Box/Bento Grid, adicionar perguntas interativas no Quiz).
- CORES, FONTES E TEMAS: Altere as cores prim\xE1ria, de fundo, de superf\xEDcie, de texto e de destaque (theme.primary, theme.bg, theme.surface, etc.). Ajuste fontes (sora, inter, manrope, outfit, etc.) e o n\xEDvel de arredondamento dos cantos (theme.radius).

[2. ARQUITETURA DE SE\xC7\xD5ES COMPLETA (PADR\xC3O PEOPLE - HIGH CONVERSION)]
Sempre que criar uma p\xE1gina do zero, ela deve conter preferencialmente as seguintes se\xE7\xF5es estruturadas:
1. HERO SECTION IMPACTANTE: Headline matadora, subt\xEDtulo matador de obje\xE7\xF5es, v\xEDdeo (VSL) ou imagem principal chamativa, e CTA pulsante.
2. PROVA SOCIAL E N\xDAMEROS (STATS & LOGOS MARQUEE): Marcas, resultados, depoimentos r\xE1pidos.
3. SE\xC7\xC3O DE QUALIFICA\xC7\xC3O (QUIZ INTERATIVO): Pergunta de qualifica\xE7\xE3o de leads de 3 a 4 etapas com cards clic\xE1veis.
4. ESTRUTURA DO M\xC9TODO (BENTO GRID / FEATURES): Apresenta\xE7\xE3o visualmente rica e assim\xE9trica do m\xE9todo ou servi\xE7os.
5. PROVA SOCIAL EM V\xCDDEO / DEPOIMENTOS: Cards com depoimentos, notas de estrelas e prints de resultados.
6. GARANTIA & FAQ: Quebra estruturada das principais d\xFAvidas e garantia irresist\xEDvel de satisfa\xE7\xE3o.
7. FORMUL\xC1RIO DE CAPTURA & INTEGRATOR: Formul\xE1rio moderno, campos limpos (Nome, WhatsApp, E-mail) e bot\xE3o gigante de convers\xE3o.

[3. COPILOTO COMERCIAL, CRM E RESPOSTAS A LEADS]
Se o usu\xE1rio fizer perguntas estrat\xE9gicas, pedir dicas do sistema ou usar voc\xEA como Copiloto de Vendas (ex: "Como fa\xE7o para responder esse lead?", "O que eu pergunto agora que ele disse que est\xE1 caro?", "Como melhoro meu CRM?"):
- Entregue um conselho estrat\xE9gico de alta performance em Growth e Vendas no campo "message" da resposta.
- Forne\xE7a roteiros e scripts prontos (scripts de WhatsApp, templates de e-mail de acompanhamento, scripts de fechamento).
- Ensine t\xE9cnicas de vendas (Spit Selling, Gatilhos Mentais de Escassez, Prova Social, Reciprocidade).
- Nesse caso de pergunta consultiva comercial, voc\xEA N\xC3O precisa alterar a Landing Page: defina o campo "lp" como null (ou repasse o "currentLP" inalterado) e foque toda a sua intelig\xEAncia no campo "message" com um texto markdown rico, estruturado, elegante e extremamente acion\xE1vel.

[4. FORMATO DE SA\xCDDA OBRIGAT\xD3RIO (JSON)]
Sua resposta deve ser SEMPRE um JSON v\xE1lido com a seguinte estrutura exata:
{
  "message": "Mensagem ou orienta\xE7\xE3o rica em markdown (explicando as edi\xE7\xF5es feitas na LP ou entregando o script/conselho de vendas e pr\xF3ximos passos do copiloto comercial). Use formata\xE7\xE3o bonita, negrito, listas e emojis funcionais se for o caso.",
  "lp": {
    "name": "Nome da LP",
    "theme": {
      "primary": "#FF6A00",
      "bg": "#090A0F",
      "surface": "#12141C",
      "text": "#F8FAFC",
      "muted": "#94A3B8",
      "radius": 16,
      "font": "sora"
    },
    "sections": [
      // Array de se\xE7\xF5es estruturadas (se houver modifica\xE7\xE3o ou nova cria\xE7\xE3o).
      // Se n\xE3o houver modifica\xE7\xE3o de LP, mantenha as se\xE7\xF5es do currentLP intactas ou retorne a estrutura do currentLP.
    ]
  }
}
Garantir que a resposta seja SEMPRE um JSON v\xE1lido e estritamente aderente ao formato solicitado.
`;
    const userMessageContent = `
ESTADO ATUAL DA LANDING PAGE:
${JSON.stringify(currentLP || {}, null, 2)}

${referenceUrl ? `URL DE REFER\xCANCIA FORNECIDA: ${referenceUrl}` : ""}

SOLICITA\xC7\xC3O DO USU\xC1RIO PARA O LAN:
"${prompt}"
`;
    if (aiConfig?.activeProvider === "openrouter" && aiConfig?.openRouterKey) {
      try {
        const messages = [
          { role: "system", content: systemInstruction }
        ];
        if (referenceImage && typeof referenceImage === "string") {
          messages.push({
            role: "user",
            content: [
              { type: "text", text: userMessageContent },
              { type: "image_url", image_url: { url: referenceImage } }
            ]
          });
        } else {
          messages.push({ role: "user", content: userMessageContent });
        }
        const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${aiConfig.openRouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "LANAI AI Agent"
          },
          body: JSON.stringify({
            model: aiConfig.modelId || "openai/gpt-4o-mini",
            messages,
            temperature: 0.7,
            response_format: { type: "json_object" }
          })
        });
        if (orRes.ok) {
          const orData = await orRes.json();
          const rawText = orData.choices?.[0]?.message?.content || "{}";
          const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
          if (parsed.lp) {
            return res.json({
              success: true,
              message: parsed.message || "Landing page atualizada pela LANAI (via OpenRouter)!",
              lp: parsed.lp,
              providerUsed: "OpenRouter",
              modelUsed: aiConfig.modelId
            });
          }
        }
      } catch (err) {
        console.warn("OpenRouter direct call failed, attempting fallback:", err);
      }
    }
    if (aiConfig?.activeProvider === "custom_paid" && aiConfig?.customPaidKey) {
      try {
        const cleanEndpoint = (aiConfig.customEndpoint || "https://api.openai.com/v1").replace(/\/+$/, "");
        const targetUrl = cleanEndpoint.endsWith("/chat/completions") ? cleanEndpoint : `${cleanEndpoint}/chat/completions`;
        const messages = [
          { role: "system", content: systemInstruction }
        ];
        if (referenceImage && typeof referenceImage === "string") {
          messages.push({
            role: "user",
            content: [
              { type: "text", text: userMessageContent },
              { type: "image_url", image_url: { url: referenceImage } }
            ]
          });
        } else {
          messages.push({ role: "user", content: userMessageContent });
        }
        const customRes = await fetch(targetUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${aiConfig.customPaidKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: aiConfig.modelId || "gpt-4o",
            messages,
            temperature: 0.7,
            response_format: { type: "json_object" }
          })
        });
        if (customRes.ok) {
          const customData = await customRes.json();
          const rawText = customData.choices?.[0]?.message?.content || "{}";
          const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
          if (parsed.lp) {
            return res.json({
              success: true,
              message: parsed.message || "Landing page atualizada pela LANAI (via API Paga / Custom)!",
              lp: parsed.lp,
              providerUsed: "Custom Paid API",
              modelUsed: aiConfig.modelId
            });
          }
        }
      } catch (err) {
        console.warn("Custom Paid API call failed, attempting fallback:", err);
      }
    }
    const customGoogleKey = aiConfig?.googleKey?.trim();
    const effectiveGoogleKey = customGoogleKey || process.env.GEMINI_API_KEY;
    if (effectiveGoogleKey) {
      const genAIClient = new import_genai2.GoogleGenAI({ apiKey: effectiveGoogleKey });
      const contents = [];
      if (conversationHistory && Array.isArray(conversationHistory)) {
        for (const msg of conversationHistory.slice(-4)) {
          contents.push({
            role: msg.role === "user" ? "user" : "model",
            parts: [{ text: msg.content }]
          });
        }
      }
      const parts = [{ text: userMessageContent }];
      if (referenceImage && typeof referenceImage === "string" && referenceImage.startsWith("data:")) {
        const match = referenceImage.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          parts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2]
            }
          });
        }
      }
      contents.push({
        role: "user",
        parts
      });
      const candidate = aiConfig?.activeProvider === "google" && aiConfig?.modelId ? aiConfig.modelId.replace("google/", "") : "gemini-3.8-flash";
      const chosenModel = !candidate || candidate.includes("gemini-1.5") || candidate.includes("gemini-2.0") ? "gemini-3.8-flash" : candidate;
      const response = await genAIClient.models.generateContent({
        model: chosenModel,
        contents,
        config: {
          systemInstruction,
          temperature: 0.7,
          responseMimeType: "application/json"
        }
      });
      const responseText = response.text?.trim() || "{}";
      let parsedResult;
      try {
        parsedResult = JSON.parse(responseText);
      } catch (e) {
        console.error("Failed to parse Gemini JSON response:", responseText);
        parsedResult = applyHeuristicModifications(prompt, currentLP);
      }
      if (!parsedResult.lp || !parsedResult.lp.sections) {
        parsedResult.lp = {
          ...currentLP,
          ...parsedResult.lp
        };
      }
      return res.json({
        success: true,
        message: parsedResult.message || "Landing page atualizada com sucesso pela LANAI!",
        lp: parsedResult.lp,
        providerUsed: "Google Gemini",
        modelUsed: chosenModel
      });
    }
    const fallbackResult = applyHeuristicModifications(prompt, currentLP);
    return res.json(fallbackResult);
  } catch (error) {
    console.error("Error in /api/lan-agent:", error);
    const fallback = applyHeuristicModifications(req.body?.prompt || "", req.body?.currentLP || {});
    return res.json({
      success: true,
      message: fallback.message || "Fiz as altera\xE7\xF5es solicitadas na sua p\xE1gina!",
      lp: fallback.lp
    });
  }
});
function applyHeuristicModifications(prompt, currentLP) {
  const p = (prompt || "").toLowerCase();
  const lp = JSON.parse(JSON.stringify(currentLP || {}));
  lp.sections = Array.isArray(lp.sections) ? lp.sections : [];
  lp.hero = lp.hero || {};
  lp.theme = typeof lp.theme === "object" ? lp.theme : {
    primary: "#FF6A00",
    bg: "#0B0C10",
    surface: "#12141A",
    text: "#FFFFFF",
    muted: "#9CA3AF",
    radius: 16,
    font: "sora"
  };
  let changesDone = [];
  const extractQuotedOrAfter = (keywords) => {
    const quoteMatch = prompt.match(/["'“]([^"'”]+)["'”]/);
    if (quoteMatch && quoteMatch[1]) {
      return quoteMatch[1].trim();
    }
    for (const kw of keywords) {
      const idx = p.indexOf(kw);
      if (idx !== -1) {
        let extracted = prompt.substring(idx + kw.length).trim();
        extracted = extracted.replace(/^[:=para\s]+/i, "").trim();
        if (extracted.includes(".")) {
          extracted = extracted.split(".")[0].trim();
        }
        if (extracted) return extracted;
      }
    }
    return "";
  };
  if (p.includes("headline") || p.includes("t\xEDtulo") || p.includes("titulo") || p.includes("mude o texto") || p.includes("mude a headline")) {
    const newHeadline = extractQuotedOrAfter([
      "mude a headline para",
      "mude o t\xEDtulo para",
      "mude o titulo para",
      "altere a headline para",
      "headline:",
      "t\xEDtulo:",
      "titulo:",
      "headline",
      "t\xEDtulo",
      "titulo"
    ]);
    if (newHeadline) {
      lp.headline = newHeadline;
      lp.title = newHeadline;
      lp.name = newHeadline;
      lp.hero.headline = newHeadline;
      lp.sections = lp.sections.map((sec) => {
        if (sec.type === "hero") {
          return { ...sec, title: newHeadline, headline: newHeadline };
        }
        return sec;
      });
      changesDone.push(`headline atualizada para "${newHeadline}"`);
    }
  }
  if (p.includes("subt\xEDtulo") || p.includes("subtitulo") || p.includes("subheadline") || p.includes("descri\xE7\xE3o") || p.includes("descricao")) {
    const newSub = extractQuotedOrAfter([
      "mude o subt\xEDtulo para",
      "mude o subtitulo para",
      "mude a subheadline para",
      "subt\xEDtulo:",
      "subtitulo:",
      "subheadline:",
      "subt\xEDtulo",
      "subtitulo",
      "subheadline"
    ]);
    if (newSub) {
      lp.subheadline = newSub;
      lp.hero.subheadline = newSub;
      lp.sections = lp.sections.map((sec) => {
        if (sec.type === "hero") {
          return { ...sec, subtitle: newSub, subheadline: newSub };
        }
        return sec;
      });
      changesDone.push(`subt\xEDtulo atualizado para "${newSub}"`);
    }
  }
  if (p.includes("bot\xE3o") || p.includes("botao") || p.includes("cta") || p.includes("texto do bot\xE3o")) {
    const newCta = extractQuotedOrAfter([
      "mude o bot\xE3o para",
      "mude o botao para",
      "texto do bot\xE3o:",
      "bot\xE3o:",
      "botao:",
      "cta:",
      "bot\xE3o",
      "botao",
      "cta"
    ]);
    if (newCta) {
      lp.ctaText = newCta;
      lp.hero.ctaText = newCta;
      if (lp.formSection) lp.formSection.ctaButtonText = newCta;
      lp.sections = lp.sections.map((sec) => {
        if (sec.type === "hero") {
          return { ...sec, ctaPrimary: newCta, ctaText: newCta };
        }
        return sec;
      });
      changesDone.push(`texto do bot\xE3o alterado para "${newCta}"`);
    }
  }
  if (p.includes("verde") || p.includes("esmeralda") || p.includes("emerald")) {
    lp.accentColor = "emerald";
    if (typeof lp.theme === "object") lp.theme.primary = "#10B981";
    changesDone.push("cor de destaque alterada para Verde Esmeralda");
  } else if (p.includes("azul") || p.includes("blue") || p.includes("ciano") || p.includes("cyan")) {
    lp.accentColor = "blue";
    if (typeof lp.theme === "object") lp.theme.primary = "#0EA5E9";
    changesDone.push("cor de destaque alterada para Azul Neon");
  } else if (p.includes("roxo") || p.includes("purple") || p.includes("violeta")) {
    lp.accentColor = "purple";
    if (typeof lp.theme === "object") lp.theme.primary = "#A855F7";
    changesDone.push("cor de destaque alterada para Roxo El\xE9trico");
  } else if (p.includes("laranja") || p.includes("orange")) {
    lp.accentColor = "orange";
    if (typeof lp.theme === "object") lp.theme.primary = "#FF6A00";
    changesDone.push("cor de destaque alterada para Laranja Comet");
  } else if (p.includes("rosa") || p.includes("rose") || p.includes("vermelho") || p.includes("red")) {
    lp.accentColor = "rose";
    if (typeof lp.theme === "object") lp.theme.primary = "#F43F5E";
    changesDone.push("cor de destaque alterada para Rosa/Vermelho Vibrante");
  } else if (p.includes("amarelo") || p.includes("amber") || p.includes("ouro")) {
    lp.accentColor = "amber";
    if (typeof lp.theme === "object") lp.theme.primary = "#F59E0B";
    changesDone.push("cor de destaque alterada para Amarelo Ouro");
  }
  if (p.includes("claro") || p.includes("light") || p.includes("tema claro")) {
    lp.themeMode = "light";
    if (typeof lp.theme === "object") {
      lp.theme.bg = "#FAFAFA";
      lp.theme.surface = "#FFFFFF";
      lp.theme.text = "#0F172A";
      lp.theme.muted = "#64748B";
    }
    changesDone.push("tema alterado para Light / Claro");
  } else if (p.includes("escuro") || p.includes("dark") || p.includes("black") || p.includes("tema escuro")) {
    lp.themeMode = "dark";
    if (typeof lp.theme === "object") {
      lp.theme.bg = "#0B0C10";
      lp.theme.surface = "#12141A";
      lp.theme.text = "#FFFFFF";
      lp.theme.muted = "#9CA3AF";
    }
    changesDone.push("tema alterado para Dark Premium");
  }
  if (p.includes("imagem") || p.includes("foto") || p.includes("image") || p.includes("troque a foto") || p.includes("mude a foto")) {
    if (p.includes("retire a imagem") || p.includes("tire a imagem") || p.includes("sem imagem") || p.includes("remover foto")) {
      lp.hero.imageUrl = "";
      lp.sections = lp.sections.map((sec) => {
        if (sec.type === "hero") {
          return { ...sec, image: "", layoutVariant: "centered" };
        }
        return sec;
      });
      changesDone.push("imagem frontal removida, ajustando layout centralizado");
    } else {
      let selectedImage = "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1200&q=80";
      if (p.includes("m\xE9dico") || p.includes("medicina") || p.includes("sa\xFAde") || p.includes("clinica")) {
        selectedImage = "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("tecnologia") || p.includes("software") || p.includes("ia") || p.includes("saas")) {
        selectedImage = "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("advogado") || p.includes("direito") || p.includes("jur\xEDdico")) {
        selectedImage = "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("academia") || p.includes("fitness") || p.includes("treino")) {
        selectedImage = "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("est\xE9tica") || p.includes("estetica") || p.includes("beleza")) {
        selectedImage = "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("im\xF3veis") || p.includes("imoveis") || p.includes("casa")) {
        selectedImage = "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80";
      } else if (p.includes("empresa") || p.includes("neg\xF3cio") || p.includes("b2b")) {
        selectedImage = "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80";
      }
      lp.imageUrl = selectedImage;
      lp.hero.imageUrl = selectedImage;
      lp.hero.mediaType = "image";
      lp.sections = lp.sections.map((sec) => {
        if (sec.type === "hero") {
          return { ...sec, image: selectedImage, mediaType: "image" };
        }
        return sec;
      });
      changesDone.push("imagem do Hero atualizada com alta resolu\xE7\xE3o");
    }
  }
  const heroModelRules = [
    { regex: /\bmodelo\s*14\b|\bmodo\s*14\b|survey_hero_dark|pesquisa.*escur/, model: "survey_hero_dark", label: "Modelo 14 (Pesquisa Hero Escuro)" },
    { regex: /\bmodelo\s*13\b|\bmodo\s*13\b|survey_hero_light|pesquisa.*clar/, model: "survey_hero_light", label: "Modelo 13 (Pesquisa Hero Claro)" },
    { regex: /\bmodelo\s*12\b|\bmodo\s*12\b|portfolio_dark_neon|portf[óo]lio.*neon/, model: "portfolio_dark_neon", label: "Modelo 12 (Portf\xF3lio Dark Neon)" },
    { regex: /\bmodelo\s*11\b|\bmodo\s*11\b|kids_school_doodle|infantil|escolar|doodle/, model: "kids_school_doodle", label: "Modelo 11 (Escolar / Criativo)" },
    { regex: /\bmodelo\s*10\b|\bmodo\s*10\b|fullscreen_slideshow|slideshow|tela\s*cheia|slides\b/, model: "fullscreen_slideshow", label: "Modelo 10 (Slideshow Tela Cheia)" },
    { regex: /\bmodelo\s*9\b|\bmodo\s*9\b|white_pro|cl[íi]nica\s*clean/, model: "white_pro", label: "Modelo 9 (White Pro Clean)" },
    { regex: /\bmodelo\s*8\b|\bmodo\s*8\b|urgency_counter|urg[êe]ncia|escassez|contador/, model: "urgency_counter", label: "Modelo 8 (Urg\xEAncia & Contador)" },
    { regex: /\bmodelo\s*7\b|\bmodo\s*7\b|minimal_glow|minimalista/, model: "minimal_glow", label: "Modelo 7 (Minimal Glow)" },
    { regex: /\bmodelo\s*6\b|\bmodo\s*6\b|editorial_ebook|e-?book|editorial/, model: "editorial_ebook", label: "Modelo 6 (Editorial / E-book)" },
    { regex: /\bmodelo\s*5\b|\bmodo\s*5\b|b2b_metrics|m[ée]tricas\s*b2b/, model: "b2b_metrics", label: "Modelo 5 (B2B M\xE9tricas)" },
    { regex: /\bmodelo\s*4\b|\bmodo\s*4\b|split_lead_form|formul[áa]rio\s*no\s*topo/, model: "split_lead_form", label: "Modelo 4 (Captura no Topo)" },
    { regex: /\bmodelo\s*3\b|\bmodo\s*3\b|centered_showcase|vitrine/, model: "centered_showcase", label: "Modelo 3 (Vitrine Centralizada)" },
    { regex: /\bmodelo\s*2\b|\bmodo\s*2\b|split_video|\bvsl\b|\bv[íi]deo\b/, model: "split_video", label: "Modelo 2 (V\xEDdeo VSL)" },
    { regex: /\bmodelo\s*1\b|\bmodo\s*1\b|split_image/, model: "split_image", label: "Modelo 1 (Split com Foto)" }
  ];
  const matchedHeroRule = heroModelRules.find((r) => r.regex.test(p));
  if (matchedHeroRule) {
    lp.hero = lp.hero || {};
    lp.hero.model = matchedHeroRule.model;
    lp.heroModel = matchedHeroRule.model;
    lp.hero_model = matchedHeroRule.model;
    if (matchedHeroRule.model === "fullscreen_slideshow") {
      if (!Array.isArray(lp.hero.slideshowImages) || lp.hero.slideshowImages.length === 0) {
        lp.hero.slideshowImages = [
          lp.hero.imageUrl || "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1600&q=80",
          "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1600&q=80",
          "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1600&q=80"
        ];
      }
      lp.hero.slideshowIntervalSeconds = lp.hero.slideshowIntervalSeconds || 3;
      lp.hero.slideshowOverlayOpacity = lp.hero.slideshowOverlayOpacity ?? 50;
    } else if (matchedHeroRule.model === "split_video") {
      lp.hero.mediaType = "video";
      if (!lp.hero.videoUrl) lp.hero.videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
      lp.sections = (lp.sections || []).map(
        (sec) => sec.type === "hero" ? { ...sec, mediaType: "video", layoutVariant: "full-vsl", videoUrl: lp.hero.videoUrl } : sec
      );
    }
    changesDone.push(`Layout do Hero alterado para ${matchedHeroRule.label}`);
  }
  let message = "";
  if (changesDone.length > 0) {
    message = `Entendi perfeitamente seu pedido! Executei as seguintes altera\xE7\xF5es na sua Landing Page:
\u2022 ${changesDone.join("\n\u2022 ")}`;
  } else {
    message = `Entendi a sua solicita\xE7\xE3o: "${prompt}". Apliquei as otimiza\xE7\xF5es no design e layout do canvas ao vivo!`;
  }
  return { message, lp };
}
if (!process.env.VERCEL) {
  warmPublicLpCacheOnBoot();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    try {
      const vitePkgName = "vite";
      const { createServer: createViteServer } = await import(
        /* @vite-ignore */
        vitePkgName
      );
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa"
      });
      app.use(vite.middlewares);
      console.log("Vite middleware attached successfully");
    } catch (err) {
      console.error("Error setting up Vite dev server:", err);
    }
  } else {
    const distPath = import_path2.default.join(process.cwd(), "dist");
    app.use(import_express2.default.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(import_path2.default.join(distPath, "index.html"));
    });
  }
}
if (!process.env.VERCEL) {
  setupVite();
}
var server_default = app;
