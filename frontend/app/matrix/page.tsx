"use client";
import { ChevronDown } from "lucide-react";
import { ReactNode, useState } from "react";
import { MatrixTable } from "@/components/MatrixTable";
import { Card, EmptyState, ErrorBanner, PageHeader, PageSkeleton } from "@/components/ui";
import { useFetch } from "@/hooks/useFetch";
import { api } from "@/lib/api";
import { fmt, fmtSci } from "@/lib/format";
import type { MatrixDetails } from "@/types";

function Step({ n, title, formula, children, defaultOpen = false }: { n: number; title: string; formula?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left sm:p-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/15 text-sm font-bold text-brand">{n}</span>
        <span className="min-w-0 flex-1"><span className="block text-base font-semibold text-white">{title}</span>{formula && <span className="block truncate font-mono text-xs text-ink-muted">{formula}</span>}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="min-w-0 space-y-4 border-t border-white/5 p-4 sm:p-5">{children}</div>}
    </section>
  );
}
const Note = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed text-ink-muted">{children}</p>;

export default function MatrixPage() {
  const { data: d, error, loading, reload } = useFetch(() => api<MatrixDetails>("/model/matrix-details"));
  if (loading) return <><PageHeader title="Matrix Computation" /><PageSkeleton /></>;
  if (error || !d) return <><PageHeader title="Matrix Computation" /><ErrorBanner message={error ?? "Unavailable"} onRetry={reload} /><div className="mt-4"><EmptyState title="Not enough data" text="The matrix explorer needs at least 6 recorded games." href="/games" cta="Game History" /></div></>;
  const rowLabels = d.X.map((_, i) => `G${i + 1}→G${i + 2}`);
  return (
    <>
      <PageHeader title="Matrix Computation Explorer" subtitle="Every number below is returned by the Python/NumPy engine for the games currently in the database." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[["X", d.dims.X], ["Y", d.dims.Y], ["XᵀX", d.dims.XtX]].map(([k, dim]) => (<div key={String(k)} className="card flex items-center justify-between p-4"><span className="font-mono text-brand">{k}</span><span className="tabular-nums text-white">{(dim as number[]).join(" × ")}</span></div>))}
      </div>
      {d.note && <div className="mb-4"><ErrorBanner message={d.note} /></div>}
      <div className="space-y-3">
        <Step n={1} title="Input matrix X" formula="row i = stats of game i" defaultOpen>
          <Note>Each row holds the five predictors from one game. The last game is left out of X because it has no “next game” yet; it is used as the input for the new prediction instead.</Note>
          <MatrixTable name="X" data={d.X} rows={rowLabels} cols={d.feature_labels} />
        </Step>
        <Step n={2} title="Target matrix Y" formula="Y[i] = points of game i+1">
          <Note>Row i of Y is the points scored in the game <i>after</i> the one described by row i of X. A game&apos;s own points are never its own target.</Note>
          <MatrixTable name="Y" data={d.Y} rows={d.target_dates} cols={["Next-game points"]} />
        </Step>
        <Step n={3} title="Transpose Xᵀ" formula="rows ↔ columns"><MatrixTable name="Xᵀ" data={d.Xt} rows={d.feature_labels} cols={rowLabels} /></Step>
        <Step n={4} title="Gram matrix XᵀX" formula="(5×n)(n×5) → 5×5" defaultOpen>
          <Note>Multiplying Xᵀ by X gives a small square matrix summarising how the predictors relate to each other.</Note>
          <MatrixTable name="XᵀX" data={d.XtX} rows={d.feature_labels} cols={d.feature_labels} highlight />
          <MatrixTable name="XᵀY" data={d.XtY} rows={d.feature_labels} cols={["Σ"]} />
        </Step>
        <Step n={5} title="Determinant, rank and conditioning" formula="det(XᵀX), rank(XᵀX), cond(XᵀX)">
          <div className="grid gap-3 sm:grid-cols-3">
            {[["det(XᵀX)", fmtSci(d.determinant)], ["rank(XᵀX)", `${d.rank} of 5`], ["Condition number", fmtSci(d.condition_number)]].map(([k, v]) => (<div key={k} className="rounded-xl bg-navy-900 p-3"><div className="text-xs text-ink-muted">{k}</div><div className="break-words font-mono text-lg font-semibold text-brand">{v}</div></div>))}
          </div>
          <Note>XᵀX is invertible when its rank is 5 (determinant ≠ 0). A very large condition number means tiny changes in the data could swing the coefficients, so the inverse is treated as unreliable. Status: <b className={d.invertible ? "text-ok" : "text-bad"}>{d.invertible ? "invertible and well-conditioned" : "singular / ill-conditioned"}</b>.</Note>
        </Step>
        <Step n={6} title="Inverse (XᵀX)⁻¹" formula="only shown when valid">
          {d.inverse ? <MatrixTable name="(XᵀX)⁻¹" data={d.inverse} rows={d.feature_labels} cols={d.feature_labels} highlight /> : <Note>The inverse is not shown because XᵀX is singular or poorly conditioned. The engine uses <code>numpy.linalg.lstsq</code> instead.</Note>}
        </Step>
        <Step n={7} title="Regression coefficients θ" formula="θ = (XᵀX)⁻¹ XᵀY" defaultOpen>
          <MatrixTable name="θ" data={d.theta} rows={d.feature_labels} cols={["Coefficient"]} highlight />
          <Note>Method used for the prediction: <b className="text-white">{d.method_used === "inverse" ? "normal-equation inverse" : "numpy.linalg.lstsq"}</b>. {d.max_abs_diff_inverse_vs_lstsq !== null ? <>The inverse-based θ and <code>lstsq</code> agree to within <span className="font-mono text-brand">{fmtSci(d.max_abs_diff_inverse_vs_lstsq)}</span> (max absolute difference).</> : "The inverse-based solution was not computed."} The model has no intercept term.</Note>
        </Step>
        <Step n={8} title="Prediction equation" formula="ŷ = X_new θ" defaultOpen>
          <p className="break-words rounded-xl bg-navy-900 p-3 font-mono text-xs leading-relaxed text-ink sm:text-sm">{d.equation}</p>
          <MatrixTable name="X_new (latest game)" data={[d.x_new]} cols={d.feature_labels} />
        </Step>
        <Step n={9} title="Predicted points" formula="next game after the latest recorded one" defaultOpen>
          <div className="rounded-2xl bg-gradient-to-br from-brand to-brand-bright p-5 text-navy-900"><div className="text-xs font-bold uppercase tracking-wider opacity-80">ŷ</div><div className="text-5xl font-black tabular-nums">{fmt(d.predicted_points, 2)}</div><div className="text-sm font-semibold">predicted points</div></div>
        </Step>
      </div>
    </>
  );
}
