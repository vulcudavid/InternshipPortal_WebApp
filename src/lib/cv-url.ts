/**
 * Validare strictă pentru link-uri externe de CV (protecție open redirect & XSS).
 * Impune exclusiv protocolul https:// și respinge host-uri locale sau credențiale în URL.
 */

const BLOCKED_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

export function validateExternalCvUrl(rawUrl: string): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    throw new Error("Adresa URL a CV-ului este obligatorie.");
  }

  if (trimmed.startsWith("//")) {
    throw new Error("Link-ul CV trebuie să înceapă explicit cu https://.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Adresa URL introdusă pentru CV este invalidă.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Link-ul extern pentru CV trebuie să folosească exclusiv protocolul securizat https://.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Link-ul CV nu poate conține credențiale în URL.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTS.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  ) {
    throw new Error("Link-ul CV nu poate indica o adresă locală sau internă.");
  }

  return parsed.toString();
}
