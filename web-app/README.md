# Campus Load: Energy Consumption Prediction Service

FastAPI serves your Gradient Boosting model (R² 0.8146, RMSE 30.46 kWh) and a React app talks to it.
Predictions are stored in a database in the same shape as `prediction_history.csv`.

```
energy-predictor/
├── backend/
│   ├── app/
│   │   ├── config.py      all secrets/settings, read from environment only
│   │   ├── db.py          SQLAlchemy engine + session (pooled for Postgres)
│   │   ├── models.py      User(role), Prediction (mirrors prediction_history.csv)
│   │   ├── security.py    argon2 hashing, JWT cookie, current_user, require_admin (RBAC)
│   │   ├── ml.py          loads the .pkl files once per worker; same pipeline as predict.ipynb
│   │   └── main.py        routes: auth, /predict, /schema, /admin/*
│   ├── scripts/seed_admin.py   creates the first admin from env vars
│   ├── saved_model/       best_model, scaler, label_encoders, model_info (.pkl)  [gitignored]
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.jsx            routes, page transitions, theme toggle, auth state
    │   ├── pages/             Landing, Predict, Login, Admin
    │   ├── components/Gauge.jsx
    │   └── lib/               api.js (same-origin fetch), ctx.js
    ├── tailwind.config.js, vite.config.js, index.html
```

## Run locally

```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then fill in JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (see below)
python -m scripts.seed_admin    # creates your admin account, then delete ADMIN_PASSWORD from .env
uvicorn app.main:app --reload   # http://localhost:8000/docs (dev only)

# frontend (second terminal)
cd frontend && npm install && npm run dev    # http://localhost:5173, /api is proxied to :8000
```

## Environment variables and keeping them hidden

All secrets live in `backend/.env` and are read only by the Python process. The browser never receives them.

| Variable | Purpose | How to set |
|---|---|---|
| `JWT_SECRET` | Signs session tokens. App refuses to start if missing or under 32 chars. | `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `DATABASE_URL` | DB connection string including password. | Dev: `sqlite:///./dev.db`. Prod: `postgresql+psycopg://user:pass@host:5432/energy` |
| `COOKIE_SECURE` | Cookie only sent over HTTPS. | `false` locally, **`true` in production** |
| `COOKIE_SAMESITE` | CSRF defense. | `lax` when the site and API share a domain (recommended) |
| `CORS_ORIGINS` | Exact origins allowed to call the API. | `https://your-domain.com` (no wildcards) |
| `REDIS_URL` | Shared rate-limit counters across workers. | `redis://:password@host:6379/0` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | One-time admin creation. | 12+ char password. Delete the password after seeding. |
| `ENV` | `production` disables `/docs` and auto-creating tables. | `production` |

Rules that keep them hidden:

1. **Never commit `.env`.** `.gitignore` already excludes it. Commit only `.env.example` (empty values).
2. **Never put a secret in the frontend.** Every `VITE_*` variable is baked into the public JavaScript bundle. This project deliberately has none; the frontend calls `/api` on its own origin.
3. **In production, inject variables from your platform** (Docker/Kubernetes secrets, AWS Secrets Manager, Render/Fly/Railway env settings) instead of a file on disk.
4. **The session is an httpOnly cookie**, so page JavaScript (including an XSS payload) cannot read it.
5. **Rotate `JWT_SECRET`** if it ever leaks. This signs everyone out, which is the intended effect.
6. **Only load `.pkl` files you trust.** Pickle can execute code on load. Keep `saved_model/` out of public storage and pin `scikit-learn==1.8.0` (the version that produced your files).

## What enforces access control

- `require_admin` (backend/app/security.py) guards every `/api/admin/*` route. No cookie gives 401, a normal user gives 403. It re-reads the role from the database on each request, so demoting an admin takes effect immediately.
- Registration always creates role `user`. Admins can only be created by the seed script, which needs server access.
- The `/admin` page guard in React is cosmetic. The API is the real gate.
- Also in place: argon2 password hashing, rate limits (login 10/min, register 5/min, predict 30/min per IP), strict CORS, security headers, CSV-injection escaping on export, generic login errors.

## Production and scaling

```bash
# one process per core; each worker loads the model once (stateless, so add more instances freely)
gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w 4 -b 127.0.0.1:8000 --forwarded-allow-ips="*"
cd frontend && npm run build        # serve dist/ as static files
```

Serve both from one domain so cookies stay same-site. Minimal nginx:

```nginx
server {
  listen 443 ssl;  server_name your-domain.com;
  root /var/www/energy/dist;
  location / { try_files $uri /index.html; }
  location /api/ { proxy_pass http://127.0.0.1:8000; proxy_set_header X-Forwarded-For $remote_addr; client_max_body_size 64k; }
}
```

Use Postgres and Redis in production (SQLite and in-memory limits are single-instance only). Scale by adding backend instances behind the load balancer.

## Not included

Docker/CI files, automated tests, Alembic migrations (tables are created by the seed script), a per-user "my history" page, and an admin user-management screen.

## Put it online (free): GitHub + Render + Neon

The Dockerfile builds the React app and serves it from the same FastAPI service, so cookies stay same-site and there is one URL.
`backend/saved_model/*.pkl` must be committed so the build can see them (they are small).

1. **Database.** Create a free project at neon.com, copy the connection string (`postgresql://...?sslmode=require`).
2. **GitHub.** Push this folder to a new repository (the `.env` is already ignored).
3. **Render.** New > Blueprint > pick the repo (it reads `render.yaml`). When prompted, set
   `DATABASE_URL` (the Neon string), `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (12+ chars). `JWT_SECRET` is generated for you.
4. Wait for the build (about 5 minutes). Open the `*.onrender.com` URL and sign in with the admin email and password.
   On first start the app creates the tables and the admin account automatically.

Notes: a free Render service sleeps after 15 minutes idle and takes about a minute to wake, so open the link before showing it to someone.
Free-tier limits change; check the Render and Neon pricing pages. To test the container locally:
`docker build -t campus-load . && docker run -p 8000:8000 -e JWT_SECRET=$(openssl rand -hex 32) -e COOKIE_SECURE=false campus-load`
