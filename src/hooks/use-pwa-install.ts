import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export const PWA_DISMISSED_KEY = "salead_pwa_prompt_dismissed";
export const PWA_SNOOZED_KEY = "salead_pwa_prompt_snoozed";
const PWA_PREFS_EVENT = "salead_pwa_prefs_changed";
const PWA_PROMPT_EVENT = "salead_pwa_prompt_changed";

// Compartilha o evento beforeinstallprompt entre header, popup e Configurações
// para que o prompt nativo não se perca ao trocar de rota.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedPromptListenersAttached = false;

function ensureGlobalPromptListener() {
  if (typeof window === "undefined" || sharedPromptListenersAttached) return;
  sharedPromptListenersAttached = true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(PWA_PROMPT_EVENT));
  });

  window.addEventListener("appinstalled", () => {
    sharedDeferredPrompt = null;
    window.dispatchEvent(new Event(PWA_PROMPT_EVENT));
  });
}

if (typeof window !== "undefined") {
  ensureGlobalPromptListener();
}

function readDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(PWA_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function readSnoozed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(PWA_SNOOZED_KEY) === "1";
  } catch {
    return false;
  }
}

function readStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function notifyPrefsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PWA_PREFS_EVENT));
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => sharedDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => readStandalone());
  const [isIOS, setIsIOS] = useState(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(() => readDismissed());
  const [isSnoozed, setIsSnoozed] = useState<boolean>(() => readSnoozed());

  useEffect(() => {
    if (typeof window === "undefined") return;
    ensureGlobalPromptListener();

    setIsInstalled(readStandalone());
    setDeferredPrompt(sharedDeferredPrompt);
    setIsDismissed(readDismissed());
    setIsSnoozed(readSnoozed());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsInstalled(e.matches || readStandalone());
    };

    const handlePromptChanged = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(readStandalone());
    };

    const handleAppInstalled = () => {
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    const handlePrefsChanged = () => {
      setIsDismissed(readDismissed());
      setIsSnoozed(readSnoozed());
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === PWA_DISMISSED_KEY || e.key === null) {
        setIsDismissed(readDismissed());
      }
    };

    window.addEventListener(PWA_PROMPT_EVENT, handlePromptChanged);
    window.addEventListener(PWA_PREFS_EVENT, handlePrefsChanged);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("storage", handleStorage);
    mediaQuery.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener(PWA_PROMPT_EVENT, handlePromptChanged);
      window.removeEventListener(PWA_PREFS_EVENT, handlePrefsChanged);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("storage", handleStorage);
      mediaQuery.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent = sharedDeferredPrompt ?? deferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === "accepted") {
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      window.dispatchEvent(new Event(PWA_PROMPT_EVENT));
      return true;
    }
    return false;
  };

  const dismissPermanently = () => {
    try {
      window.localStorage.setItem(PWA_DISMISSED_KEY, "1");
    } catch {
      // ignora erro de armazenamento bloqueado
    }
    setIsDismissed(true);
    notifyPrefsChanged();
  };

  const snoozeSession = () => {
    try {
      window.sessionStorage.setItem(PWA_SNOOZED_KEY, "1");
    } catch {
      // ignora erro de armazenamento bloqueado
    }
    setIsSnoozed(true);
    notifyPrefsChanged();
  };

  const resetDismiss = () => {
    try {
      window.localStorage.removeItem(PWA_DISMISSED_KEY);
      window.sessionStorage.removeItem(PWA_SNOOZED_KEY);
    } catch {
      // ignora erro de armazenamento bloqueado
    }
    setIsDismissed(false);
    setIsSnoozed(false);
    notifyPrefsChanged();
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isDismissed,
    isSnoozed,
    install,
    dismissPermanently,
    snoozeSession,
    resetDismiss,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
