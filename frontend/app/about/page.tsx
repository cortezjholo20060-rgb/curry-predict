import { Card, PageHeader } from "@/components/ui";
import { CourtArt } from "@/components/CourtArt";

const STACK = [["Next.js · React · TypeScript", "Frontend, hosted on Vercel"], ["Tailwind CSS · Recharts · Framer Motion", "Design system and charts"], ["FastAPI · NumPy · Pandas · scikit-learn", "Prediction engine, hosted on Render"], ["Supabase PostgreSQL", "Games, predictions, evaluations, coefficients (with Row Level Security)"]];
const VARS = ["Points", "Rebounds", "Assists", "Minutes played", "Shooting percentage"];
const LIMITS = ["Single-game box scores cannot capture defensive matchups, rest days, injuries, or lineup changes.", "Basketball scoring has large game-to-game randomness that five box-score numbers from one game cannot capture.", "The model has no intercept (θ₀) and forces predictions through the origin, which limits baseline scoring accuracy.", "Linear regression assumes a linear relationship; it can output impossible values (e.g. negative points).", "Chronological out-of-sample test metrics reflect true predictive difficulty across multi-season NBA variance."];

export default function About() {
  return (
    <>
      <PageHeader title="About the System" subtitle="Predicting Stephen Curry's Next-Game Performance Using Matrix Methods" />
      <section className="card relative mb-4 overflow-hidden"><CourtArt className="absolute inset-0 h-full w-full opacity-30" />
        <div className="relative bg-gradient-to-r from-navy-900/90 to-transparent p-5 sm:p-8"><p className="max-w-2xl text-sm leading-relaxed text-ink sm:text-base">CURRY PREDICT estimates how many points Stephen Curry will score in his next game from his previous game&apos;s statistics, using Ordinary Least Squares regression written in matrix form.</p></div>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Objectives"><ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-muted"><li>Demonstrate matrix methods on a real prediction problem.</li><li>Show every matrix step transparently.</li><li>Evaluate honestly with a chronological train/test split.</li></ul></Card>
        <Card title="Five input variables"><ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">{VARS.map((v, i) => (<li key={v} className="flex items-center gap-3 rounded-xl bg-navy-900 p-3 text-sm"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand/15 text-xs font-bold text-brand">{i + 1}</span>{v}</li>))}</ol></Card>
        <Card title="Methodology" className="lg:col-span-2">
          <ol className="space-y-3 text-sm leading-relaxed text-ink-muted">
            <li><b className="text-white">1. Pair each game with the next.</b> Game 1&apos;s five stats predict Game 2&apos;s points, Game 2 predicts Game 3, and so on. N games give N−1 rows (207 rows for 208 games, split chronologically into 145 training and 62 testing samples).</li>
            <li><b className="text-white">2. Build X and Y.</b> X is an (N−1)×5 matrix of predictors; Y is the (N−1)×1 vector of next-game points.</li>
            <li><b className="text-white">3. Solve the normal equation.</b> <code className="rounded bg-navy-900 px-1.5 py-0.5 text-brand">θ = (XᵀX)⁻¹XᵀY</code> gives the five coefficients that minimise the sum of squared errors.</li>
            <li><b className="text-white">4. Predict.</b> <code className="rounded bg-navy-900 px-1.5 py-0.5 text-brand">ŷ = X_new θ</code> using the latest game&apos;s stats as X_new.</li>
            <li><b className="text-white">5. Stay numerically safe.</b> The engine checks rank, determinant and condition number. If XᵀX cannot be trusted to invert, it uses <code>numpy.linalg.lstsq</code> instead and says so.</li>
          </ol>
        </Card>
        <Card title="Technologies">{<ul className="space-y-2">{STACK.map(([a, b]) => (<li key={a} className="text-sm"><span className="font-semibold text-white">{a}</span><span className="block text-xs text-ink-muted">{b}</span></li>))}</ul>}</Card>
        <Card title="Limitations"><ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-muted">{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></Card>
      </div>
    </>
  );
}
