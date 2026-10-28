import csv, datetime as dt, io
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from . import ml
from .config import settings
from .db import Base, SessionLocal, engine, get_db
from .models import Prediction as P, User
from .security import current_user, make_token, ph, require_admin

prod = settings.env == "production"
limiter = Limiter(key_func=get_remote_address, storage_uri=settings.redis_url or "memory://")

@asynccontextmanager
async def lifespan(_):
    Base.metadata.create_all(engine)
    if settings.admin_email and settings.admin_password and len(settings.admin_password) >= 12:
        email = settings.admin_email.lower()   # first deploy: create the admin from env vars if missing
        with SessionLocal() as db:
            if not db.scalar(select(User).where(User.email == email)):
                try: db.add(User(email=email, password_hash=ph.hash(settings.admin_password), role="admin")); db.commit()
                except Exception: db.rollback()
    yield

app = FastAPI(title="Energy Predictor API", lifespan=lifespan, redoc_url=None,
              docs_url=None if prod else "/docs", openapi_url=None if prod else "/openapi.json")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_credentials=True,
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

@app.middleware("http")
async def secure_headers(request: Request, call_next):
    r = await call_next(request)
    r.headers.update({"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
                      "Referrer-Policy": "same-origin"})
    if request.url.path.startswith("/api"): r.headers["Cache-Control"] = "no-store"
    return r

class Register(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)
class PredictIn(BaseModel):
    inputs: dict[str, str | float | int | None]

def _session(resp: Response, u: User):
    resp.set_cookie("session", make_token(u), httponly=True, secure=settings.cookie_secure,
                    samesite=settings.cookie_samesite, max_age=settings.jwt_expire_minutes * 60, path="/")
    return {"email": u.email, "role": u.role}

@app.get("/api/health")
def health(): return {"ok": True}

@app.get("/api/schema")
def schema(): return ml.public_schema()

@app.post("/api/auth/register", status_code=201)
@limiter.limit("5/minute")
def register(request: Request, body: Register, response: Response, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)): raise HTTPException(409, "That email is already registered.")
    u = User(email=email, password_hash=ph.hash(body.password))   # role is always "user"; admins come only from the seed script
    db.add(u); db.commit()
    return _session(response, u)

@app.post("/api/auth/login")
@limiter.limit("10/minute")
def login(request: Request, body: Login, response: Response, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    try: ok = bool(u) and ph.verify(u.password_hash, body.password)
    except Exception: ok = False
    if not ok: raise HTTPException(401, "Email or password is incorrect.")
    return _session(response, u)

@app.post("/api/auth/logout")
def logout(response: Response):
    response.delete_cookie("session", path="/"); return {"ok": True}

@app.get("/api/auth/me")
def me(u: User | None = Depends(current_user)): return {"email": u.email, "role": u.role} if u else None

@app.post("/api/predict")
@limiter.limit("30/minute")
def predict(request: Request, body: PredictIn, db: Session = Depends(get_db), u: User | None = Depends(current_user)):
    out = ml.predict(body.inputs)
    c = out.pop("clean")
    db.add(P(user_id=u.id if u else None, username=u.email if u else None, kwh=out["kwh"], level=out["level"],
             season=c["Season"], building=c["Building_Type"], shift=c["Shift"], students=c["Students_Present"],
             temperature=c["Temperature_C"], inputs=c))
    db.commit()
    return out

# ---------------- admin (RBAC is enforced here, not in the UI) ----------------
COLS = ["prediction_no", "predicted_kWh", "level", "season", "building", "shift", "students", "temperature", "timestamp", "username"]
def _row(r: P): return dict(zip(COLS, [r.id, r.kwh, r.level, r.season, r.building, r.shift, r.students, r.temperature,
                                        r.created_at.strftime("%Y-%m-%d %H:%M"), r.username or ""]))

@app.get("/api/admin/stats")
def stats(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    now = dt.datetime.now(dt.timezone.utc); day = func.date(P.created_at)
    count = lambda *w: db.scalar(select(func.count(P.id)).where(*w))
    grp = lambda col: {k: n for k, n in db.execute(select(col, func.count()).group_by(col))}
    return {"total": count(), "last_24h": count(P.created_at >= now - dt.timedelta(days=1)),
            "avg_kwh": round(db.scalar(select(func.avg(P.kwh))) or 0, 1), "users": db.scalar(select(func.count(User.id))),
            "by_level": grp(P.level), "by_building": grp(P.building),
            "by_day": [{"day": str(d), "n": n} for d, n in db.execute(
                select(day, func.count()).where(P.created_at >= now - dt.timedelta(days=14)).group_by(day).order_by(day))]}

@app.get("/api/admin/predictions")
def predictions(limit: int = Query(15, ge=1, le=200), offset: int = Query(0, ge=0),
                db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.scalars(select(P).order_by(P.id.desc()).limit(limit).offset(offset)).all()
    return {"total": db.scalar(select(func.count(P.id))), "items": [_row(r) for r in rows]}

@app.get("/api/admin/export.csv")
def export(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@")) else x   # CSV-injection guard
    buf = io.StringIO(); w = csv.writer(buf); w.writerow(COLS)
    for r in db.scalars(select(P).order_by(P.id).limit(50000)): w.writerow([safe(v) for v in _row(r).values()])
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=prediction_history.csv"})

# ---------------- one-service deploy: serve the built React app ----------------
_static = Path(settings.static_dir).resolve()
if (_static / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=_static / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = (_static / path).resolve()
        if path and not path.startswith("api/") and f.is_file() and _static in f.parents: return FileResponse(f)
        if path.startswith("api/"): raise HTTPException(404, "Not found.")
        return FileResponse(_static / "index.html")   # client-side routes like /predict
