"use client";
import { BarChart3, BookOpen, Calculator, ClipboardList, History, Home, LineChart, Menu, Sparkles, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { ToastProvider } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/profile", label: "Player Profile", icon: User },
  { href: "/statistics", label: "Player Statistics", icon: BarChart3 },
  { href: "/games", label: "Game History", icon: ClipboardList },
  { href: "/predict", label: "Predict Next Game", icon: Sparkles },
  { href: "/predictions", label: "Prediction History", icon: History },
  { href: "/evaluation", label: "Model Evaluation", icon: LineChart },
  { href: "/matrix", label: "Matrix Computation", icon: Calculator },
  { href: "/about", label: "About the System", icon: BookOpen },
];

export function Logo() {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-navy-900">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8" />
        </svg>
      </span>
      <span className="truncate text-lg font-extrabold tracking-wide text-white">CURRY <span className="text-brand">PREDICT</span></span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-brand/15 text-brand" : "text-ink-muted hover:bg-white/5 hover:text-white"}`}>
            <Icon className="h-[18px] w-[18px] shrink-0" /><span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <ToastProvider>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/5 bg-navy-800 p-4 lg:flex">
        <div className="mb-6 px-1 pt-1"><Logo /></div>
        <NavList />
        <p className="mt-auto px-2 text-xs leading-relaxed text-ink-muted">Matrix-based OLS regression<br />Academic project</p>
      </aside>

      {/* Mobile / tablet header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/5 bg-navy-800/95 px-4 backdrop-blur lg:hidden">
        <Logo />
        <button onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white hover:bg-white/5">
          <Menu className="h-6 w-6" />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col overflow-y-auto bg-navy-800 p-4 shadow-card">
            <div className="mb-5 flex items-center justify-between gap-2">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close navigation" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-white/5"><X className="h-6 w-6" /></button>
            </div>
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0 lg:pl-64">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </ToastProvider>
  );
}
