import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { Ctx } from "../lib/ctx";

export default function Login() {
  const { setMe } = useContext(Ctx), nav = useNavigate();
  const [mode, setMode] = useState("login"), [f, setF] = useState({ email: "", password: "" }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    try { const u = await api(`/auth/${mode}`, { method: "POST", body: f }); setMe(u); nav(u.role === "admin" ? "/admin" : "/predict"); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  const reg = mode === "register";
  return (
    <form onSubmit={go} className="glass mx-auto mt-10 max-w-md space-y-4 p-7">
      <h1 className="font-display text-3xl font-bold">{reg ? "Create an account" : "Sign in"}</h1>
      <label className="block text-sm font-medium">Email<input className="field mt-1" type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="block text-sm font-medium">Password<input className="field mt-1" type="password" required minLength={reg ? 10 : undefined} autoComplete={reg ? "new-password" : "current-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        {reg && <span className="mt-1 block text-xs font-normal text-mute">At least 10 characters.</span>}</label>
      {err && <p role="alert" className="text-sm" style={{ color: "var(--warn)" }}>{err}</p>}
      <button className="btn w-full" disabled={busy}>{busy ? "One moment…" : reg ? "Create account" : "Sign in"}</button>
      <button type="button" className="w-full text-sm text-mute underline" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? "I already have an account" : "Create an account"}</button>
    </form>);
}
