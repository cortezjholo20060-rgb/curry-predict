"use client";
import { useState } from "react";
import { TrendChart } from "@/components/charts";
import { Card, EmptyState, ErrorBanner, Field, PageHeader, PageSkeleton, StatCard, StatGrid } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api, qs } from "@/lib/api";
import { fmt, fmtDate, shortDate } from "@/lib/format";
import type { Stats } from "@/types";

type Mode = "all" | "5" | "10" | "range";
const CHARTS = [["points", "Points per game"], ["rebounds", "Rebounds per game"], ["assists", "Assists per game"], ["minutes_played", "Minutes played"], ["shooting_percentage", "Shooting percentage (%)"]] as const;

export default function Statistics() {
  const [mode, setMode] = useState<Mode>("all");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const { data, error, loading, reload } = useFetch(
    () => api<Stats>(`/statistics${qs({ recent: mode === "5" || mode === "10" ? Number(mode) : undefined, date_from: mode === "range" ? from : undefined, date_to: mode === "range" ? to : undefined })}`),
    [mode, from, to]);

  return (
    <>
      <PageHeader title="Player Statistics" subtitle="All figures are calculated from the games stored in Supabase." />
      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Games shown" htmlFor="mode">
            <select id="mode" className="input" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="all">All recorded games</option><option value="5">Last 5 games</option><option value="10">Last 10 games</option><option value="range">Date range</option>
            </select>
          </Field>
          {mode === "range" && (<>
            <Field label="From" htmlFor="from"><input id="from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To" htmlFor="to"><input id="to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </>)}
        </div>
      </Card>
      {error ? <ErrorBanner message={error} onRetry={reload} /> : loading || !data ? <PageSkeleton /> : !data.averages ? (
        <EmptyState title="No games in this selection" text="Change the filter or add games in Game History." href="/games" cta="Game History" />
      ) : (
        <>
          <StatGrid>
            <StatCard label="Total games" value={String(data.total_games)} />
            <StatCard label="Avg points" value={fmt(data.averages.points)} accent />
            <StatCard label="Avg rebounds" value={fmt(data.averages.rebounds)} />
            <StatCard label="Avg assists" value={fmt(data.averages.assists)} />
            <StatCard label="Avg minutes" value={fmt(data.averages.minutes_played)} />
            <StatCard label="Avg FG%" value={fmt(data.averages.shooting_percentage)} unit="%" />
          </StatGrid>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[["Highest-scoring game", data.highest!], ["Lowest-scoring game", data.lowest!]].map(([t, g]) => (
              <Card key={String(t)} title={String(t)}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-4xl font-extrabold tabular-nums text-brand">{(g as any).points}<span className="ml-1 text-sm font-normal text-ink-muted">pts</span></span>
                  <span className="min-w-0 truncate text-right text-sm text-ink-muted">vs {(g as any).opponent}<br />{fmtDate((g as any).game_date)}</span>
                </div>
              </Card>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {CHARTS.map(([k, t], i) => (
              <Card key={k} title={t} className={i === 4 ? "lg:col-span-2" : ""}>
                <TrendChart data={data.games.map((g) => ({ date: shortDate(g.game_date), v: g[k] }))} xKey="date" series={[{ key: "v", name: t }]} />
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  );
}
