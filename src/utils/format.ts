export type CurrencyCode = "USD" | "EUR" | "GBP" | "NGN";

export const USD_TO_NGN = 1380;

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
};

export function formatCurrency(
  value: number,
  currency: CurrencyCode,
  compact = false
): string {
  const sym = CURRENCY_SYMBOLS[currency];
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${sym}${(abs / 1_000_000_000).toFixed(2)}B`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${sym}${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}${sym}${Math.round(abs / 1_000).toLocaleString("en-US")}k`;
    }
  }

  return `${sign}${sym}${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatPct(value: number | null, decimals = 0): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(decimals)}%`;
}

export function encodeStateToHash(state: unknown): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `#state=${btoa(binary)}`;
}

export function decodeStateFromHash<T>(hash: string): T | null {
  try {
    if (!hash.startsWith("#state=")) return null;
    const b64 = hash.slice("#state=".length);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}
