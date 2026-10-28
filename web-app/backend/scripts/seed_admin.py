"""Run once: python -m scripts.seed_admin   (reads ADMIN_EMAIL / ADMIN_PASSWORD from the environment)."""
from sqlalchemy import select
from app.config import settings
from app.db import Base, SessionLocal, engine
from app.models import User
from app.security import ph

if not (settings.admin_email and settings.admin_password and len(settings.admin_password) >= 12):
    raise SystemExit("Set ADMIN_EMAIL and an ADMIN_PASSWORD of 12+ characters.")
Base.metadata.create_all(engine)
with SessionLocal() as db:
    u = db.scalar(select(User).where(User.email == settings.admin_email.lower()))
    if u: u.role = "admin"; u.password_hash = ph.hash(settings.admin_password)
    else: db.add(User(email=settings.admin_email.lower(), password_hash=ph.hash(settings.admin_password), role="admin"))
    db.commit()
print("Admin ready. Now delete ADMIN_PASSWORD from your .env.")
