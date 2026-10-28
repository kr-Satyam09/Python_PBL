// Same-origin calls only; the session lives in an httpOnly cookie that JavaScript cannot read.
export async function api(path, { body, ...opts } = {}) {
  const r = await fetch("/api" + path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...opts, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof data?.detail === "string" ? data.detail : r.status === 429 ? "Too many requests. Wait a moment and try again." : "That didn’t go through. Check the values and try again.");
  return data;
}
