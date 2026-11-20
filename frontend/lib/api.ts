const BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

function detailToText(d: unknown): string {
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e: any) => `${(e.loc || []).slice(1).join(".")}: ${e.msg}`).join("; ");
  return "Request failed.";
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store",
    });
  } catch {
    throw new ApiError(`Cannot reach the prediction API at ${BASE}. If it is hosted on Render's free tier it may be waking up (up to ~1 minute) — try again shortly.`);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(detailToText(body?.detail), res.status);
  return body as T;
}

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
