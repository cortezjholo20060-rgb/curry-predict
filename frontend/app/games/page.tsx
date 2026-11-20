"use client";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, PageHeader, Skeleton, useToast } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api, qs } from "@/lib/api";
import { download, fmt, fmtDate, toCsv } from "@/lib/format";
import type { Game, GameInput, Stats } from "@/types";

const PAGE = 10;
const COLS: [keyof Game, string, boolean][] = [["game_date", "Date", false], ["opponent", "Opponent", false], ["home_away", "H/A", false], ["points", "PTS", true], ["rebounds", "REB", true], ["assists", "AST", true], ["minutes_played", "MIN", true], ["shooting_percentage", "FG%", true]];
const CSV_HEAD = ["game_date", "opponent", "home_away", "points", "rebounds", "assists", "minutes_played", "shooting_percentage"];
const EMPTY = { game_date: "", opponent: "", home_away: "Home", points: "", rebounds: "", assists: "", minutes_played: "", shooting_percentage: "" };
type Form = Record<keyof typeof EMPTY, string>;

function validate(f: Form): { errors: Record<string, string>; value?: GameInput } {
  const e: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.game_date) || Number.isNaN(Date.parse(f.game_date))) e.game_date = "Enter a valid date.";
  else if (f.game_date > new Date().toISOString().slice(0, 10)) e.game_date = "Date cannot be in the future.";
  if (f.opponent.trim().length < 2) e.opponent = "Enter the opponent.";
  const num = (k: keyof Form, min: number, max: number, int: boolean) => {
    const v = Number(f[k]);
    if (f[k].trim() === "" || !Number.isFinite(v)) e[k] = "Required number.";
    else if (v < min || v > max) e[k] = `Must be ${min}–${max}.`;
    else if (int && !Number.isInteger(v)) e[k] = "Whole number only.";
    return v;
  };
  const points = num("points", 0, 100, true), rebounds = num("rebounds", 0, 40, true), assists = num("assists", 0, 40, true);
  const minutes = num("minutes_played", 0.1, 60, false), fg = num("shooting_percentage", 0, 100, false);
  if (Object.keys(e).length) return { errors: e };
  return { errors: e, value: { game_date: f.game_date, opponent: f.opponent.trim(), home_away: f.home_away as "Home" | "Away", points, rebounds, assists, minutes_played: minutes, shooting_percentage: fg } };
}

function parseCsv(text: string): { rows: GameInput[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const split = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
  const head = split(lines[0] || "").map((h) => h.toLowerCase());
  const missing = CSV_HEAD.filter((h) => !head.includes(h));
  if (missing.length) return { rows: [], errors: [`Missing column(s): ${missing.join(", ")}`] };
  const rows: GameInput[] = [], errors: string[] = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l); const f = { ...EMPTY } as Form;
    CSV_HEAD.forEach((h) => { (f as any)[h] = c[head.indexOf(h)] ?? ""; });
    f.home_away = /^h/i.test(f.home_away) ? "Home" : /^a/i.test(f.home_away) ? "Away" : f.home_away;
    const r = validate(f);
    if (r.value && (f.home_away === "Home" || f.home_away === "Away")) rows.push(r.value);
    else errors.push(`Row ${i + 2}: ${Object.values(r.errors)[0] ?? "home_away must be Home or Away"}`);
  });
  return { rows, errors };
}

export default function Games() {
  const toast = useToast();
  const [search, setSearch] = useState(""); const [q, setQ] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [sort, setSort] = useState<keyof Game>("game_date"); const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Game | "new" | null>(null);
  const [del, setDel] = useState<Game | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const { data, error, loading, reload } = useFetch(
    () => api<{ data: Game[]; total: number }>(`/games${qs({ search: q, date_from: from, date_to: to, sort, order, page, page_size: PAGE })}`),
    [q, from, to, sort, order, page]);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  const toggleSort = (k: keyof Game) => { if (sort === k) setOrder(order === "asc" ? "desc" : "asc"); else { setSort(k); setOrder("desc"); } setPage(1); };

  async function save(v: GameInput) {
    setBusy(true);
    try {
      if (editing && editing !== "new") await api(`/games/${editing.id}`, { method: "PUT", body: JSON.stringify(v) });
      else await api("/games", { method: "POST", body: JSON.stringify(v) });
      toast("ok", editing === "new" ? "Game added." : "Game updated."); setEditing(null); reload();
    } catch (e: any) { toast("err", e.message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!del) return; setBusy(true);
    try { await api(`/games/${del.id}`, { method: "DELETE" }); toast("ok", "Game deleted."); setDel(null); reload(); }
    catch (e: any) { toast("err", e.message); } finally { setBusy(false); }
  }
  async function onFile(file?: File) {
    if (!file) return;
    const { rows, errors } = parseCsv(await file.text());
    if (fileRef.current) fileRef.current.value = "";
    if (errors.length) toast("err", `${errors.length} invalid row(s). ${errors.slice(0, 2).join(" ")}${rows.length ? " Valid rows were still imported." : ""}`);
    if (!rows.length) return;
    try {
      const r = await api<{ inserted: number; skipped_duplicates: string[] }>("/games/import", { method: "POST", body: JSON.stringify({ games: rows }) });
      toast("ok", `Imported ${r.inserted} game(s)${r.skipped_duplicates.length ? `; skipped ${r.skipped_duplicates.length} duplicate date(s)` : ""}.`); reload();
    } catch (e: any) { toast("err", e.message); }
  }
  async function exportCsv() {
    try {
      const s = await api<Stats>("/statistics");
      if (!s.games.length) return toast("err", "No games to export.");
      download("curry-games.csv", toCsv(s.games.map((g) => Object.fromEntries(CSV_HEAD.map((h) => [h, (g as any)[h]])))));
    } catch (e: any) { toast("err", e.message); }
  }
  const templateCsv = () => download("curry-games-template.csv", CSV_HEAD.join(",") + "\n");

  return (
    <>
      <PageHeader title="Game History" subtitle="Add, edit, import and export Stephen Curry's game statistics. Dates must be unique."
        actions={<>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Import CSV file" />
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Import CSV</button>
          <button className="btn-ghost" onClick={exportCsv}><Download className="h-4 w-4" />Export</button>
          <button className="btn-primary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Add game</button>
        </>} />

      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Search opponent" htmlFor="s"><div className="relative"><Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-muted" /><input id="s" className="input pl-9" placeholder="e.g. Lakers" value={search} onChange={(e) => setSearch(e.target.value)} /></div></Field>
          <Field label="From date" htmlFor="f"><input id="f" type="date" className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
          <Field label="To date" htmlFor="t"><input id="t" type="date" className="input" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
          <div className="flex items-end"><button className="btn-ghost w-full" onClick={() => { setSearch(""); setFrom(""); setTo(""); }}>Clear filters</button></div>
        </div>
        <p className="mt-3 text-xs text-ink-muted">CSV columns: {CSV_HEAD.join(", ")} (FG% as 0–100). <button className="text-brand underline" onClick={templateCsv}>Download template</button></p>
      </Card>

      {error ? <ErrorBanner message={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.data.length ? (
        <EmptyState title="No games found" text={q || from || to ? "No games match your filters." : "Import a CSV of historical games or add one manually to get started."} />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {data.data.map((g) => (
              <article key={g.id} className="card card-pad">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="truncate font-semibold text-white">{g.home_away === "Home" ? "vs" : "@"} {g.opponent}</h3><p className="text-xs text-ink-muted">{fmtDate(g.game_date)}</p></div>
                  <span className="shrink-0 text-2xl font-extrabold tabular-nums text-brand">{g.points}<span className="ml-0.5 text-xs font-normal text-ink-muted">pts</span></span>
                </div>
                <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                  {[["REB", g.rebounds], ["AST", g.assists], ["MIN", fmt(g.minutes_played)], ["FG%", fmt(g.shooting_percentage)]].map(([k, v]) => (
                    <div key={String(k)} className="rounded-lg bg-navy-900 py-2"><dt className="text-[10px] text-ink-muted">{k}</dt><dd className="text-sm font-semibold tabular-nums">{v}</dd></div>
                  ))}
                </dl>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button className="btn-ghost h-10" onClick={() => setEditing(g)}><Pencil className="h-4 w-4" />Edit</button>
                  <button className="btn-ghost h-10 text-bad" onClick={() => setDel(g)}><Trash2 className="h-4 w-4" />Delete</button>
                </div>
              </article>
            ))}
          </div>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse">
                <thead className="border-b border-white/10"><tr>
                  {COLS.map(([k, label, n]) => (
                    <th key={k} className={`th ${n ? "text-right" : ""}`} aria-sort={sort === k ? (order === "asc" ? "ascending" : "descending") : "none"}>
                      <button onClick={() => toggleSort(k)} className={`inline-flex items-center gap-1 uppercase hover:text-white ${sort === k ? "text-brand" : ""}`}>
                        {label}{sort === k && (order === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </button>
                    </th>
                  ))}
                  <th className="th text-right">Actions</th>
                </tr></thead>
                <tbody>{data.data.map((g) => (
                  <tr key={g.id} className="border-b border-white/5 last:border-0 hover:bg-white/[.03]">
                    <td className="td">{fmtDate(g.game_date)}</td><td className="td max-w-[200px] truncate">{g.opponent}</td><td className="td">{g.home_away}</td>
                    <td className="td num font-semibold text-brand">{g.points}</td><td className="td num">{g.rebounds}</td><td className="td num">{g.assists}</td>
                    <td className="td num">{fmt(g.minutes_played)}</td><td className="td num">{fmt(g.shooting_percentage)}</td>
                    <td className="td"><div className="flex justify-end gap-1">
                      <button aria-label={`Edit game on ${g.game_date}`} className="rounded-lg p-2 text-ink-muted hover:bg-white/5 hover:text-white" onClick={() => setEditing(g)}><Pencil className="h-4 w-4" /></button>
                      <button aria-label={`Delete game on ${g.game_date}`} className="rounded-lg p-2 text-ink-muted hover:bg-bad/10 hover:text-bad" onClick={() => setDel(g)}><Trash2 className="h-4 w-4" /></button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">{data.total} game{data.total === 1 ? "" : "s"} · page {page} of {pages}</p>
            <div className="flex gap-2">
              <button className="btn-ghost h-10 px-3" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" />Prev</button>
              <button className="btn-ghost h-10 px-3" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">Next<ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </>
      )}

      <GameModal key={editing === "new" ? "new" : editing?.id ?? "none"} editing={editing} busy={busy} onClose={() => setEditing(null)} onSave={save} />
      <ConfirmDialog open={!!del} busy={busy} title="Delete this game?" text={del ? `The ${fmtDate(del.game_date)} game vs ${del.opponent} will be permanently removed and the model will be retrained on the remaining games.` : ""} onConfirm={remove} onCancel={() => setDel(null)} />
    </>
  );
}

function GameModal({ editing, busy, onClose, onSave }: { editing: Game | "new" | null; busy: boolean; onClose: () => void; onSave: (v: GameInput) => void }) {
  const init: Form = editing && editing !== "new" ? Object.fromEntries(Object.entries(editing).filter(([k]) => k in EMPTY).map(([k, v]) => [k, String(v)])) as Form : { ...EMPTY };
  const [f, setF] = useState<Form>(init); const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  function submit(e: FormEvent) { e.preventDefault(); const r = validate(f); setErrs(r.errors); if (r.value) onSave(r.value); }
  const num = (k: keyof Form, label: string, step = "1") => (
    <Field label={label} htmlFor={k} error={errs[k]}><input id={k} className="input" type="number" inputMode="decimal" step={step} value={f[k]} onChange={set(k)} /></Field>
  );
  return (
    <Modal open={!!editing} onClose={onClose} title={editing === "new" ? "Add game" : "Edit game"}>
      <form onSubmit={submit} noValidate className="grid grid-cols-2 gap-3">
        <div className="col-span-2 sm:col-span-1"><Field label="Game date" htmlFor="game_date" error={errs.game_date}><input id="game_date" type="date" className="input" value={f.game_date} onChange={set("game_date")} /></Field></div>
        <div className="col-span-2 sm:col-span-1"><Field label="Home / Away" htmlFor="home_away"><select id="home_away" className="input" value={f.home_away} onChange={set("home_away")}><option>Home</option><option>Away</option></select></Field></div>
        <div className="col-span-2"><Field label="Opponent" htmlFor="opponent" error={errs.opponent}><input id="opponent" className="input" value={f.opponent} onChange={set("opponent")} maxLength={60} /></Field></div>
        {num("points", "Points")}{num("rebounds", "Rebounds")}{num("assists", "Assists")}{num("minutes_played", "Minutes", "0.1")}
        <div className="col-span-2">{num("shooting_percentage", "Shooting % (0–100)", "0.1")}</div>
        <div className="col-span-2 mt-2 grid grid-cols-2 gap-3"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
      </form>
    </Modal>
  );
}
