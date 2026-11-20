import { fmtSci } from "@/lib/format";

/** Renders a real matrix returned by NumPy with row/column labels and bracket styling. */
export function MatrixTable({ name, data, rows, cols, highlight, maxRows = 14 }: {
  name: string; data: number[][]; rows?: string[]; cols?: string[]; highlight?: boolean; maxRows?: number;
}) {
  const shown = data.slice(0, maxRows);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-white">
        <span className="font-mono text-brand">{name}</span>
        <span className="text-xs font-normal text-ink-muted">{data.length} × {data[0]?.length ?? 0}</span>
      </figcaption>
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-navy-900">
        <table className="w-full border-collapse font-mono text-xs sm:text-sm">
          {cols && (
            <thead><tr>
              {rows && <th className="px-3 py-2" />}
              {cols.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 text-right text-[11px] font-medium text-ink-muted">{c}</th>)}
            </tr></thead>
          )}
          <tbody>
            {shown.map((r, i) => (
              <tr key={i} className="border-t border-white/5">
                {rows && <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left text-[11px] font-medium text-ink-muted">{rows[i]}</th>}
                {r.map((v, j) => (
                  <td key={j} className={`whitespace-nowrap px-3 py-1.5 text-right tabular-nums ${highlight ? "font-semibold text-brand" : "text-ink"}`}>{fmtSci(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length > maxRows && <p className="mt-1 text-xs text-ink-muted">Showing first {maxRows} of {data.length} rows.</p>}
    </figure>
  );
}
