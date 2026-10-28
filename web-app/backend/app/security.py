import datetime as dt
import jwt
from argon2 import PasswordHasher
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import User

ph = PasswordHasher()

def make_token(u: User) -> str:
    exp = dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode({"sub": str(u.id), "exp": exp}, settings.jwt_secret, algorithm="HS256")

def current_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    tok = request.cookies.get("session")
    if not tok: return None
    try: uid = int(jwt.decode(tok, settings.jwt_secret, algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError): return None
    return db.get(User, uid)

def require_admin(u: User | None = Depends(current_user)) -> User:
    # Role is read from the database on every request, never from the token,
    # so demoting an admin takes effect immediately.
    if not u: raise HTTPException(401, "Sign in required.")
    if u.role != "admin": raise HTTPException(403, "Admin access only.")
    return u
