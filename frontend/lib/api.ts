const BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const CACHE_PREFIX = "curry_cache_";
const QUEUE_KEY = "curry_offline_queue";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

function detailToText(d: unknown): string {
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e: any) => `${(e.loc || []).slice(1).join(".")}: ${e.msg}`).join("; ");
  return "Request failed.";
}

function readCache<T>(path: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${path}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(path: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${CACHE_PREFIX}${path}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function queueOfflineWrite(path: string, init: RequestInit): void {
  if (typeof window === "undefined") return;
  try {
    const queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    queue.push({ path, method: init.method || "POST", body: init.body, queuedAt: new Date().toISOString() });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage errors
  }
}

async function flushOfflineQueue(): Promise<void> {
  if (typeof window === "undefined") return;
  const raw = localStorage.getItem(QUEUE_KEY);
  if (!raw) return;
  const queue = JSON.parse(raw);
  if (!Array.isArray(queue) || queue.length === 0) return;

  const remaining = [];
  for (const item of queue) {
    try {
      const res = await fetch(`${BASE}${item.path}`, {
        method: item.method,
        headers: { "Content-Type": "application/json" },
        body: item.body,
      });
      if (!res.ok) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  let res: Response;

  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
      cache: "no-store",
    });
  } catch {
    if (method === "GET") {
      const cached = readCache<T>(path);
      if (cached !== null) return cached;
    } else if (init?.body) {
      queueOfflineWrite(path, init);
      return { offline_queued: true, message: "Saved offline. Will sync automatically when back online." } as T;
    }
    throw new ApiError(`Cannot reach the prediction API at ${BASE}. If it is hosted on Render's free tier it may be waking up (up to ~1 minute) — try again shortly.`);
  }

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status >= 500 && method === "GET") {
      const cached = readCache<T>(path);
      if (cached !== null) return cached;
    }
    throw new ApiError(detailToText(body?.detail), res.status);
  }

  if (method === "GET" && body !== null) {
    writeCache(path, body);
    flushOfflineQueue().catch(() => {});
  }

  return body as T;
}

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
