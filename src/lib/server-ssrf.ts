import dns from "dns/promises";
import net from "net";

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  if (net.isIPv4(normalized)) {
    return isPrivateOrReservedIpv4(normalized);
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
      return true;
    }
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice("::ffff:".length);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    return false;
  }

  return true;
}

export async function validateSafePublicHttpUrl(
  rawUrl: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { ok: false, error: "URL ausente." };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Formato de URL inválido." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Apenas protocolos HTTP/HTTPS são permitidos." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Credenciais na URL não são permitidas." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { ok: false, error: "Host local ou interno não permitido." };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, error: "Endereço IP privado ou reservado não permitido." };
    }
    return { ok: true, url: parsed.toString() };
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (!Array.isArray(resolved) || resolved.length === 0) {
      return { ok: false, error: "Não foi possível resolver o host." };
    }
    for (const entry of resolved) {
      if (isPrivateOrReservedIp(entry.address)) {
        return { ok: false, error: "Destino aponta para rede privada ou reservada." };
      }
    }
  } catch {
    return { ok: false, error: "Falha ao validar resolução DNS do host." };
  }

  return { ok: true, url: parsed.toString() };
}

export function validateGoogleAppsScriptHost(
  rawUrl: string
): { ok: boolean; url?: string; error?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "A URL do Google Apps Script deve usar HTTPS." };
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== "script.google.com" && host !== "script.googleusercontent.com") {
      return {
        ok: false,
        error: "Host não permitido para o proxy do Drive. Use https://script.google.com/macros/s/.../exec",
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: "URL do Google Apps Script inválida." };
  }
}
