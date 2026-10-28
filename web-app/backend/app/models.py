import datetime as dt
from sqlalchemy import JSON, DateTime, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base

now = lambda: dt.datetime.now(dt.timezone.utc)

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(10), default="user")   # "user" | "admin"
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=now)

class Prediction(Base):  # mirrors prediction_history.csv, plus the full input payload
    __tablename__ = "predictions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    username: Mapped[str | None] = mapped_column(String(254), nullable=True)
    kwh: Mapped[float] = mapped_column(Float)
    level: Mapped[str] = mapped_column(String(12), index=True)
    season: Mapped[str] = mapped_column(String(16))
    building: Mapped[str] = mapped_column(String(32), index=True)
    shift: Mapped[str] = mapped_column(String(16))
    students: Mapped[float] = mapped_column(Float)
    temperature: Mapped[float] = mapped_column(Float)
    inputs: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
