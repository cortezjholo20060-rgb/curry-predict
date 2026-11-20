"use client";
import { SafeImage } from "@/components/CourtArt";
import { Card, ErrorBanner, PageHeader, PageSkeleton } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api } from "@/lib/api";
import { fmt } from "@/lib/format";
import type { Stats } from "@/types";

const VARS = [["Points", "Scoring in the previous game"], ["Rebounds", "Total rebounds"], ["Assists", "Total assists"], ["Minutes Played", "Court time"], ["Shooting %", "Field-goal percentage"]];

export default function Profile() {
  const { data, error, loading, reload } = useFetch(() => api<Stats>("/statistics"));
  if (error) return <><PageHeader title="Player Profile" /><ErrorBanner message={error} onRetry={reload} /></>;
  if (loading || !data) return <><PageHeader title="Player Profile" /><PageSkeleton /></>;
  const { player: p, averages: a, total_games } = data;
  const rows = [["Team", p.team], ["Position", p.position], ["Jersey number", p.jersey_number != null ? `#${p.jersey_number}` : null], ["Recorded games", String(total_games)]];
  return (
    <>
      <PageHeader title="Player Profile" subtitle="The player whose next-game points are being predicted." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center text-center">
          <SafeImage src="/curry.jpg" alt="Stephen Curry" className="aspect-[4/5] w-full max-w-[260px] rounded-2xl bg-navy-900 object-cover" />
          <h2 className="mt-4 text-xl font-bold text-white">{p.player_name}</h2>
          <p className="text-sm text-ink-muted">{p.team ?? "Team not provided"}</p>
        </Card>
        <div className="grid min-w-0 gap-4 lg:col-span-2">
          <Card title="Details" subtitle="Values come from the players table; “Not provided” means it has not been entered.">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k} className="min-w-0 rounded-xl bg-navy-900 p-3"><dt className="text-xs text-ink-muted">{k}</dt><dd className="truncate font-semibold text-white">{v ?? "Not provided"}</dd></div>
              ))}
            </dl>
          </Card>
          <Card title="Performance overview" subtitle="Averages over all recorded games">
            {a ? (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[["PTS", a.points], ["REB", a.rebounds], ["AST", a.assists], ["MIN", a.minutes_played], ["FG%", a.shooting_percentage]].map(([k, v]) => (
                  <div key={String(k)} className="rounded-xl bg-navy-900 p-3 text-center"><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-xl font-bold tabular-nums text-brand">{fmt(v as number)}</dd></div>
                ))}
              </dl>
            ) : <p className="text-sm text-ink-muted">No games recorded yet.</p>}
          </Card>
          <Card title="Model input variables" subtitle="The five predictors used for every prediction">
            <ol className="grid gap-2 sm:grid-cols-2">
              {VARS.map(([k, d], i) => (
                <li key={k} className="flex min-w-0 items-center gap-3 rounded-xl bg-navy-900 p-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/15 text-xs font-bold text-brand">{i + 1}</span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{k}</span><span className="block truncate text-xs text-ink-muted">{d}</span></span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
