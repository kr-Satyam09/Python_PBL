import { motion } from "framer-motion";
import { BANDS, bandOf } from "./Gauge";
import { DRIVERS, nm } from "../lib/labels";

const Card = ({ title, note, children }) => (
  <div className="glass p-5 sm:p-6"><h3 className="font-display text-xl font-semibold">{title}</h3><p className="mt-1 text-sm text-mute">{note}</p><div className="mt-4">{children}</div></div>);

const Bar = ({ w, color, delay = 0, h = "h-2.5" }) => (
  <div className={`${h} rounded-full`} style={{ background: "var(--line)" }}>
    <motion.div className={`${h} origin-left rounded-full`} style={{ width: Math.max(2, w) + "%", background: color }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, delay }} />
  </div>);

const short = (k) => nm(k).replace(/ \(.*\)$/, "");
const f = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : +v.toFixed(1));

export function InputVsTypical({ values, schema }) {
  return (
    <Card title="Your inputs vs typical values" note="Each row is scaled to its own larger value, so small and large units are comparable. Blank inputs sit exactly on the typical value.">
      <div className="mb-3 flex gap-4 text-xs text-mute">
        <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: "var(--brand)" }} />Yours</span>
        <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: "var(--mute)" }} />Typical (median)</span></div>
      <div className="space-y-3">
        {Object.keys(schema.numeric).map((k, i) => {
          const mine = values[k], med = schema.numeric[k].median, top = Math.max(Math.abs(mine), Math.abs(med), 1e-9);
          return (
            <div key={k} className="text-sm">
              <div className="flex justify-between"><span>{short(k)}</span><span className="tabular-nums text-mute">{f(mine)} vs {f(med)}</span></div>
              <div className="mt-1 space-y-1">
                <Bar w={(Math.abs(mine) / top) * 100} color="var(--brand)" delay={i * 0.03} />
                <Bar w={(Math.abs(med) / top) * 100} color="var(--mute)" delay={i * 0.03 + 0.05} h="h-1.5" /></div>
            </div>);
        })}
      </div>
    </Card>);
}

export function Importances({ items }) {
  const top = items[0]?.value || 1;
  return (
    <Card title="What the model weighs most" note="Overall importance across the whole model, so it is the same for every forecast. The top two are combinations the model builds itself (crowd × appliance load, CO₂ × crowd).">
      <div className="space-y-2.5">
        {items.map((d, i) => (
          <div key={d.name} className="flex items-center gap-3 text-sm">
            <span className="w-40 shrink-0 text-mute sm:w-48">{DRIVERS[d.name] || d.name.replace(/_/g, " ")}</span>
            <div className="flex-1"><Bar w={(d.value / top) * 100} color={i < 2 ? "var(--brand)" : "color-mix(in srgb, var(--brand) 45%, transparent)"} delay={i * 0.05} /></div>
            <span className="w-12 text-right tabular-nums">{d.value.toFixed(3)}</span>
          </div>))}
      </div>
    </Card>);
}

export function History({ items }) {
  const W = 640, H = 240, L = 44, R = 16, T = 18, B = 28, max = Math.max(500, ...items.map((i) => i.kwh * 1.1));
  const x = (i) => (items.length < 2 ? (L + W - R) / 2 : L + (i / (items.length - 1)) * (W - L - R));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  return (
    <Card title="Your forecasts this visit" note="Dots are coloured by usage level. This list lives only in this browser tab; the admin log keeps every forecast.">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${items.length} forecasts this visit, latest ${Math.round(items.at(-1).kwh)} kilowatt-hours`}>
        {[0, ...BANDS.slice(1).map((b) => b[0])].map((a) => (
          <g key={a}><line x1={L} x2={W - R} y1={y(a)} y2={y(a)} stroke="var(--line)" strokeDasharray="3 4" />
            <text x={L - 6} y={y(a) + 4} textAnchor="end" fontSize="11" fill="var(--mute)">{a}</text></g>))}
        <polyline points={items.map((d, i) => `${x(i)},${y(d.kwh)}`).join(" ")} fill="none" stroke="var(--mute)" strokeDasharray="4 4" />
        {items.map((d, i) => (
          <g key={d.n}>
            <motion.circle cx={x(i)} cy={y(d.kwh)} fill={bandOf(d.kwh)[3]} initial={{ r: 0 }} animate={{ r: 6 }} />
            <text x={x(i)} y={y(d.kwh) - 11} textAnchor="middle" fontSize="11" fill="var(--ink)">{Math.round(d.kwh)}</text>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--mute)">#{d.n}</text></g>))}
      </svg>
    </Card>);
}
