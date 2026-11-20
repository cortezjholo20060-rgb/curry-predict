"use client";
import { Info, Sparkles } from "lucide-react";
import { FormEvent, useState } from "react";
import { Card, ErrorBanner, Field, PageHeader, useToast } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api } from "@/lib/api";
import { fmt, fmtDate } from "@/lib/format";
import type { ModelStatus, PredictResult, Stats } from "@/types";

const INPUTS = [["points", "Latest points", "1"], ["rebounds", "Latest rebounds", "1"], ["assists", "Latest assists", "1"], ["minutes_played", "Latest minutes", "0.1"], ["shooting_percentage", "Latest FG% (0–100)", "0.1"]] as const;
const LIMITS: Record<string, [number, number]> = { points: [0, 100], rebounds: [0, 40], assists: [0, 40], minutes_played: [0.1, 60], shooting_percentage: [0, 100] };
const LABELS: Record<string, string> = { points: "Points", rebounds: "Rebounds", assists: "Assists", minutes_played: "Minutes", shooting_percentage: "FG%" };

export default function Predict() {
  const toast = useToast();
  const status = useFetch(() => api<ModelStatus>("/model/status"));
  const [f, setF] = useState({ opponent: "", home_away: "Home", points: "", rebounds: "", assists: "", minutes_played: "", shooting_percentage: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PredictResult | null>(null);
  const [apiErr, setApiErr] = useState<string | null>(null);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function useLatest() {
    try {
      const s = await api<Stats>("/statistics");
      const g = s.games[s.games.length - 1];
      if (!g) return toast("err", "No recorded games yet.");
      setF({ ...f, points: String(g.points), rebounds: String(g.rebounds), assists: String(g.assists), minutes_played: String(g.minutes_played), shooting_percentage: String(g.shooting_percentage) });
      toast("ok", `Filled from the latest recorded game (${fmtDate(g.game_date)}).`);
    } catch (e: any) { toast("err", e.message); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault(); setApiErr(null);
    const er: Record<string, string> = {};
    if (f.opponent.trim().length < 2) er.opponent = "Enter the upcoming opponent.";
    INPUTS.forEach(([k]) => {
      const v = Number(f[k]); const [lo, hi] = LIMITS[k];
      if ((f as any)[k].trim() === "" || !Number.isFinite(v)) er[k] = "Required number.";
      else if (v < lo || v > hi) er[k] = `Must be ${lo}–${hi}.`;
    });
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api<PredictResult>("/predict", { method: "POST", body: JSON.stringify({ opponent: f.opponent.trim(), home_away: f.home_away, ...Object.fromEntries(INPUTS.map(([k]) => [k, Number(f[k])])), save }) });
      setResult(r); toast("ok", r.saved ? "Prediction generated and saved." : "Simulation complete (not saved).");
      status.reload();
    } catch (e: any) { setApiErr(e.message); setResult(null); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Predict Next Game" subtitle="Estimate Stephen Curry's points in his next game using matrix-based OLS." />
      {status.data && !status.data.ready && <div className="mb-4"><ErrorBanner message={`${status.data.message} Add more games in Game History before predicting.`} /></div>}
      {status.error && <div className="mb-4"><ErrorBanner message={status.error} onRetry={status.reload} /></div>}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Pregame information">
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-brand/10 p-3 text-xs text-ink">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <p>Enter Curry&apos;s stats from his <b>most recent completed game</b> (information available before tip-off). Never enter stats from the game you are predicting.</p>
          </div>
          <form onSubmit={submit} noValidate className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1"><Field label="Upcoming opponent" htmlFor="opponent" error={errs.opponent}><input id="opponent" className="input" value={f.opponent} onChange={set("opponent")} maxLength={60} placeholder="e.g. Los Angeles Lakers" /></Field></div>
            <div className="col-span-2 sm:col-span-1"><Field label="Home / Away" htmlFor="home_away"><select id="home_away" className="input" value={f.home_away} onChange={set("home_away")}><option>Home</option><option>Away</option></select></Field></div>
            {INPUTS.map(([k, l, step], i) => (
              <div key={k} className={i === 4 ? "col-span-2" : "col-span-2 sm:col-span-1"}>
                <Field label={l} htmlFor={k} error={errs[k]}><input id={k} type="number" inputMode="decimal" step={step} className="input" value={(f as any)[k]} onChange={set(k)} /></Field>
              </div>
            ))}
            <label className="col-span-2 flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-brand" checked={save} onChange={(e) => setSave(e.target.checked)} />Save this prediction to history <span className="text-xs text-ink-muted">(uncheck for a what-if simulation)</span></label>
            <div className="col-span-2 grid gap-3 sm:grid-cols-2">
              <button type="button" className="btn-ghost" onClick={useLatest}>Use latest recorded game</button>
              <button type="submit" className="btn-primary" disabled={busy || (status.data ? !status.data.ready : false)}><Sparkles className="h-4 w-4" />{busy ? "Calculating…" : "Predict"}</button>
            </div>
          </form>
          {apiErr && <div className="mt-4"><ErrorBanner message={apiErr} /></div>}
        </Card>

        <div className="min-w-0 lg:col-span-2">
          {result ? (
            <section className="card overflow-hidden" aria-live="polite">
              <div className="bg-gradient-to-br from-brand to-brand-bright p-6 text-navy-900">
                <p className="text-xs font-bold uppercase tracking-wider opacity-80">{result.saved ? "Predicted points" : "Simulation · not saved"}</p>
                <p className="mt-1 text-6xl font-black tabular-nums sm:text-7xl">{fmt(result.predicted_points)}</p>
                <p className="mt-1 truncate text-sm font-semibold">{result.player_name} {result.home_away === "Home" ? "vs" : "@"} {result.opponent}</p>
              </div>
              <div className="card-pad">
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {Object.entries(result.input_statistics).map(([k, v]) => (<div key={k} className="rounded-lg bg-navy-900 px-3 py-2"><dt className="text-xs text-ink-muted">{LABELS[k]}</dt><dd className="font-semibold tabular-nums">{fmt(v)}</dd></div>))}
                </dl>
                <p className="mt-3 break-words text-xs text-ink-muted">Model: {result.model_name} · {result.model_version} · {fmtDate(result.prediction_date)}</p>
                <p className="mt-3 text-sm text-ink-muted">Computed as ŷ = x·θ, where θ = (XᵀX)⁻¹XᵀY was fitted on {result.training_rows} earlier game-to-next-game pairs{result.method === "lstsq" ? " (least-squares fallback; the matrix was ill-conditioned)" : ""}.</p>
                {result.warnings.map((w) => <p key={w} className="mt-2 rounded-lg bg-bad/10 p-2 text-xs text-red-200">{w}</p>)}
              </div>
            </section>
          ) : (
            <Card title="Result"><p className="py-10 text-center text-sm text-ink-muted">Your prediction will appear here.</p></Card>
          )}
        </div>
      </div>
    </>
  );
}
