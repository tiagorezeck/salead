// =========================================================================
// FILA OFFLINE PERSISTENTE (IndexedDB) + BACKUP LOCAL (Chrome/Edge)
// Sobrevive a quedas de rede, picos 429/503 e fechamento de aba em
// desktop e celulares (Chrome, Edge, Safari, Firefox).
// =========================================================================

export interface OfflineQueueItem {
  id: string; // requestId único (idempotência)
  action: string;
  label: string;
  payload: Record<string, any>;
  targetUrl?: string;
  apiToken?: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

type QueueListener = (items: OfflineQueueItem[]) => void;

const DB_NAME = "salead_offline_queue_v1";
const DB_VERSION = 1;
const STORE_QUEUE = "pending_requests";
const STORE_HANDLES = "local_backup_handles";
const FOLDER_HANDLE_KEY = "documents_backup_dir";

let listeners: QueueListener[] = [];
let cachedItems: OfflineQueueItem[] = [];
let isFlushing = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let autoFlushInitialized = false;

export function generateRequestId(prefix = "req"): string {
  const safePrefix = String(prefix || "req").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "req";
  const ts = Date.now().toString(36);
  let rand = "";
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      rand = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    } else if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const arr = new Uint8Array(6);
      crypto.getRandomValues(arr);
      rand = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {}
  if (!rand) {
    rand = Math.random().toString(36).slice(2, 12);
  }
  return `${safePrefix}_${ts}_${rand}`;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB indisponível neste ambiente."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Erro ao abrir IndexedDB."));
  });
}

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn([...cachedItems]);
    } catch {}
  }
}

export async function listOfflineRequests(): Promise<OfflineQueueItem[]> {
  if (!isIndexedDbAvailable()) return [...cachedItems];
  try {
    const db = await openDb();
    const items = await new Promise<OfflineQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const store = tx.objectStore(STORE_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    items.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    cachedItems = items;
    return [...items];
  } catch {
    return [...cachedItems];
  }
}

export function getCachedOfflineQueueCount(): number {
  return cachedItems.length;
}

export function subscribeOfflineQueue(listener: QueueListener): () => void {
  listeners.push(listener);
  listener([...cachedItems]);
  void listOfflineRequests().then(() => notifyListeners());
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export async function enqueueOfflineRequest(input: {
  action: string;
  label: string;
  payload: Record<string, any>;
  requestId?: string;
  targetUrl?: string;
  apiToken?: string;
  lastError?: string;
}): Promise<OfflineQueueItem> {
  const now = new Date().toISOString();
  const id = input.requestId || generateRequestId(input.action.toLowerCase());
  const item: OfflineQueueItem = {
    id,
    action: input.action,
    label: input.label,
    payload: {
      ...input.payload,
      requestId: id,
    },
    targetUrl: input.targetUrl,
    apiToken: input.apiToken,
    attempts: 0,
    lastError: input.lastError,
    createdAt: now,
    updatedAt: now,
  };

  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }

  cachedItems = [...cachedItems.filter((x) => x.id !== id), item];
  notifyListeners();
  return item;
}

export async function updateOfflineRequest(item: OfflineQueueItem): Promise<void> {
  const updated: OfflineQueueItem = {
    ...item,
    updatedAt: new Date().toISOString(),
  };
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).put(updated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }
  cachedItems = cachedItems.map((x) => (x.id === updated.id ? updated : x));
  notifyListeners();
}

export async function removeOfflineRequest(id: string): Promise<void> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }
  cachedItems = cachedItems.filter((x) => x.id !== id);
  notifyListeners();
}

export async function clearOfflineQueue(): Promise<void> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }
  cachedItems = [];
  notifyListeners();
}

export interface FlushResult {
  sent: number;
  failed: number;
  remaining: number;
}

export async function flushOfflineQueue(
  sender: (item: OfflineQueueItem) => Promise<boolean>
): Promise<FlushResult> {
  if (isFlushing) {
    return { sent: 0, failed: 0, remaining: cachedItems.length };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { sent: 0, failed: 0, remaining: cachedItems.length };
  }

  isFlushing = true;
  let sent = 0;
  let failed = 0;

  try {
    const items = await listOfflineRequests();
    for (const item of items) {
      try {
        const ok = await sender(item);
        if (ok) {
          await removeOfflineRequest(item.id);
          sent += 1;
        } else {
          failed += 1;
          await updateOfflineRequest({
            ...item,
            attempts: item.attempts + 1,
            lastError: "Servidor temporariamente indisponível.",
          });
        }
      } catch (err: any) {
        failed += 1;
        await updateOfflineRequest({
          ...item,
          attempts: item.attempts + 1,
          lastError: String(err?.message || "Falha de conexão"),
        });
        // Pequeno jitter para evitar rajada coordenada em 100+ abas voltando online juntas
        await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 800)));
      }
    }
    const remaining = (await listOfflineRequests()).length;
    notifyListeners();
    return { sent, failed, remaining };
  } finally {
    isFlushing = false;
  }
}

export function initOfflineQueueAutoFlush(
  sender: (item: OfflineQueueItem) => Promise<boolean>
): void {
  if (typeof window === "undefined" || autoFlushInitialized) return;
  autoFlushInitialized = true;

  const scheduleFlush = (delayMs: number) => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      void flushOfflineQueue(sender).then((res) => {
        if (res.remaining > 0) {
          // Backoff suave com jitter
          scheduleFlush(Math.min(120000, 25000 + Math.floor(Math.random() * 15000)));
        }
      });
    }, delayMs);
  };

  window.addEventListener("online", () => {
    scheduleFlush(1000 + Math.floor(Math.random() * 2000));
  });

  // Tentativa inicial silenciosa após o boot
  void listOfflineRequests().then((items) => {
    notifyListeners();
    if (items.length > 0) {
      scheduleFlush(3500 + Math.floor(Math.random() * 2000));
    }
  });

  // Checagem periódica leve
  window.setInterval(() => {
    if (cachedItems.length > 0 && navigator.onLine !== false) {
      void flushOfflineQueue(sender);
    }
  }, 45000);
}

// =========================================================================
// BACKUP LOCAL EM PASTA DO SISTEMA (Chrome / Edge Desktop)
// Fallback universal via downloadOfflineReceipt em celulares/Safari/Firefox
// =========================================================================

export function isLocalFolderBackupSupported(): boolean {
  return typeof window !== "undefined" && typeof (window as any).showDirectoryPicker === "function";
}

export async function connectLocalBackupFolder(): Promise<{ name: string } | null> {
  if (!isLocalFolderBackupSupported()) {
    throw new Error(
      "Seu navegador não permite gravação automática em pasta local. Use o botão Baixar Backup Offline (funciona em qualquer celular ou navegador)."
    );
  }
  const handle = await (window as any).showDirectoryPicker({ mode: "readwrite" });
  if (!handle) return null;

  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_HANDLES, "readwrite");
        tx.objectStore(STORE_HANDLES).put(handle, FOLDER_HANDLE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }
  try {
    localStorage.setItem("salead_local_backup_folder_name", handle.name || "Pasta Local");
  } catch {}
  return { name: handle.name || "Pasta Local" };
}

export function getConnectedLocalFolderName(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem("salead_local_backup_folder_name");
  } catch {
    return null;
  }
}

export async function disconnectLocalBackupFolder(): Promise<void> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_HANDLES, "readwrite");
        tx.objectStore(STORE_HANDLES).delete(FOLDER_HANDLE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }
  try {
    localStorage.removeItem("salead_local_backup_folder_name");
  } catch {}
}

export async function writeBackupFileToLocalFolder(
  fileName: string,
  data: unknown
): Promise<boolean> {
  if (!isIndexedDbAvailable() || !isLocalFolderBackupSupported()) return false;
  try {
    const db = await openDb();
    const handle = await new Promise<any>((resolve) => {
      const tx = db.transaction(STORE_HANDLES, "readonly");
      const req = tx.objectStore(STORE_HANDLES).get(FOLDER_HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (!handle) return false;

    const perm =
      typeof handle.queryPermission === "function"
        ? await handle.queryPermission({ mode: "readwrite" })
        : "granted";
    if (perm !== "granted") {
      return false;
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileHandle = await handle.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(
      typeof data === "string" ? data : JSON.stringify(data, null, 2)
    );
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export function downloadOfflineReceipt(fileName: string, data: unknown): void {
  if (typeof window === "undefined") return;
  const safeName = fileName.endsWith(".json") ? fileName : `${fileName}.json`;
  const content = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
