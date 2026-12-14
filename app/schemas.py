from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, HttpUrl, ConfigDict


class ProfileCreate(BaseModel):
    name: str = Field(default="Student", max_length=120)
    institution: str = Field(default="VIT Vellore", max_length=180)
    degree: str = Field(default="B.Tech", max_length=80)
    branch: str = Field(default="Computer Science", max_length=120)
    year: int = Field(default=2, ge=1, le=8)
    team_size: int = Field(default=1, ge=1, le=20)
    interests: list[str] = Field(default_factory=list, max_length=30)
    skills: list[str] = Field(default_factory=list, max_length=60)
    preferred_mode: Literal["online", "offline", "hybrid", "any"] = "any"
    preferred_location: str = Field(default="India", max_length=120)


class ProfileUpdate(ProfileCreate):
    pass


class PortfolioEntryInput(BaseModel):
    kind: Literal["project", "skill", "achievement", "experience"] = "project"
    title: str = Field(min_length=1, max_length=220)
    description: str = Field(default="", max_length=5000)
    technologies: list[str] = Field(default_factory=list, max_length=50)
    confirmed: bool = True


class PortfolioConfirm(BaseModel):
    entries: list[PortfolioEntryInput] = Field(default_factory=list, max_length=100)


class SearchCreate(BaseModel):
    window_days: int = Field(default=60, ge=1, le=120)
    interests: list[str] = Field(default_factory=list, max_length=30)


class ProgressOut(BaseModel):
    id: int
    event_type: str
    message: str
    data: dict
    created_at: datetime


class EventOut(BaseModel):
    id: str
    name: str
    organiser: str
    event_type: str
    description: str
    start_date: str | None
    end_date: str | None
    registration_deadline: str | None
    mode: str
    venue: str
    region: str
    eligibility_text: str
    eligibility_label: str
    eligibility_reason: str
    team_size: str
    fee: str
    prize_pool: str
    themes: list[str]
    event_url: str
    registration_url: str | None
    sources: list[dict]
    retrieved_at: datetime
    verified_at: datetime | None
    status: str
    score: int
    score_breakdown: dict
    reasons: list[str]

    model_config = ConfigDict(from_attributes=True)


class PortfolioUrlInput(BaseModel):
    url: str = Field(min_length=8, max_length=500)
