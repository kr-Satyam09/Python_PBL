import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Gauge, { bandOf } from "../components/Gauge";
import { api } from "../lib/api";
import { nm } from "../lib/labels";
import { History, Importances, InputVsTypical } from "../components/Charts";

const ESSENTIAL = ["Building_Type", "Event_Type", "Occupancy_Level", "Students_Present", "Appliance_Usage", "CO2_Level_ppm", "Time_of_Day", "Season", "Temperature_C", "HVAC_Mode"];
const MORE = [["When", ["Day_of_Week", "Month", "Shift"]], ["The building", ["Maintenance_Status", "HVAC_Usage_kW", "Lighting_Usage_kW", "Water_Usage_Liters"]], ["Outside", ["Weather_Condition", "Humidity_Percent", "Wind_Speed_kmh", "Solar_Radiation_Wm2"]]];
const HEAVY = new Set(["Students_Present", "Appliance_Usage", "CO2_Level_ppm"]);   // top drivers in the trained model
const PRESETS = [
  ["Exam day in the library", { Building_Type: "Library", Event_Type: "Exam", Occupancy_Level: "Full", Students_Present: "420", Appliance_Usage: "45", CO2_Level_ppm: "780", Time_of_Day: "14", Season: "Fall", Temperature_C: "22", HVAC_Mode: "Heating" }],
  ["Hot afternoon at the gym", { Building_Type: "Gymnasium", Event_Type: "Sports_Event", Occupancy_Level: "High", Students_Present: "350", Appliance_Usage: "30", CO2_Level_ppm: "720", Time_of_Day: "16", Season: "Summer", Temperature_C: "36", HVAC_Mode: "Cooling" }],
  ["Busy lab, spring morning", { Building_Type: "Laboratory", Event_Type: "Regular_Class", Occupancy_Level: "High", Students_Present: "180", Appliance_Usage: "40", CO2_Level_ppm: "600", Time_of_Day: "10", Season: "Spring", Temperature_C: "24", HVAC_Mode: "Auto" }],
  ["Empty auditorium, holiday night", { Building_Type: "Auditorium", Event_Type: "Holiday", Occupancy_Level: "Low", Students_Present: "8", Appliance_Usage: "4", CO2_Level_ppm: "420", Time_of_Day: "23", Season: "Winter", Temperature_C: "16", HVAC_Mode: "Off" }],
];
const fmt = (n) => (Math.abs(n) >= 1e6 ? n.toExponential(2) : Math.round(n).toLocaleString());

// Shows where the typed value sits against the usual range. Outside the range is flagged, never blocked.
function Meter({ raw, lo, hi, med }) {
  const span = hi - lo, min = lo - span * 0.25, max = hi + span * 0.25;
  const pos = (x) => Math.min(100, Math.max(0, ((x - min) / (max - min)) * 100));
  const v = parseFloat(raw), empty = !Number.isFinite(v), val = empty ? med : v, out = !empty && (v < lo || v > hi);
  return (
    <div className="mt-2">
      <div className="relative h-1.5 rounded-full" style={{ background: "var(--line)" }}>
        <div className="absolute h-full rounded-full" style={{ left: pos(lo) + "%", width: pos(hi) - pos(lo) + "%", background: "color-mix(in srgb, var(--brand) 32%, transparent)" }} />
        <motion.i className="absolute -top-1 block h-3.5 w-3.5 rounded-full" animate={{ left: pos(val) + "%" }} transition={{ type: "spring", stiffness: 300, damping: 28 }}
          style={{ marginLeft: -7, background: empty ? "var(--mute)" : out ? "var(--warn)" : "var(--brand)" }} />
      </div>
      <p className="mt-1.5 min-h-[1.1rem] text-xs" style={{ color: out ? "var(--warn)" : "var(--mute)" }}>
        {empty ? `Not set. Using the typical ${+med.toFixed(1)}.` : out ? `Outside the usual ${lo}–${hi}. Still accepted.` : ""}
      </p>
    </div>);
}

function Pills({ k, options, value, onChange }) {
  return (
    <div className="sm:col-span-2">
      <span id={"l-" + k} className="text-sm font-medium">{nm(k)}</span>
      <div role="radiogroup" aria-labelledby={"l-" + k} className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => <button type="button" key={o} role="radio" aria-checked={value === o} className="pill" onClick={() => onChange(value === o ? "" : o)}>{o.replace(/_/g, " ")}</button>)}
      </div>
    </div>);
}

export default function Predict() {
  const [schema, setSchema] = useState(null), [err, setErr] = useState(""), [vals, setVals] = useState({}), [res, setRes] = useState(null), [prev, setPrev] = useState(null), [busy, setBusy] = useState(false), [more, setMore] = useState(false), [hist, setHist] = useState([]);
  const out = useRef(null);
  useEffect(() => { api("/schema").then(setSchema).catch((e) => setErr(e.message)); }, []);
  useEffect(() => {   // on phones the result sits below the form: bring it into view
    if (res && matchMedia("(max-width:1023px)").matches) out.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [res]);
  if (!schema) return <p className="py-20 text-center text-mute" role="status">{err || "Loading the model’s options…"}</p>;

  const set = (k, v) => setVals((p) => ({ ...p, [k]: v }));
  const num = (k) => { const v = parseFloat(vals[k]); return Number.isFinite(v) ? v : schema.numeric[k].median; };
  const total = Object.keys(schema.numeric).length + Object.keys(schema.categorical).length;
  const filled = Object.values(vals).filter((v) => v !== "" && v != null).length;
  const outside = Object.entries(schema.numeric).filter(([k, { range: [lo, hi] }]) => { const v = parseFloat(vals[k]); return Number.isFinite(v) && (v < lo || v > hi); }).length;
  const combos = [["Crowd × appliance load", "Students_Present", "Appliance_Usage"], ["CO₂ × crowd", "CO2_Level_ppm", "Students_Present"], ["Temperature × humidity", "Temperature_C", "Humidity_Percent"], ["HVAC × appliance", "HVAC_Usage_kW", "Appliance_Usage"]];
  const delta = res && prev ? res.kwh - prev.kwh : null;

  async function run(values) {
    setBusy(true); setErr("");
    try { const r = await api("/predict", { method: "POST", body: { inputs: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "")) } }); setPrev(res); setRes(r); setHist((h) => [...h, { n: (h.at(-1)?.n || 0) + 1, kwh: r.kwh, level: r.level }].slice(-20)); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  const field = (k) => schema.numeric[k] ? (
    <div key={k}>
      <label htmlFor={k} className="text-sm font-medium">{nm(k)}{HEAVY.has(k) && <span className="ml-2 text-xs font-normal text-mute">strong influence</span>}</label>
      <input id={k} type="number" step="any" inputMode="decimal" className="field mt-1" value={vals[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={String(+schema.numeric[k].median.toFixed(1))} />
      <Meter raw={vals[k]} lo={schema.numeric[k].range[0]} hi={schema.numeric[k].range[1]} med={schema.numeric[k].median} />
    </div>) : <Pills key={k} k={k} options={schema.categorical[k]} value={vals[k] ?? ""} onChange={(v) => set(k, v)} />;
  const label = busy ? "Forecasting…" : "Forecast energy use";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
      <form id="f" onSubmit={(e) => { e.preventDefault(); run(vals); }} noValidate className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold">Describe the building</h1>
          <p className="mt-2 max-w-xl text-mute">Start with the essentials, or try an example. Anything left blank uses a typical campus value, and nothing is rejected for being unusual.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2"><span className="text-sm text-mute">Try an example:</span>
            {PRESETS.map(([n, v]) => <button type="button" key={n} className="pill" disabled={busy} onClick={() => { setVals(v); run(v); }}>{n}</button>)}</div>
        </div>
        <fieldset className="glass p-5 sm:p-6">
          <legend className="px-2 font-display text-xl font-semibold">The essentials</legend>
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{ESSENTIAL.map(field)}</div>
        </fieldset>
        <button type="button" className="btn ghost w-full" aria-expanded={more} aria-controls="more" onClick={() => setMore(!more)}>{more ? "Hide the extra inputs" : "Fine-tune with 11 more inputs"}</button>
        <AnimatePresence initial={false}>{more && (
          <motion.div id="more" key="more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="-mx-1 space-y-6 overflow-hidden px-1 py-1">
            {MORE.map(([title, keys]) => (
              <fieldset key={title} className="glass p-5 sm:p-6"><legend className="px-2 font-display text-xl font-semibold">{title}</legend>
                <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{keys.map(field)}</div></fieldset>))}
          </motion.div>)}</AnimatePresence>
      </form>

      <aside className="space-y-4 self-start lg:sticky lg:top-6">
        <div className="glass p-5">
          <div className="flex items-baseline justify-between"><h2 className="font-display text-xl font-semibold">Your request</h2>
            {filled > 0 && <button type="button" className="text-sm text-mute underline" onClick={() => { setVals({}); setRes(null); setPrev(null); }}>Clear all</button>}</div>
          <p className="mt-2 text-sm text-mute">{filled} of {total} fields set. The other {total - filled} use typical values.{outside > 0 && <span style={{ color: "var(--warn)" }}> {outside} outside the usual range, so treat the result with care.</span>}</p>
          <p className="mt-4 text-sm font-medium">The model also combines these pairs</p>
          <dl className="mt-1 divide-y divide-line text-sm">{combos.map(([n, a, b]) => <div key={n} className="flex justify-between py-1.5"><dt className="text-mute">{n}</dt><dd className="tabular-nums">{fmt(num(a) * num(b))}</dd></div>)}</dl>
          <button form="f" type="submit" className="btn mt-5 hidden w-full lg:inline-flex" disabled={busy}>{label}</button>
          {err && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--warn)" }}>{err}</p>}
        </div>
        <div ref={out} aria-live="polite" className="scroll-mt-4">
          <AnimatePresence>{res && (
            <motion.div key={res.kwh + res.level + filled} className="glass p-5" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              <Gauge value={res.kwh} low={res.low} high={res.high} />
              <p className="-mt-1 text-center font-display text-5xl font-bold">{res.kwh.toFixed(1)}<span className="text-xl font-medium text-mute"> kWh</span></p>
              <p className="mt-2 flex items-center justify-center gap-2 font-medium"><i className="inline-block h-3 w-3 rounded-full" style={{ background: bandOf(res.kwh)[3] }} />{res.level}</p>
              <p className="mt-1 text-center text-sm text-mute">{res.note}</p>
              <p className="mt-3 text-center text-sm">Most likely between <b>{res.low}</b> and <b>{res.high}</b> kWh.</p>
              <a href="#insights" className="mt-2 block text-center text-sm underline">See the charts behind this forecast</a>
              {delta !== null && <p className="mt-1 text-center text-sm text-mute">{delta >= 0 ? "+" : "−"}{Math.abs(delta).toFixed(1)} kWh compared with your previous forecast.</p>}
              {res.warnings.length > 0 && <ul className="mt-3 space-y-1 text-sm" style={{ color: "var(--warn)" }}>{res.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
              {res.defaulted.length > 0 && <details className="mt-3 text-sm text-mute"><summary className="cursor-pointer">Typical values were used for {res.defaulted.length} fields</summary><p className="mt-1">{res.defaulted.map(nm).join(", ")}</p></details>}
            </motion.div>)}</AnimatePresence>
        </div>
      </aside>
      {res && (
        <section id="insights" className="scroll-mt-6 space-y-6 lg:col-span-2">
          <h2 className="font-display text-3xl font-bold">Behind the forecast</h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <InputVsTypical key={"i" + hist.at(-1)?.n} values={res.values} schema={schema} />
            <Importances key={"m" + hist.at(-1)?.n} items={schema.importances} />
          </div>
          <History items={hist} />
        </section>)}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line p-3 lg:hidden" style={{ background: "var(--bg)" }}>
        <button form="f" type="submit" className="btn w-full" disabled={busy}>{label}</button></div>
    </div>);
}
