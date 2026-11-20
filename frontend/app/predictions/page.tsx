"use client";
import { Pencil, Search } from "lucide-react";
import { FormEvent, useState } from "react";
import { TrendChart } from "@/components/charts";
import { Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Skeleton, StatCard, StatGrid, StatusBadge, useToast } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api, qs } from "@/lib/api";
import { fmt, fmtDate, shortDate } from "@/lib/format";
import type { Prediction } from "@/types";

export default function Predictions() {
  const toast = useToast();
  const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [edit, setEdit] = useState<Prediction | null>(null);
  const { data, error, loading, reload } = useFetch(() => api<Prediction[]>(`/predictions${qs({ search, status, date_from: from, date_to: to })}`), [search, status, from, to]);

  const done = (data ?? []).filter((p) => p.status === "Completed");
  const mae = done.length ? done.reduce((s, p) => s + (p.prediction_error ?? 0), 0) / done.length : null;
  const chart = [...done].reverse().map((p) => ({ d: shortDate(p.prediction_date), Predicted: p.predicted_points, Actual: p.actual_points }));

  return (
    <>
      <PageHeader title="Prediction History" subtitle="Compare predictions with what actually happened. Error = |Actual − Predicted|." />
      <Card className="mb-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search opponent" htmlFor="s"><div className="relative"><Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-muted" /><input id="s" className="input pl-9" value={search} onChange={(e) => setSearch(e.target.value)} /></div></Field>
        <Field label="Status" htmlFor="st"><select id="st" className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option><option>Pending</option><option>Completed</option></select></Field>
        <Field label="From" htmlFor="f"><input id="f" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To" htmlFor="t"><input id="t" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div></Card>

      {error ? <ErrorBanner message={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? (
        <EmptyState title="No predictions yet" text="Generate a prediction and it will be saved here." href="/predict" cta="Predict Next Game" />
      ) : (<>
        <StatGrid>
          <StatCard label="Predictions" value={String(data.length)} /><StatCard label="Completed" value={String(done.length)} />
          <StatCard label="Pending" value={String(data.length - done.length)} /><StatCard label="Avg abs. error" value={fmt(mae, 2)} unit={mae === null ? "" : "pts"} accent />
        </StatGrid>
        <Card title="Predicted vs actual" className="mt-4" subtitle="Completed predictions only">
          {chart.length ? <TrendChart data={chart} xKey="d" series={[{ key: "Predicted", name: "Predicted", dashed: true }, { key: "Actual", name: "Actual", color: "#22C55E" }]} /> : <p className="py-10 text-center text-sm text-ink-muted">Enter an actual result to see the comparison.</p>}
        </Card>

        <div className="mt-4 grid gap-3 md:hidden">
          {data.map((p) => (
            <article key={p.id} className="card card-pad">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-semibold">{p.home_away === "Home" ? "vs" : "@"} {p.opponent}</h3><p className="text-xs text-ink-muted">{fmtDate(p.prediction_date)}</p></div><StatusBadge status={p.status} /></div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[["Predicted", fmt(p.predicted_points)], ["Actual", p.actual_points ?? "—"], ["Error", fmt(p.prediction_error, 2)]].map(([k, v]) => (<div key={String(k)} className="rounded-lg bg-navy-900 py-2"><dt className="text-[10px] text-ink-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>))}
              </dl>
              <button className="btn-ghost mt-3 h-10 w-full" onClick={() => setEdit(p)}><Pencil className="h-4 w-4" />{p.status === "Pending" ? "Enter actual result" : "Edit actual result"}</button>
            </article>
          ))}
        </div>
        <div className="card mt-4 hidden overflow-hidden md:block"><div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse">
            <thead className="border-b border-white/10"><tr><th className="th">Date</th><th className="th">Opponent</th><th className="th text-right">Predicted</th><th className="th text-right">Actual</th><th className="th text-right">Error</th><th className="th">Status</th><th className="th text-right">Action</th></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.id} className="border-b border-white/5 last:border-0 hover:bg-white/[.03]">
                <td className="td">{fmtDate(p.prediction_date)}</td><td className="td max-w-[220px] truncate">{p.home_away === "Home" ? "vs" : "@"} {p.opponent}</td>
                <td className="td num font-semibold text-brand">{fmt(p.predicted_points)}</td><td className="td num">{p.actual_points ?? "—"}</td><td className="td num">{fmt(p.prediction_error, 2)}</td>
                <td className="td"><StatusBadge status={p.status} /></td>
                <td className="td"><div className="flex justify-end"><button className="btn-ghost h-9 px-3" onClick={() => setEdit(p)}><Pencil className="h-3.5 w-3.5" />{p.status === "Pending" ? "Enter result" : "Edit"}</button></div></td>
              </tr>))}</tbody>
          </table></div></div>
      </>)}

      <ResultModal key={edit?.id ?? "none"} p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); toast("ok", "Actual result saved."); reload(); }} onError={(m) => toast("err", m)} />
    </>
  );
}

function ResultModal({ p, onClose, onSaved, onError }: { p: Prediction | null; onClose: () => void; onSaved: () => void; onError: (m: string) => void }) {
  const [v, setV] = useState(p?.actual_points != null ? String(p.actual_points) : "");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function put(actual: number | null) {
    setBusy(true);
    try { await api(`/predictions/${p!.id}/actual-result`, { method: "PUT", body: JSON.stringify({ actual_points: actual }) }); onSaved(); }
    catch (e: any) { onError(e.message); } finally { setBusy(false); }
  }
  function submit(e: FormEvent) {
    e.preventDefault(); const n = Number(v);
    if (v.trim() === "" || !Number.isInteger(n) || n < 0 || n > 100) return setErr("Enter whole points between 0 and 100.");
    setErr(""); put(n);
  }
  return (
    <Modal open={!!p} onClose={onClose} title="Actual result">
      {p && <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-ink-muted">Predicted <b className="text-white">{fmt(p.predicted_points)}</b> points {p.home_away === "Home" ? "vs" : "@"} {p.opponent}.</p>
        <Field label="Actual points scored" htmlFor="actual" error={err}><input id="actual" type="number" inputMode="numeric" className="input" value={v} onChange={(e) => setV(e.target.value)} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
        {p.status === "Completed" && <button type="button" className="btn-ghost w-full text-bad" disabled={busy} onClick={() => put(null)}>Clear result (back to Pending)</button>}
      </form>}
    </Modal>
  );
}
