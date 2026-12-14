import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Integer, Boolean, DateTime, ForeignKey, Text, UniqueConstraint
from sqlalchemy.types import JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def now_utc():
    return datetime.now(timezone.utc)


class Profile(Base):
    __tablename__ = "profiles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(120), default="Student")
    institution: Mapped[str] = mapped_column(String(180), default="VIT Vellore")
    degree: Mapped[str] = mapped_column(String(80), default="B.Tech")
    branch: Mapped[str] = mapped_column(String(120), default="Computer Science")
    year: Mapped[int] = mapped_column(Integer, default=2)
    team_size: Mapped[int] = mapped_column(Integer, default=1)
    interests: Mapped[list] = mapped_column(JSON, default=list)
    skills: Mapped[list] = mapped_column(JSON, default=list)
    preferred_mode: Mapped[str] = mapped_column(String(20), default="any")
    preferred_location: Mapped[str] = mapped_column(String(120), default="India")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

    portfolio_entries: Mapped[list["PortfolioEntry"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    saved_events: Mapped[list["SavedEvent"]] = relationship(back_populates="profile", cascade="all, delete-orphan")


class PortfolioEntry(Base):
    __tablename__ = "portfolio_entries"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30), default="project")
    title: Mapped[str] = mapped_column(String(220))
    description: Mapped[str] = mapped_column(Text, default="")
    technologies: Mapped[list] = mapped_column(JSON, default=list)
    confirmed: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    profile: Mapped[Profile] = relationship(back_populates="portfolio_entries")


class SearchJob(Base):
    __tablename__ = "search_jobs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    query_window_days: Mapped[int] = mapped_column(Integer, default=60)
    search_interests: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)


class SearchProgress(Base):
    __tablename__ = "search_progress"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("search_jobs.id", ondelete="CASCADE"), index=True)
    event_type: Mapped[str] = mapped_column(String(50), default="progress")
    message: Mapped[str] = mapped_column(Text)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    job_id: Mapped[str] = mapped_column(ForeignKey("search_jobs.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(260))
    organiser: Mapped[str] = mapped_column(String(200), default="Not stated")
    event_type: Mapped[str] = mapped_column(String(60), default="Hackathon")
    description: Mapped[str] = mapped_column(Text, default="")
    start_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    end_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    registration_deadline: Mapped[str | None] = mapped_column(String(40), nullable=True)
    mode: Mapped[str] = mapped_column(String(30), default="unknown")
    venue: Mapped[str] = mapped_column(String(220), default="Not stated")
    region: Mapped[str] = mapped_column(String(120), default="Not stated")
    eligibility_text: Mapped[str] = mapped_column(Text, default="Not stated")
    eligibility_label: Mapped[str] = mapped_column(String(30), default="Unclear")
    eligibility_reason: Mapped[str] = mapped_column(Text, default="Eligibility details were not clear on the source page.")
    team_size: Mapped[str] = mapped_column(String(80), default="Not stated")
    fee: Mapped[str] = mapped_column(String(80), default="Not stated")
    prize_pool: Mapped[str] = mapped_column(String(120), default="Not stated")
    themes: Mapped[list] = mapped_column(JSON, default=list)
    event_url: Mapped[str] = mapped_column(Text)
    registration_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    sources: Mapped[list] = mapped_column(JSON, default=list)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="unverified")
    score: Mapped[int] = mapped_column(Integer, default=0)
    score_breakdown: Mapped[dict] = mapped_column(JSON, default=dict)
    reasons: Mapped[list] = mapped_column(JSON, default=list)


class SavedEvent(Base):
    __tablename__ = "saved_events"
    __table_args__ = (UniqueConstraint("profile_id", "event_id", name="uq_profile_event"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    event_id: Mapped[str] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    profile: Mapped[Profile] = relationship(back_populates="saved_events")
