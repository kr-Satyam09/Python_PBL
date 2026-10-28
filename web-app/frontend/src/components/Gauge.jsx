import { useEffect } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";

export const BANDS = [[0, 50, "Very Low", "#4C5BD4"], [50, 150, "Low", "#1FA39A"], [150, 250, "Moderate", "#F2B33D"], [250, 350, "High", "#EF6A3A"], [350, 500, "Very High", "#C2308A"]];
export const NOTES = { "Very Low": "Minimal activity: likely off-hours or a holiday.", Low: "Light usage: few appliances or students present.", Moderate: "A normal day with regular activity.", High: "Heavy usage: many students, high appliance load.", "Very High": "Peak usage: consider energy-saving measures." };
export const bandOf = (v) => BANDS.find((b) => v < b[1]) || BANDS[4];

const C = 200, R = 150, MAX = 500;
const pt = (v, r = R) => { const t = Math.PI * (1 - Math.min(Math.max(v, 0), MAX) / MAX); return [C + r * Math.cos(t), C - r * Math.sin(t)]; };
const arc = (a, b, r = R) => { const [x0, y0] = pt(a + 1.2, r), [x1, y1] = pt(b - 1.2, r); return `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`; };

export default function Gauge({ value, low, high }) {
  const reduce = useReducedMotion();
  const s = useSpring(0, { stiffness: 55, damping: 13 });
  useEffect(() => { reduce ? s.jump(value) : s.set(value); }, [value, reduce, s]);
  const x = useTransform(s, (v) => pt(v, R - 14)[0]), y = useTransform(s, (v) => pt(v, R - 14)[1]);
  return (
    <svg viewBox="0 0 400 215" className="w-full" role="img" aria-label={`Gauge reading ${Math.round(value)} kilowatt-hours, ${bandOf(value)[2]}`}>
      {BANDS.map(([a, b, n, col]) => <path key={n} d={arc(a, b)} stroke={col} strokeWidth="22" fill="none" />)}
      {low != null && <path d={arc(low, Math.min(high, MAX), R + 20)} stroke="var(--ink)" strokeWidth="3" fill="none" opacity=".55" />}
      <motion.line x1={C} y1={C} x2={x} y2={y} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      <circle cx={C} cy={C} r="9" fill="var(--ink)" />
    </svg>);
}
