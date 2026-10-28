import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Gauge, { NOTES, bandOf } from "../components/Gauge";
import Skyline from "../components/Skyline";
import { api } from "../lib/api";
import { DRIVERS } from "../lib/labels";

const STEPS = [
  ["What you tell it", "Any of 21 conditions: time and season, building type and occupancy, outdoor weather, HVAC and appliance load. Skip what you don’t know and the model fills the gap with a typical campus value."],
  ["What you get back", "A forecast in kWh, a usage level from Very Low to Very High, and the range a typical error would cover. Unusual inputs are accepted and flagged, never blocked."],
  ["What is kept", "Each forecast is logged for audit: the inputs, the result, and your email if you are signed in. Only administrators can read the log, and passwords are stored as one-way hashes."],
];

export default function Landing() {
  const [v, setV] = useState(180), [m, setM] = useState(null), [imp, setImp] = useState([]);
  useEffect(() => { api("/schema").then((s) => { setM(s.model); setImp((s.importances || []).slice(0, 6)); }).catch(() => {}); }, []);
  const [, , name, col] = bandOf(v), top = imp[0]?.value || 1;
  return (
    <>
      <section className="grid items-center gap-10 py-8 lg:grid-cols-[1.1fr_1fr] lg:py-12">
        <div>
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">Forecast a building’s energy use before the meter reads it.</h1>
          <p className="mt-6 max-w-xl text-lg text-mute">Describe a campus building: the hour, who is inside, the weather, how hard the HVAC is working. You get the expected load in kilowatt-hours and the range it will most likely land in.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link to="/predict" className="btn">Run a forecast</Link><a href="#how" className="btn ghost">See how it works</a></div>
          {m && <p className="mt-8 max-w-xl text-sm text-mute">The model explains {Math.round(m.r2 * 100)}% of the variation in held-out readings, and a typical forecast lands within about {Math.round(m.rmse)} kWh of the meter. It learned from {m.rows.toLocaleString()} cleaned records from campus buildings.</p>}
        </div>
        <motion.div className="glass p-6" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }}>
          <Gauge value={v} />
          <p className="-mt-2 text-center font-display text-4xl font-bold">{v} <span className="text-lg font-medium text-mute">kWh</span></p>
          <p className="mt-2 flex items-center justify-center gap-2 font-medium"><i className="inline-block h-3 w-3 rounded-full" style={{ background: col }} />{name}</p>
          <p className="mt-1 text-center text-sm text-mute">{NOTES[name]}</p>
          <label className="mt-5 block text-sm text-mute">Drag the slider: the gauge moves and the campus below lights up
            <input type="range" min="0" max="500" step="5" value={v} onChange={(e) => setV(+e.target.value)} className="mt-2 w-full accent-[var(--brand)]" />
          </label>
        </motion.div>
      </section>

      <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.3, ease: "easeOut" }} className="-mx-5 mt-2 overflow-hidden"><Skyline value={v} /></motion.div>

      <motion.section id="how" initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }}
        className="mt-14 grid gap-10 border-t border-line pt-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
        {STEPS.map(([t, d]) => <div key={t} className="md:px-8 md:first:pl-0 md:last:pr-0"><h2 className="font-display text-2xl font-semibold">{t}</h2><p className="mt-3 max-w-sm text-mute">{d}</p></div>)}
      </motion.section>

      {imp.length > 0 && (
        <section className="mt-20 grid gap-8 md:grid-cols-[1fr_1.2fr] md:items-center">
          <div>
            <h2 className="font-display text-3xl font-bold">What the model leans on</h2>
            <p className="mt-3 max-w-md text-mute">These are the real weights from the trained model. Crowd size combined with appliance load and air quality carries most of the forecast. Weather matters far less than you might expect, so the most useful inputs to get right are the first few below.</p>
          </div>
          <div className="space-y-3">
            {imp.map((d, i) => (
              <div key={d.name} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 text-mute sm:w-52">{DRIVERS[d.name] || d.name.replace(/_/g, " ")}</span>
                <div className="h-3 flex-1 rounded-full" style={{ background: "var(--line)" }}>
                  <motion.div className="h-full origin-left rounded-full" style={{ width: (d.value / top) * 100 + "%", background: "var(--brand)" }}
                    initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.08 }} />
                </div>
                <span className="w-10 text-right tabular-nums">{Math.round(d.value * 100)}%</span>
              </div>))}
          </div>
        </section>)}
    </>);
}
