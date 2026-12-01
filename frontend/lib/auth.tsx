"use client";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";

const SB_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://supabase.co").replace(/\/$/, "");
const SB_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SESSION_KEY = "curry_admin_session";

type AdminSession = { access_token: string; email: string; user_id: string };
type AuthCtx = {
  isAdmin: boolean;
  email: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const Ctx = createContext<AuthCtx>({ isAdmin: false, email: null, login: async () => {}, logout: () => {} });

async function verifyAdminTable(userId: string, token: string): Promise<boolean> {
  if (!SB_ANON) return false;
  const res = await fetch(`${SB_URL}/rest/v1/admins?user_id=eq.${encodeURIComponent(userId)}&select=user_id`, {
    headers: { apikey: SB_ANON, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) && rows.length > 0;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) setSession(JSON.parse(saved));
    } catch {}
  }, []);

  async function login(email: string, password: string) {
    if (!SB_ANON) throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY in environment variables.");
    const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: SB_ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.access_token || !data?.user?.id) {
      throw new Error(data?.error_description || data?.msg || "Invalid admin email or password.");
    }
    const ok = await verifyAdminTable(data.user.id, data.access_token);
    if (!ok) {
      throw new Error("Access denied: This account is not listed in public.admins.");
    }
    const next: AdminSession = { access_token: data.access_token, email: data.user.email, user_id: data.user.id };
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setSession(next);
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }

  return <Ctx.Provider value={{ isAdmin: !!session, email: session?.email ?? null, login, logout }}>{children}</Ctx.Provider>;
}

export const useAdmin = () => useContext(Ctx);
