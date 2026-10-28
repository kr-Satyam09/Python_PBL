import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./lib/api";
import { Ctx } from "./lib/ctx";
import Landing from "./pages/Landing";
import Predict from "./pages/Predict";
import Login from "./pages/Login";
import Admin from "./pages/Admin";

const Page = ({ children }) => (
  <motion.main initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="mx-auto max-w-6xl px-5 pb-24 pt-6">{children}</motion.main>);

export default function App() {
  const loc = useLocation();
  const [me, setMe] = useState(undefined);
  const [dark, setDark] = useState(() => { try { const s = localStorage.getItem("theme"); return s ? s === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } });
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {} }, [dark]);
  useEffect(() => { api("/auth/me").then(setMe).catch(() => setMe(null)); }, []);
  const link = ({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? "bg-brand/0 underline underline-offset-8 decoration-2" : "text-mute hover:text-ink"}`;
  const out = async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); setMe(null); };
  return (
    <Ctx.Provider value={{ me, setMe }}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M3 20a10 10 0 0 1 20 0" stroke="var(--brand)" strokeWidth="3.5" fill="none" strokeLinecap="round" /><path d="M13 20l5-8" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" /></svg>Campus Load
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main">
          <NavLink to="/predict" className={link}>Forecast</NavLink>
          {me?.role === "admin" && <NavLink to="/admin" className={link}>Admin</NavLink>}
          {me ? <button onClick={out} className="px-3 py-1.5 text-sm font-medium text-mute hover:text-ink">Sign out</button> : <NavLink to="/login" className={link}>Sign in</NavLink>}
          <button onClick={() => setDark(!dark)} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} className="ml-2 grid h-9 w-9 place-items-center rounded-full border border-line">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z" />}</svg>
          </button>
        </nav>
      </header>
      <AnimatePresence mode="wait">
        <Routes location={loc} key={loc.pathname}>
          <Route path="/" element={<Page><Landing /></Page>} />
          <Route path="/predict" element={<Page><Predict /></Page>} />
          <Route path="/login" element={<Page><Login /></Page>} />
          {/* UI guard only: the API enforces admin access itself */}
          <Route path="/admin" element={me === undefined ? null : me?.role === "admin" ? <Page><Admin /></Page> : <Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
      <footer className="mx-auto max-w-6xl px-5 pb-24 text-sm text-mute lg:pb-10">Built with FastAPI, scikit-learn and React. Forecasts are estimates: the model’s typical error is about 30 kWh.</footer>
    </Ctx.Provider>);
}
