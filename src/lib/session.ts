"use client";

export interface StoredSession {
  sessionToken: string;
  playerId: string;
}

const memorySessions = new Map<string, StoredSession>();

function key(code: string): string {
  return `world-seek:${code.toLowerCase()}`;
}

export function saveSession(code: string, s: StoredSession): void {
  const k = key(code);
  memorySessions.set(k, s);
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(k, JSON.stringify(s));
  } catch {
    // Private browsing / storage quota exceeded: memorySessions keeps the tab working.
  }
}

export function loadSession(code: string): StoredSession | null {
  const k = key(code);
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredSession;
        if (parsed && typeof parsed.sessionToken === "string" && typeof parsed.playerId === "string") {
          memorySessions.set(k, parsed);
          return parsed;
        }
      }
    } catch {
      // Fall back to in-memory session when storage is blocked or malformed.
    }
  }
  return memorySessions.get(k) ?? null;
}

export function clearSession(code: string): void {
  const k = key(code);
  memorySessions.delete(k);
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(k);
  } catch {
    // Ignore storage removal errors.
  }
}
