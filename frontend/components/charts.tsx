"use client";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ScatterChart, Scatter, ReferenceLine, ZAxis } from "recharts";

const AX = { stroke: "#9CA3AF", fontSize: 11, tickLine: false, axisLine: false } as const;
const TIP = { contentStyle: { background: "#101827", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, fontSize: 12 }, labelStyle: { color: "#F3F4F6" } };

export function TrendChart({ data, xKey, series, height = 240, yDomain }: {
  data: Record<string, any>[]; xKey: string; series: { key: string; name: string; color?: string; dashed?: boolean }[];
  height?: number; yDomain?: [number | string, number | string];
}) {
  return (
    <div className="w-full min-w-0" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
          <XAxis dataKey={xKey} {...AX} minTickGap={24} />
          <YAxis {...AX} domain={yDomain ?? ["auto", "auto"]} width={44} />
          <Tooltip {...TIP} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: "#9CA3AF" }} />}
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? "#F59E0B"} strokeWidth={2.2}
              strokeDasharray={s.dashed ? "5 4" : undefined} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ResidualChart({ data, height = 240 }: { data: { index: number; residual: number; split: string }[]; height?: number }) {
  return (
    <div className="w-full min-w-0" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="rgba(255,255,255,.06)" />
          <XAxis type="number" dataKey="index" name="Game #" {...AX} allowDecimals={false} />
          <YAxis type="number" dataKey="residual" name="Residual" {...AX} width={44} />
          <ZAxis range={[50, 50]} />
          <ReferenceLine y={0} stroke="#9CA3AF" strokeDasharray="4 4" />
          <Tooltip {...TIP} cursor={{ strokeDasharray: "3 3" }} />
          <Scatter name="Train" data={data.filter((d) => d.split === "train")} fill="#9CA3AF" />
          <Scatter name="Test" data={data.filter((d) => d.split === "test")} fill="#F59E0B" />
          <Legend wrapperStyle={{ fontSize: 12, color: "#9CA3AF" }} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
