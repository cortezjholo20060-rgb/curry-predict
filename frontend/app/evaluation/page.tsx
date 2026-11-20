"use client";
import { AlertTriangle } from "lucide-react";
import { ResidualChart, TrendChart } from "@/components/charts";
import { Card, EmptyState, ErrorBanner, PageHeader, PageSkeleton, StatCard } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api } from "@/lib/api";
import { fmt, fmtDate, shortDate } from "@/lib/format";
import type { Evaluation } from "@/types";

const METRICS = [
  ["MAE", "mae", "The average absolute difference between predicted and actual points."],
  ["RMSE", "rmse", "The square root of the average squared prediction errors; punishes large misses more than MAE."],
  ["R²", "r_squared", "How much of the variation in next-game points is explained by the model on the evaluated data. Can be negative when the model does worse than predicting the mean."],
] as const;

export default function EvaluationPage() {
  const { data, error, loading, reload } = useFetch(() => api<Evaluation>("/model/evaluation"));
  if (loading) return <><PageHeader title="Model Evaluation" /><PageSkeleton /></>;
  if (error) return <><PageHeader title="Model Evaluation" /><ErrorBanner message={error} onRetry={reload} /><div className="mt-4"><EmptyState title="Evaluation unavailable" text="The model needs enough games for a chronological train/test split. Add more historical games." href="/games" cta="Game History" /></div></>;
  const d = data!;
  const chart = d.points.map((p) => ({ date: shortDate(p.game_date), Actual: p.actual, Predicted: p.predicted }));
  const resid = d.points.map((p, i) => ({ index: i + 1, residual: p.residual, split: p.split }));
  return (
    <>
      <PageHeader title="Model Evaluation" subtitle={`${d.model_name} · evaluated ${fmtDate(d.evaluation_date)} on ${d.total_games} games`} />
      {d.warnings.map((w) => (
        <div key={w} className="mb-3 flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-4 text-sm"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><p className="min-w-0 break-words">{w}</p></div>
      ))}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Test MAE" value={fmt(d.test.mae, 2)} unit="pts" accent />
        <StatCard label="Test RMSE" value={fmt(d.test.rmse, 2)} unit="pts" accent />
        <StatCard label="Test R²" value={fmt(d.test.r_squared, 3)} accent />
        <StatCard label="Training samples" value={String(d.training_samples)} />
        <StatCard label="Testing samples" value={String(d.testing_samples)} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Training vs testing metrics" subtitle="Fitted only on earlier games; tested on later games (chronological split, no shuffling)">
          <div className="overflow-x-auto"><table className="w-full min-w-[320px] border-collapse"><thead className="border-b border-white/10"><tr><th className="th">Set</th><th className="th text-right">MAE</th><th className="th text-right">RMSE</th><th className="th text-right">R²</th><th className="th text-right">n</th></tr></thead>
            <tbody>
              {([["Training", d.train, d.training_samples], ["Testing", d.test, d.testing_samples]] as const).map(([n, m, c]) => (
                <tr key={n} className="border-b border-white/5 last:border-0"><td className="td font-semibold">{n}</td><td className="td num">{fmt(m.mae, 2)}</td><td className="td num">{fmt(m.rmse, 2)}</td><td className="td num">{fmt(m.r_squared, 3)}</td><td className="td num">{c}</td></tr>
              ))}
            </tbody></table></div>
        </Card>
        <Card title="Metric guide">
          <dl className="space-y-3">{METRICS.map(([n, , t]) => (<div key={n}><dt className="text-sm font-semibold text-brand">{n}</dt><dd className="text-sm text-ink-muted">{t}</dd></div>))}</dl>
        </Card>
        <Card title="Actual vs predicted" subtitle="Each point predicts a game from the previous game's stats" className="lg:col-span-2">
          <TrendChart data={chart} xKey="date" series={[{ key: "Actual", name: "Actual", color: "#22C55E" }, { key: "Predicted", name: "Predicted", dashed: true }]} height={280} />
        </Card>
        <Card title="Residuals" subtitle="Actual − predicted; test games in orange" className="lg:col-span-2"><ResidualChart data={resid} /></Card>
      </div>
      <p className="mt-4 text-xs text-ink-muted">Metrics are computed live from the stored games each time this page loads; nothing is hard-coded. With few games, test metrics are noisy: treat them as indicative, not as proof of accuracy.</p>
    </>
  );
}
