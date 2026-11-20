"use client";
import { BarChart3, Calculator, ClipboardList, Clock, Hash, Sparkles, Target, Timer, Trophy } from "lucide-react";
import Link from "next/link";
import { CourtArt, SafeImage } from "@/components/CourtArt";
import { TrendChart } from "@/components/charts";
import { Card, EmptyState, ErrorBanner, PageHeader, PageSkeleton, StatCard, StatGrid } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api } from "@/lib/api";
import { fmt, fmtDate, shortDate } from "@/lib/format";
import type { ModelStatus, Prediction, Stats } from "@/types";

export default function Dashboard() {
  const stats = useFetch(() => api<Stats>("/statistics"));
  const model = useFetch(() => api<ModelStatus>("/model/status"));
  const preds = useFetch(() => api<Prediction[]>("/predictions"));

  const err = stats.error || model.error || preds.error;
  if (err) return <><PageHeader title="Dashboard" /><ErrorBanner message={err} onRetry={() => { stats.reload(); model.reload(); preds.reload(); }} /></>;
  if (stats.loading || !stats.data) return <><PageHeader title="Dashboard" /><PageSkeleton /></>;

  const s = stats.data, p = s.player, a = s.averages;
  const recent = s.games.slice(-15).map((g) => ({ date: shortDate(g.game_date), Points: g.points, Rebounds: g.rebounds, Assists: g.assists }));
  const done = (preds.data ?? []).filter((x) => x.status === "Completed").reverse()
    .map((x, i) => ({ n: shortDate(x.prediction_date), Predicted: x.predicted_points, Actual: x.actual_points, i }));
  const latest = preds.data?.[0];
  const ev = model.data?.last_evaluation;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Next-game points prediction with matrix-based OLS regression."
        actions={<Link href="/predict" className="btn-primary"><Sparkles className="h-4 w-4" />Predict Next Game</Link>} />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card relative overflow-hidden lg:col-span-2">
                  <img
          src="/banner.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-30"
        />

          <div className="relative flex h-full min-h-[220px] flex-col justify-end bg-gradient-to-t from-navy-900/90 to-transparent p-5 sm:p-6">
            <span className="mb-2 w-fit rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand">Matrix OLS · 5 variables</span>
            <h2 className="text-xl font-bold text-white sm:text-2xl">Predicting Stephen Curry&apos;s Next-Game Performance</h2>
            <p className="mt-1 max-w-xl text-sm text-ink-muted">θ = (XᵀX)⁻¹XᵀY — computed with NumPy from the games stored in your database.</p>
          </div>
        </section>
        <section className="card card-pad flex items-center gap-4">
          <SafeImage src="/curry.jpg" alt="Stephen Curry" className="h-24 w-24 shrink-0 rounded-2xl bg-navy-900 object-cover" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-white">{p.player_name}</h2>
            <p className="truncate text-sm text-ink-muted">{p.team ?? "Team not set"}</p>
            <p className="truncate text-sm text-ink-muted">{[p.position, p.jersey_number != null ? `#${p.jersey_number}` : null].filter(Boolean).join(" · ") || "—"}</p>
          </div>
        </section>
      </div>

      <div className="mt-4">
        {s.total_games === 0 || !a ? (
          <EmptyState title="No game records yet" text="Add games manually or import a CSV of Stephen Curry's historical game stats. At least 6 games are needed to fit the model." href="/games" cta="Go to Game History" />
        ) : (
          <StatGrid>
            <StatCard label="Avg Points" value={fmt(a.points)} icon={Target} accent />
            <StatCard label="Avg Rebounds" value={fmt(a.rebounds)} icon={Hash} />
            <StatCard label="Avg Assists" value={fmt(a.assists)} icon={Hash} />
            <StatCard label="Avg Minutes" value={fmt(a.minutes_played)} icon={Timer} />
            <StatCard label="Avg FG%" value={fmt(a.shooting_percentage)} unit="%" icon={Target} />
            <StatCard label="Games" value={String(s.total_games)} icon={Trophy} />
          </StatGrid>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Latest prediction" subtitle="Most recent saved forecast">
          {latest ? (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div><div className="text-5xl font-extrabold tabular-nums text-brand">{fmt(latest.predicted_points)}</div><div className="text-sm text-ink-muted">predicted points</div></div>
              <dl className="min-w-0 text-sm">
                <div className="flex gap-2"><dt className="text-ink-muted">Opponent</dt><dd className="truncate font-medium text-white">{latest.opponent}</dd></div>
                <div className="flex gap-2"><dt className="text-ink-muted">Date</dt><dd className="font-medium text-white">{fmtDate(latest.prediction_date)}</dd></div>
                <div className="flex gap-2"><dt className="text-ink-muted">Status</dt><dd className="font-medium text-white">{latest.status}</dd></div>
              </dl>
            </div>
          ) : <p className="text-sm text-ink-muted">No predictions yet. Run one from “Predict Next Game”.</p>}
        </Card>
        <Card title="Model summary" subtitle={model.data?.model_name}>
          {model.data && !model.data.ready ? <p className="text-sm text-ink-muted">{model.data.message}</p> : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
              {[["Training rows", String(model.data?.training_rows ?? "—")], ["MAE (test)", fmt(ev?.mae, 2)], ["RMSE (test)", fmt(ev?.rmse, 2)], ["R² (test)", fmt(ev?.r_squared, 3)]].map(([k, v]) => (
                <div key={k} className="min-w-0"><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-lg font-semibold tabular-nums text-white">{v}</dd></div>
              ))}
            </dl>
          )}
          {model.data?.ready && !ev && <p className="mt-3 text-xs text-ink-muted">No stored evaluation yet. Open Model Evaluation to compute one.</p>}
        </Card>
      </div>

      {recent.length > 0 && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Points per game" subtitle="Most recent 15 games"><TrendChart data={recent} xKey="date" series={[{ key: "Points", name: "Points" }]} /></Card>
          <Card title="Rebounds & assists" subtitle="Most recent 15 games">
            <TrendChart data={recent} xKey="date" series={[{ key: "Rebounds", name: "Rebounds", color: "#FF9F1C" }, { key: "Assists", name: "Assists", color: "#22C55E" }]} />
          </Card>
          <Card title="Predicted vs actual" subtitle="Completed predictions only" className="lg:col-span-2">
            {done.length ? <TrendChart data={done} xKey="n" series={[{ key: "Predicted", name: "Predicted", dashed: true }, { key: "Actual", name: "Actual", color: "#22C55E" }]} />
              : <p className="py-10 text-center text-sm text-ink-muted">Enter actual results in Prediction History to see this comparison.</p>}
          </Card>
        </div>
      )}

      <Card title="Quick actions" className="mt-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/predict", label: "Predict Next Game", icon: Sparkles }, { href: "/games", label: "View Game History", icon: ClipboardList },
            { href: "/statistics", label: "View Statistics", icon: BarChart3 }, { href: "/matrix", label: "Explore Matrix Computations", icon: Calculator },
          ].map(({ href, label, icon: I }) => (
            <Link key={href} href={href} className="btn-ghost justify-start"><I className="h-4 w-4 shrink-0 text-brand" /><span className="truncate">{label}</span></Link>
          ))}
        </div>
      </Card>
    </>
  );
}
