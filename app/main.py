import asyncio
import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlencode
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, BackgroundTasks, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import desc
from app.config import settings
from app.database import Base, engine, get_db, SessionLocal
from app.models import Profile, PortfolioEntry, SearchJob, SearchProgress, Event, SavedEvent
from app.schemas import ProfileCreate, ProfileUpdate, PortfolioConfirm, PortfolioUrlInput, SearchCreate, EventOut
from app.services.portfolio_service import extract_text, candidate_entries
from app.services.tinyfish_client import TinyFishClient, TinyFishError
from app.services.discovery_service import run_discovery

app = FastAPI(
    title="HackRadar API",
    description="Live hackathon discovery, eligibility matching, ranking, saved events and calendar exports.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)


def profile_dict(p: Profile) -> dict:
    return {
        "id": p.id, "name": p.name, "institution": p.institution, "degree": p.degree,
        "branch": p.branch, "year": p.year, "team_size": p.team_size,
        "interests": p.interests or [], "skills": p.skills or [],
        "preferred_mode": p.preferred_mode, "preferred_location": p.preferred_location,
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


def entry_dict(p: PortfolioEntry) -> dict:
    return {"id": p.id, "kind": p.kind, "title": p.title, "description": p.description,
            "technologies": p.technologies or [], "confirmed": p.confirmed}


def event_dict(e: Event) -> dict:
    result = {column.name: getattr(e, column.name) for column in Event.__table__.columns}
    result["retrieved_at"] = e.retrieved_at.isoformat() if e.retrieved_at else None
    result["verified_at"] = e.verified_at.isoformat() if e.verified_at else None
    return result


def get_profile_or_404(db: Session, profile_id: str) -> Profile:
    profile = db.get(Profile, profile_id)
    if not profile:
        raise HTTPException(404, "Student profile not found")
    return profile


@app.get("/health")
def health():
    return {"status": "ok", "service": "hackradar-api", "tinyfish_configured": bool(settings.tinyfish_api_key), "version": app.version}


@app.get(f"{settings.api_prefix}/config")
def public_config():
    return {
        "app_name": "HackRadar",
        "timezone": "Asia/Kolkata",
        "default_window_days": 60,
        "tinyfish_key_configured": bool(settings.tinyfish_api_key),
        "features": {"live_sse": True, "portfolio_upload": True, "calendar_ics": True, "web_push": False},
    }


@app.post(f"{settings.api_prefix}/profiles", status_code=201)
def create_profile(payload: ProfileCreate, db: Session = Depends(get_db)):
    profile = Profile(**payload.model_dump())
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile_dict(profile)


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}")
def get_profile(profile_id: str, db: Session = Depends(get_db)):
    profile = get_profile_or_404(db, profile_id)
    entries = db.query(PortfolioEntry).filter_by(profile_id=profile_id).order_by(PortfolioEntry.created_at.desc()).all()
    return {"profile": profile_dict(profile), "portfolio": [entry_dict(x) for x in entries]}


@app.put(f"{settings.api_prefix}/profiles/{{profile_id}}")
def update_profile(profile_id: str, payload: ProfileUpdate, db: Session = Depends(get_db)):
    profile = get_profile_or_404(db, profile_id)
    for key, value in payload.model_dump().items():
        setattr(profile, key, value)
    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(profile)
    return profile_dict(profile)


@app.post(f"{settings.api_prefix}/profiles/{{profile_id}}/portfolio/upload")
async def upload_portfolio(profile_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    filename = file.filename or "portfolio.txt"
    if not filename.lower().endswith((".pdf", ".docx", ".txt")):
        raise HTTPException(415, "Upload a PDF, DOCX or TXT file.")
    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File is too large. Maximum size is {settings.max_upload_mb} MB.")
    try:
        text = extract_text(filename, data)
    except Exception as exc:
        raise HTTPException(422, f"Could not read the uploaded file: {str(exc)[:250]}")
    if not text.strip():
        raise HTTPException(422, "No readable text was found in this document. Try a text-based PDF or DOCX file.")
    candidates = candidate_entries(text)
    return {"filename": filename, "characters_extracted": len(text), "candidates": candidates,
            "message": "Review these candidate entries and confirm only the information you want to use."}


@app.post(f"{settings.api_prefix}/profiles/{{profile_id}}/portfolio/url")
async def portfolio_from_url(profile_id: str, payload: PortfolioUrlInput, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    from urllib.parse import urlparse
    parsed = urlparse(payload.url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(422, "Enter a public http/https URL.")
    try:
        fetched = await TinyFishClient().fetch([payload.url])
    except TinyFishError as exc:
        raise HTTPException(502, str(exc))
    items = fetched if isinstance(fetched, list) else (fetched.get("results") or fetched.get("data") or fetched.get("pages") or [fetched]) if isinstance(fetched, dict) else []
    page_text = ""
    for item in items:
        if isinstance(item, dict):
            for key in ("content", "text", "markdown", "body"):
                if isinstance(item.get(key), str):
                    page_text = item[key]
                    break
        if page_text:
            break
    if not page_text.strip():
        raise HTTPException(422, "TinyFish could not extract readable text from this public URL.")
    candidates = candidate_entries(page_text)
    return {"url": payload.url, "characters_extracted": len(page_text), "candidates": candidates,
            "message": "Review the extracted entries before confirming them. Only public pages are supported."}


@app.post(f"{settings.api_prefix}/profiles/{{profile_id}}/portfolio/entries")
def confirm_portfolio(profile_id: str, payload: PortfolioConfirm, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    saved = []
    for item in payload.entries:
        row = PortfolioEntry(profile_id=profile_id, **item.model_dump())
        db.add(row)
        saved.append(row)
    db.commit()
    return {"saved_count": len(saved), "entries": [entry_dict(x) for x in saved]}


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}/portfolio")
def get_portfolio(profile_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    entries = db.query(PortfolioEntry).filter_by(profile_id=profile_id).order_by(desc(PortfolioEntry.created_at)).all()
    return {"entries": [entry_dict(x) for x in entries]}


@app.post(f"{settings.api_prefix}/profiles/{{profile_id}}/search-jobs", status_code=202)
def create_search(profile_id: str, payload: SearchCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    job = SearchJob(profile_id=profile_id, query_window_days=payload.window_days, search_interests=payload.interests, status="queued")
    db.add(job)
    db.commit()
    db.refresh(job)
    background_tasks.add_task(run_discovery, job.id)
    return {"job_id": job.id, "status": job.status, "progress_url": f"{settings.api_prefix}/search-jobs/{job.id}/events", "results_url": f"{settings.api_prefix}/search-jobs/{job.id}/results"}


@app.get(f"{settings.api_prefix}/search-jobs/{{job_id}}")
def get_search_job(job_id: str, db: Session = Depends(get_db)):
    job = db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Search job not found")
    return {"job_id": job.id, "profile_id": job.profile_id, "status": job.status,
            "window_days": job.query_window_days, "error": job.error,
            "created_at": job.created_at.isoformat() if job.created_at else None,
            "completed_at": job.completed_at.isoformat() if job.completed_at else None}


@app.get(f"{settings.api_prefix}/search-jobs/{{job_id}}/events")
async def search_progress(job_id: str, request: Request, after: int = Query(default=0, ge=0), db: Session = Depends(get_db)):
    job = db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Search job not found")
    try:
        reconnect_id = int(request.headers.get("last-event-id", "0"))
    except ValueError:
        reconnect_id = 0

    async def stream():
        last_id = max(after, reconnect_id)
        idle_cycles = 0
        while True:
            local = SessionLocal()
            try:
                rows = local.query(SearchProgress).filter(SearchProgress.job_id == job_id, SearchProgress.id > last_id).order_by(SearchProgress.id).all()
                for row in rows:
                    payload = {"id": row.id, "type": row.event_type, "message": row.message, "data": row.data or {},
                               "created_at": row.created_at.isoformat() if row.created_at else None}
                    # Use default SSE messages so browser EventSource.onmessage receives every update.
                    yield f"id: {row.id}\ndata: {json.dumps(payload, default=str)}\n\n"
                    last_id = row.id
                current = local.get(SearchJob, job_id)
                if current and current.status in {"completed", "failed"} and not rows:
                    break
                if not rows:
                    idle_cycles += 1
                    yield ": keep-alive\n\n"
                else:
                    idle_cycles = 0
            finally:
                local.close()
            await asyncio.sleep(0.6)
        yield 'data: {"type":"stream_end"}\n\n' 

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get(f"{settings.api_prefix}/search-jobs/{{job_id}}/results")
def search_results(job_id: str, db: Session = Depends(get_db)):
    job = db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Search job not found")
    events = db.query(Event).filter_by(job_id=job_id).order_by(Event.score.desc(), Event.name.asc()).all()
    failures = []
    progress = db.query(SearchProgress).filter_by(job_id=job_id, event_type="complete").order_by(desc(SearchProgress.id)).first()
    if progress:
        failures = (progress.data or {}).get("source_failures", [])
    return {"job_id": job_id, "status": job.status, "total": len(events),
            "recommended": [event_dict(x) for x in events if x.status not in {"closed", "cancelled"} and x.eligibility_label != "Not eligible"],
            "all_events": [event_dict(x) for x in events], "source_failures": failures}


@app.get(f"{settings.api_prefix}/events/{{event_id}}")
def get_event(event_id: str, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    result = event_dict(event)
    if event.start_date:
        result["google_calendar_url"] = google_calendar_url(event)
    return result


def google_calendar_url(event: Event) -> str:
    start = event.start_date or ""
    end = event.end_date or start
    if not start:
        return ""
    try:
        start_dt = datetime.fromisoformat(start[:10]).strftime("%Y%m%d")
        end_dt = (datetime.fromisoformat(end[:10]) + timedelta(days=1)).strftime("%Y%m%d")
    except ValueError:
        return ""
    params = {"action": "TEMPLATE", "text": event.name, "dates": f"{start_dt}/{end_dt}",
              "details": f"HackRadar event. Registration: {event.registration_url or event.event_url}", "location": event.venue if event.venue != "Not stated" else event.region}
    return "https://calendar.google.com/calendar/render?" + urlencode(params)


@app.post(f"{settings.api_prefix}/profiles/{{profile_id}}/saved/{{event_id}}", status_code=201)
def save_event(profile_id: str, event_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    if not db.get(Event, event_id):
        raise HTTPException(404, "Event not found")
    existing = db.query(SavedEvent).filter_by(profile_id=profile_id, event_id=event_id).first()
    if not existing:
        db.add(SavedEvent(profile_id=profile_id, event_id=event_id))
        db.commit()
    return {"saved": True, "event_id": event_id}


@app.delete(f"{settings.api_prefix}/profiles/{{profile_id}}/saved/{{event_id}}")
def unsave_event(profile_id: str, event_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    row = db.query(SavedEvent).filter_by(profile_id=profile_id, event_id=event_id).first()
    if row:
        db.delete(row)
        db.commit()
    return {"saved": False, "event_id": event_id}


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}/saved")
def list_saved(profile_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    rows = db.query(SavedEvent).filter_by(profile_id=profile_id).order_by(desc(SavedEvent.created_at)).all()
    events = [db.get(Event, x.event_id) for x in rows]
    events = [x for x in events if x]
    return {"total": len(events), "events": [event_dict(x) for x in events]}


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}/saved/export.ics")
def export_ics(profile_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    rows = db.query(SavedEvent).filter_by(profile_id=profile_id).all()
    events = [db.get(Event, x.event_id) for x in rows]
    def esc(value: str) -> str:
        return str(value or "").replace("\\", "\\\\").replace(";", r"\;").replace(",", r"\,").replace("\n", r"\n").replace("\r", "")

    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HackRadar//Student Opportunities//EN", "CALSCALE:GREGORIAN"]
    for event in [x for x in events if x]:
        link = event.registration_url or event.event_url
        if event.start_date:
            try:
                start = date.fromisoformat(event.start_date[:10])
            except ValueError:
                start = None
            if start:
                end = start
                if event.end_date:
                    try:
                        end = date.fromisoformat(event.end_date[:10])
                    except ValueError:
                        end = start
                lines.extend([
                    "BEGIN:VEVENT", f"UID:{event.id}@hackradar.local",
                    f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
                    f"DTSTART;VALUE=DATE:{start.strftime('%Y%m%d')}",
                    f"DTEND;VALUE=DATE:{(end + timedelta(days=1)).strftime('%Y%m%d')}",
                    f"SUMMARY:{esc(event.name)}",
                    f"DESCRIPTION:{esc(event.description[:1200] + chr(10) + 'Registration: ' + link)}",
                    f"URL:{link}",
                    f"LOCATION:{esc(event.venue if event.venue != 'Not stated' else event.region)}",
                    "END:VEVENT",
                ])
        if event.registration_deadline:
            try:
                deadline = date.fromisoformat(event.registration_deadline[:10])
            except ValueError:
                deadline = None
            if deadline:
                lines.extend([
                    "BEGIN:VEVENT", f"UID:{event.id}-deadline@hackradar.local",
                    f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
                    f"DTSTART;VALUE=DATE:{deadline.strftime('%Y%m%d')}",
                    f"DTEND;VALUE=DATE:{(deadline + timedelta(days=1)).strftime('%Y%m%d')}",
                    f"SUMMARY:{esc('Registration deadline: ' + event.name)}",
                    f"DESCRIPTION:{esc('Register here: ' + link)}", f"URL:{link}",
                    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D",
                    f"DESCRIPTION:{esc('Registration closes for ' + event.name)}", "END:VALARM",
                    "END:VEVENT",
                ])
    lines.append("END:VCALENDAR")
    return Response(content="\r\n".join(lines) + "\r\n", media_type="text/calendar", headers={"Content-Disposition": "attachment; filename=hackradar-calendar.ics"})


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}/saved/export.csv")
def export_saved_csv(profile_id: str, db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    rows = db.query(SavedEvent).filter_by(profile_id=profile_id).all()
    events = [db.get(Event, x.event_id) for x in rows]
    output = io.StringIO()
    fields = ["name", "organiser", "start_date", "end_date", "registration_deadline", "status", "eligibility_label", "score", "event_url", "registration_url"]
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for event in [x for x in events if x]:
        writer.writerow({field: getattr(event, field) for field in fields})
    return Response(output.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=hackradar-saved-events.csv"})


@app.get(f"{settings.api_prefix}/profiles/{{profile_id}}/reminders")
def reminders(profile_id: str, days: int = Query(default=14, ge=1, le=90), db: Session = Depends(get_db)):
    get_profile_or_404(db, profile_id)
    rows = db.query(SavedEvent).filter_by(profile_id=profile_id).all()
    now = date.today()
    upcoming = []
    for row in rows:
        event = db.get(Event, row.event_id)
        if not event or not event.registration_deadline:
            continue
        try:
            deadline = date.fromisoformat(event.registration_deadline[:10])
        except ValueError:
            continue
        remaining = (deadline - now).days
        if 0 <= remaining <= days:
            upcoming.append({"event_id": event.id, "event_name": event.name, "deadline": deadline.isoformat(),
                             "days_remaining": remaining, "registration_url": event.registration_url or event.event_url,
                             "message": "Registration deadline is approaching." if remaining > 0 else "Registration deadline is today."})
    upcoming.sort(key=lambda x: x["days_remaining"])
    return {"timezone": "Asia/Kolkata", "reminders": upcoming, "web_push_enabled": False,
            "note": "These reminders are available in-app. Import the ICS calendar to use calendar-provider alarms when HackRadar is closed."}


@app.get(f"{settings.api_prefix}/search-jobs/{{job_id}}/export.json")
def export_results_json(job_id: str, db: Session = Depends(get_db)):
    job = db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Search job not found")
    events = db.query(Event).filter_by(job_id=job_id).order_by(Event.score.desc()).all()
    return {"job_id": job_id, "status": job.status, "events": [event_dict(x) for x in events]}


@app.get(f"{settings.api_prefix}/search-jobs/{{job_id}}/export.csv")
def export_results_csv(job_id: str, db: Session = Depends(get_db)):
    job = db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Search job not found")
    events = db.query(Event).filter_by(job_id=job_id).order_by(Event.score.desc()).all()
    output = io.StringIO()
    fields = ["name", "organiser", "start_date", "end_date", "registration_deadline", "status", "eligibility_label", "eligibility_reason", "score", "event_url", "registration_url"]
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for event in events:
        writer.writerow({field: getattr(event, field) for field in fields})
    return Response(output.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=hackradar-results.csv"})


@app.get("/")
def root():
    return {"service": "HackRadar API", "docs": "/docs", "health": "/health", "api_prefix": settings.api_prefix}
