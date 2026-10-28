import { useMemo } from "react";
import { bandOf } from "./Gauge";

// x, width, height of each building. Windows light up as the load rises, in the colour of the current usage band.
const B = [[0, 64, 100], [72, 52, 140], [132, 80, 86], [220, 60, 160], [288, 86, 116], [382, 58, 132], [448, 76, 96], [532, 60, 158], [600, 86, 122], [694, 56, 92], [758, 74, 146], [840, 64, 108], [912, 82, 132], [1002, 58, 164], [1068, 64, 102], [1140, 58, 126]];
const rnd = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

export default function Skyline({ value }) {
  const wins = useMemo(() => B.flatMap(([x, w, h], bi) => {
    const out = [], cols = Math.floor((w - 12) / 16), rows = Math.floor((h - 14) / 20);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x + 8 + c * 16, y: 220 - h + 10 + r * 20, k: rnd(bi * 977 + r * 41 + c * 13 + 1) });
    return out;
  }), []);
  const frac = Math.min(1, value / 500), col = bandOf(value)[3];
  return (
    <svg viewBox="0 0 1200 220" className="w-full" preserveAspectRatio="xMidYMax slice" role="img" aria-label={`Campus skyline with ${Math.round(frac * 100)} percent of windows lit`}>
      {B.map(([x, w, h], i) => <rect key={i} x={x} y={220 - h} width={w} height={h} rx="3" style={{ fill: "color-mix(in srgb, var(--ink) 9%, transparent)" }} />)}
      {wins.map((q, i) => <rect key={i} x={q.x} y={q.y} width="9" height="12" rx="1.5" style={{ fill: q.k < frac ? col : "var(--ink)", opacity: q.k < frac ? 1 : 0.1, transition: "fill .35s, opacity .35s" }} />)}
      <line x1="0" x2="1200" y1="219" y2="219" stroke="var(--line)" />
    </svg>);
}
