import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BANDS } from "../components/Gauge";
import { api } from "../lib/api";
import { Ctx } from "../lib/ctx";

const L = 15;
export default function Admin() {
  const nav = useNavigate(), { setMe } = useContext(Ctx);
  const [s, setS] = useState(null), [p, setP] = useState(null), [off, setOff] = useState(0), [err, setErr] = useState("");
  const fail = (e) => { if (/Sign in|Admin access/.test(e.message)) { setMe(null); nav("/login"); } else setErr(e.message); };
  useEffect(() => { api("/admin/stats").then(setS).catch(fail); }, []);
  useEffect(() => { api(`/admin/predictions?limit=${L}&offset=${off}`).then(setP).catch(fail); }, [off]);
  if (err) return <p role="alert" className="py-20 text-center text-mute">{err}</p>;
  if (!s || !p) return <p className="py-20 text-center text-mute" role="status">Loading activity…</p>;
  const lmax = Math.max(1, ...Object.values(s.by_level)), dmax = Math.max(1, ...s.by_day.map((d) => d.n));
  const figs = [["Forecasts made", s.total], ["Last 24 hours", s.last_24h], ["Average forecast", s.avg_kwh + " kWh"], ["Registered users", s.users]];
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl font-bold">Platform activity</h1>
        <a className="btn ghost" href="/api/admin/export.csv" download>Download history as CSV</a>
      </div>
      <dl className="grid grid-cols-2 divide-x divide-y divide-line border-y border-line sm:grid-cols-4 sm:divide-y-0">
        {figs.map(([k, v]) => <div key={k} className="px-5 py-5 first:pl-0"><dd className="font-display text-3xl font-bold tabular-nums">{v}</dd><dt className="mt-1 text-sm text-mute">{k}</dt></div>)}
      </dl>
      {s.total === 0 ? <p className="text-mute">No forecasts logged yet. They appear here as soon as anyone runs one.</p> : (
        <div className="grid gap-10 md:grid-cols-2">
          <section><h2 className="font-display text-xl font-semibold">Usage levels</h2>
            <div className="mt-4 space-y-2">{BANDS.map(([, , n, c]) => { const v = s.by_level[n] || 0; return (
              <div key={n} className="flex items-center gap-3 text-sm"><span className="w-20 text-mute">{n}</span>
                <div className="h-4 flex-1 rounded-full" style={{ background: "var(--line)" }}><div className="h-full rounded-full" style={{ width: (v / lmax) * 100 + "%", background: c }} /></div>
                <span className="w-8 text-right tabular-nums">{v}</span></div>); })}</div></section>
          <section><h2 className="font-display text-xl font-semibold">Last 14 days</h2>
            <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label="Forecasts per day for the last 14 days">
              {s.by_day.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 rounded-t" style={{ height: Math.max(4, (d.n / dmax) * 100) + "%", background: "var(--brand)", opacity: 0.8 }} />)}</div>
            <p className="mt-2 flex justify-between text-xs text-mute"><span>{s.by_day[0]?.day}</span><span>{s.by_day.at(-1)?.day}</span></p></section>
        </div>)}
      <section><h2 className="font-display text-xl font-semibold">Prediction log</h2>
        <div className="glass mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-mute"><tr>{["No.", "kWh", "Level", "Season", "Building", "Shift", "Students", "Temp °C", "When (UTC)", "User"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{p.items.map((r) => <tr key={r.prediction_no} className="border-t border-line">{Object.values(r).map((v, i) => <td key={i} className="px-4 py-2.5 tabular-nums">{v === "" ? "guest" : String(v)}</td>)}</tr>)}</tbody>
          </table></div>
        <div className="mt-3 flex items-center justify-between text-sm text-mute">
          <span>{p.total ? `${off + 1}–${Math.min(off + L, p.total)} of ${p.total}` : "No rows"}</span>
          <span className="flex gap-2"><button className="btn ghost" disabled={off === 0} onClick={() => setOff(Math.max(0, off - L))}>Newer</button><button className="btn ghost" disabled={off + L >= p.total} onClick={() => setOff(off + L)}>Older</button></span></div></section>
    </div>);
}
