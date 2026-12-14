import asyncio
import re
from datetime import date, datetime, timezone
from urllib.parse import urlparse
from dateutil import parser as date_parser
from sqlalchemy.orm import Session
from app.config import settings
from app.database import SessionLocal
from app.models import Profile, PortfolioEntry, SearchJob, SearchProgress, Event
from app.services.tinyfish_client import TinyFishClient, TinyFishError
from app.services.matching import check_eligibility, rank_event, is_duplicate, effective_status

# Three additional public community/college sources selected for the VIT context.
SOURCES = [
    {"name": "Devfolio", "domain": "devfolio.co", "query": "hackathon registration India"},
    {"name": "Unstop", "domain": "unstop.com", "query": "hackathon competition registration India"},
    {"name": "Luma", "domain": "lu.ma", "query": "technology hackathon developer event India"},
    {"name": "VIT Vellore Events", "domain": "vit.ac.in", "query": "hackathon technical workshop competition events VIT Vellore"},
    {"name": "GDG on Campus VIT Vellore", "domain": "gdg.community.dev", "query": "VIT Vellore developer hackathon workshop event"},
    {"name": "GDG VIT DevJams", "domain": "devjams.dscvit.com", "query": "hackathon event DevJams VIT Vellore"},
]

DATE_PATTERNS = [
    r"\b\d{4}-\d{2}-\d{2}\b",
    r"\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*\d{4}\b",
    r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\s*,?\s*\d{4}\b",
]


def _emit(db: Session, job_id: str, event_type: str, message: str, **data):
    db.add(SearchProgress(job_id=job_id, event_type=event_type, message=message, data=data))
    db.commit()


def _search_results(payload) -> list[dict]:
    if isinstance(payload, list):
        return payload
    if not isinstance(payload, dict):
        return []
    for key in ("results", "organic_results", "data"):
        if isinstance(payload.get(key), list):
            return payload[key]
    return []


def _extract_fetch_items(payload) -> list[dict]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("results", "data", "pages"):
            if isinstance(payload.get(key), list):
                return payload[key]
        # Some API responses return one document at the root.
        return [payload]
    return []


def _page_text(item: dict) -> str:
    for key in ("content", "text", "markdown", "body", "output"):
        value = item.get(key)
        if isinstance(value, str) and value.strip():
            return value
        if isinstance(value, dict):
            for inner in ("markdown", "text", "content"):
                if isinstance(value.get(inner), str):
                    return value[inner]
    return ""


def _safe_http_url(value: str | None) -> bool:
    if not value:
        return False
    p = urlparse(value)
    return p.scheme in {"http", "https"} and bool(p.netloc)


def _find_date(text: str, labels: tuple[str, ...]) -> str | None:
    for label in labels:
        pattern = rf"{label}[^\n]{{0,60}}?({'|'.join(DATE_PATTERNS)})"
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            try:
                parsed = date_parser.parse(match.group(1), dayfirst=True, fuzzy=False)
                return parsed.date().isoformat()
            except (ValueError, OverflowError):
                pass
    return None


def _first_dates(text: str) -> list[str]:
    found = []
    for pattern in DATE_PATTERNS:
        for match in re.finditer(pattern, text, flags=re.IGNORECASE):
            try:
                d = date_parser.parse(match.group(0), dayfirst=True, fuzzy=False).date().isoformat()
                if d not in found:
                    found.append(d)
            except (ValueError, OverflowError):
                continue
    return sorted(found)


def _extract_links(text: str, item: dict) -> list[tuple[str, str]]:
    links = []
    for label, url in re.findall(r"\[([^\]]{1,100})\]\((https?://[^)]+)\)", text):
        if _safe_http_url(url):
            links.append((label.strip(), url.strip()))
    for link in item.get("links", []) if isinstance(item.get("links"), list) else []:
        if isinstance(link, dict):
            url = link.get("url") or link.get("href")
            label = link.get("text") or link.get("title") or ""
            if _safe_http_url(url):
                links.append((str(label), str(url)))
    return links


def _build_event(candidate: dict, fetched: dict, profile_dict: dict, portfolio: list[dict]) -> dict | None:
    url = candidate.get("url") or candidate.get("link") or fetched.get("url")
    if not _safe_http_url(url):
        return None
    content = _page_text(fetched)
    # Use search snippets only as context; retain the event page as primary evidence.
    snippet = str(candidate.get("snippet") or candidate.get("description") or "")
    if not content.strip():
        content = snippet
    title = str(fetched.get("title") or candidate.get("title") or candidate.get("name") or "").strip()
    if not title:
        title_match = re.search(r"^#\s+(.+)$", content, re.MULTILINE)
        title = title_match.group(1).strip() if title_match else ""
    if not title or len(title) < 4:
        return None

    text = content[:30000]
    combined = (title + " " + text + " " + snippet).lower()
    if not any(w in combined for w in ["hackathon", "buildathon", "codeathon", "competition", "challenge", "workshop", "conference", "ideathon", "developer event"]):
        return None

    deadline = _find_date(text, (r"registration\s+deadline", r"last\s+date\s+to\s+register", r"apply\s+by", r"application\s+deadline", r"registration\s+closes?"))
    start = _find_date(text, (r"event\s+date", r"event\s+dates", r"starts?\s+(?:on|from)", r"date\s+of\s+event", r"competition\s+date"))
    end = _find_date(text, (r"ends?\s+(?:on|by)", r"end\s+date", r"to\s+\d{1,2}"))
    if not start:
        # Only infer a start date when a clearly-labelled event dates field exists.
        range_match = re.search(r"(?:event\s+dates?|dates?)\s*[:\-]\s*([^\n]{5,100})", text, re.IGNORECASE)
        if range_match:
            dates = _first_dates(range_match.group(1))
            if dates:
                start = dates[0]
                end = dates[-1] if len(dates) > 1 else None

    eligibility_match = re.search(r"(?:eligibility|who\s+can\s+participate|who\s+can\s+apply)\s*[:\-]?\s*([^\n]{10,350})", text, re.IGNORECASE)
    eligibility_text = eligibility_match.group(1).strip(" -*#") if eligibility_match else "Not stated"
    if "open to all" in text.lower() and eligibility_text == "Not stated":
        eligibility_text = "Open to all students"

    status = "unverified"
    low = text.lower()
    if any(x in low for x in ["event cancelled", "event canceled", "has been cancelled", "has been canceled"]):
        status = "cancelled"
    elif any(x in low for x in ["registration closed", "registrations are closed", "application closed", "registration has ended", "applications have closed"]):
        status = "closed"
    elif any(x in low for x in ["registration open", "register now", "apply now", "registration is open", "registrations open"]):
        status = "open"

    links = _extract_links(text, fetched)
    registration_url = None
    for label, link in links:
        if any(word in label.lower() for word in ["register", "apply", "join", "participate", "sign up", "submission"]):
            registration_url = link
            break
    if not registration_url and any(word in low for word in ["register here", "registration link", "register now"]):
        registration_url = url

    mode = "online" if any(x in low for x in ["fully online", "online hackathon", "virtual event", "online event"]) else "hybrid" if "hybrid" in low else "offline" if any(x in low for x in ["offline", "on-campus", "in person", "in-person"]) else "unknown"
    venue_match = re.search(r"(?:venue|location)\s*[:\-]\s*([^\n]{2,100})", text, re.IGNORECASE)
    venue = venue_match.group(1).strip(" -*#") if venue_match else "Not stated"
    team_match = re.search(r"(?:team size|teams? of|team must have)\s*[:\-]?\s*([^\n]{2,80})", text, re.IGNORECASE)
    team_size = team_match.group(1).strip(" -*#") if team_match else "Not stated"
    prize_match = re.search(r"(?:prize pool|total prizes?|cash prizes?)\s*[:\-]?\s*([^\n]{2,100})", text, re.IGNORECASE)
    prize = prize_match.group(1).strip(" -*#") if prize_match else "Not stated"
    fee = "Free" if "free registration" in low or "no registration fee" in low else "Not stated"
    themes = []
    for term in ["AI", "Machine Learning", "Web Development", "Cybersecurity", "Web3", "IoT", "Robotics", "Fintech", "Design", "Cloud", "Open Source"]:
        if term.lower() in combined.lower():
            themes.append(term)

    ev = {
        "name": title[:260],
        "organiser": str(candidate.get("site_name") or candidate.get("source_name") or urlparse(url).netloc),
        "event_type": "Hackathon" if any(x in combined for x in ["hackathon", "buildathon", "codeathon"]) else "Technical event",
        "description": re.sub(r"\s+", " ", text[:900]).strip(),
        "start_date": start,
        "end_date": end,
        "registration_deadline": deadline,
        "mode": mode,
        "venue": venue,
        "region": "Vellore, India" if "vit" in urlparse(url).netloc or "vellore" in combined else "India",
        "eligibility_text": eligibility_text,
        "team_size": team_size,
        "fee": fee,
        "prize_pool": prize,
        "themes": themes,
        "event_url": url,
        "registration_url": registration_url,
        "sources": [{"name": candidate.get("source_name", urlparse(url).netloc), "url": url}],
        "retrieved_at": datetime.now(timezone.utc),
        "verified_at": datetime.now(timezone.utc) if content.strip() else None,
        "status": status,
    }
    label, reason = check_eligibility(ev, profile_dict)
    ev["eligibility_label"], ev["eligibility_reason"] = label, reason
    score, breakdown, reasons = rank_event(ev, profile_dict, portfolio)
    ev["score"], ev["score_breakdown"], ev["reasons"] = score, breakdown, reasons
    ev["status"] = effective_status(ev)
    return ev


async def run_discovery(job_id: str):
    db = SessionLocal()
    try:
        job = db.get(SearchJob, job_id)
        if not job:
            return
        profile = db.get(Profile, job.profile_id)
        if not profile:
            job.status = "failed"
            job.error = "Profile not found."
            db.commit()
            return
        profile_dict = {
            "name": profile.name, "institution": profile.institution, "year": profile.year,
            "team_size": profile.team_size, "interests": profile.interests or [],
            "skills": profile.skills or [], "preferred_mode": profile.preferred_mode,
            "preferred_location": profile.preferred_location,
        }
        portfolio = [
            {"kind": p.kind, "title": p.title, "description": p.description, "technologies": p.technologies or []}
            for p in db.query(PortfolioEntry).filter_by(profile_id=profile.id, confirmed=True).all()
        ]
        job.status = "running"
        db.commit()
        _emit(db, job_id, "stage", "Understanding your profile and portfolio", stage="profile", status="complete")

        if not settings.tinyfish_api_key:
            raise TinyFishError("TINYFISH_API_KEY is missing. Add a valid key to backend/.env and restart the backend.")

        client = TinyFishClient()
        terms = (job.query_window_days,)
        interests = list(dict.fromkeys((job.search_interests or []) + (profile.interests or []) + (profile.skills or [])))
        interest_text = ", ".join(interests[:6]) or "software development, AI, cybersecurity, technology"
        search_queries = [
            f"site:{src['domain']} {src['query']} {interest_text} India upcoming 2026 2027"
            for src in SOURCES[:settings.max_search_queries]
        ]
        _emit(db, job_id, "stage", "Building targeted searches for six event sources", stage="search", status="running", sources=[s["name"] for s in SOURCES[:len(search_queries)]])

        search_results = []
        source_failures = []
        for source, query in zip(SOURCES, search_queries):
            _emit(db, job_id, "source", f"Searching {source['name']}", stage="search", source=source["name"], status="running")
            try:
                payload = await client.search(query)
                items = _search_results(payload)
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    row = dict(item)
                    row["source_name"] = source["name"]
                    if not row.get("url"):
                        row["url"] = row.get("link")
                    if _safe_http_url(row.get("url")):
                        search_results.append(row)
                _emit(db, job_id, "source", f"{source['name']} returned {len(items)} search result(s)", stage="search", source=source["name"], status="complete", found=len(items))
            except Exception as exc:
                source_failures.append({"source": source["name"], "error": str(exc)[:300]})
                _emit(db, job_id, "source_error", f"{source['name']} could not be searched", stage="search", source=source["name"], status="failed", error=str(exc)[:250])

        # Remove duplicate URLs before page retrieval; favour source entries with event-like titles.
        seen_urls = set()
        unique_candidates = []
        for item in search_results:
            clean_url = str(item.get("url", "")).split("#")[0].rstrip("/")
            if clean_url and clean_url not in seen_urls:
                seen_urls.add(clean_url)
                unique_candidates.append(item)
        def relevance(item):
            text = (str(item.get("title", "")) + " " + str(item.get("snippet", ""))).lower()
            return sum(1 for word in ["hackathon", "buildathon", "codeathon", "competition", "challenge", "workshop", "ideathon"] if word in text)

        # Round-robin across the configured sources so one marketplace cannot crowd out
        # all the college/community sources in the first fetch batch.
        buckets = {}
        for item in unique_candidates:
            buckets.setdefault(item.get("source_name", "Other"), []).append(item)
        for bucket in buckets.values():
            bucket.sort(key=relevance, reverse=True)
        balanced = []
        source_names = list(buckets.keys())
        while len(balanced) < settings.max_fetch_urls and any(buckets.values()):
            for source_name in source_names:
                if buckets[source_name] and len(balanced) < settings.max_fetch_urls:
                    balanced.append(buckets[source_name].pop(0))
        unique_candidates = balanced
        _emit(db, job_id, "stage", f"Found {len(unique_candidates)} unique candidate page(s); reading event details", stage="fetch", status="running", candidates=len(unique_candidates))

        fetched_by_url = {}
        agent_calls = 0
        urls = [str(x["url"]) for x in unique_candidates]
        for offset in range(0, len(urls), 10):
            batch = urls[offset:offset + 10]
            try:
                payload = await client.fetch(batch)
                items = _extract_fetch_items(payload)
                for idx, item in enumerate(items):
                    if not isinstance(item, dict):
                        continue
                    item_url = item.get("url") or item.get("source_url")
                    if not item_url and idx < len(batch):
                        item_url = batch[idx]
                    if item_url:
                        fetched_by_url[str(item_url).rstrip("/")] = item
                _emit(db, job_id, "stage", f"Read {len(items)} page(s) in this batch", stage="fetch", status="complete", fetched=len(items))
            except Exception as exc:
                source_failures.append({"source": "TinyFish Fetch", "error": str(exc)[:300]})
                _emit(db, job_id, "stage_error", "Some event pages could not be read", stage="fetch", status="failed", error=str(exc)[:250])

        _emit(db, job_id, "stage", "Extracting dates, deadlines, eligibility and registration information", stage="extract", status="running")
        built = []
        window_end = date.today().toordinal() + job.query_window_days
        for candidate in unique_candidates:
            fetched = fetched_by_url.get(str(candidate["url"]).rstrip("/"), {})
            # Escalate only pages that TinyFetch could not read, and only when explicitly enabled.
            if not _page_text(fetched) and settings.tinyfish_agent_enabled and agent_calls < settings.max_agent_steps_per_search:
                try:
                    agent_calls += 1
                    _emit(db, job_id, "agent", "Using TinyFish Agent for a page that Fetch could not read", stage="extract", status="running", url=candidate["url"], agent_calls=agent_calls)
                    agent_text = await client.agent_extract(
                        str(candidate["url"]),
                        "Read this public hackathon or technical event page. Extract the event name, organiser, event dates, registration deadline, registration URL, registration status, eligibility, team size, mode, location, fee, prizes and themes. Return only factual details found on the page; write unknown for missing fields. Do not register anyone or bypass access controls."
                    )
                    fetched = {"url": candidate["url"], "title": candidate.get("title"), "content": agent_text}
                except Exception as exc:
                    _emit(db, job_id, "agent_error", "TinyFish Agent could not read this page", stage="extract", status="failed", error=str(exc)[:200])
            # Preserve the search title/snippet when Fetch returns only page content.
            if not fetched:
                fetched = {"url": candidate["url"]}
            event = _build_event(candidate, fetched, profile_dict, portfolio)
            if not event:
                continue
            # Keep the requested discovery window; undated listings remain visible as unverified.
            if event.get("start_date"):
                try:
                    event_day = date.fromisoformat(event["start_date"][:10]).toordinal()
                    if event_day > window_end:
                        continue
                except ValueError:
                    pass
            built.append(event)

        # Verify extracted registration URLs using TinyFetch. An event is not labelled open
        # unless the page explicitly indicates registration is open AND its registration URL fetches.
        reg_urls = list(dict.fromkeys(x["registration_url"] for x in built if x.get("registration_url")))
        verified_reg_urls = set()
        if reg_urls:
            _emit(db, job_id, "stage", f"Verifying {len(reg_urls)} registration link(s)", stage="verify", status="running", links=len(reg_urls))
            for offset in range(0, min(len(reg_urls), settings.max_fetch_urls), 10):
                batch = reg_urls[offset:offset + 10]
                try:
                    payload = await client.fetch(batch)
                    items = _extract_fetch_items(payload)
                    for idx, item in enumerate(items):
                        if not isinstance(item, dict):
                            continue
                        item_url = str(item.get("url") or item.get("source_url") or (batch[idx] if idx < len(batch) else "")).rstrip("/")
                        error = item.get("error") or item.get("status") in {"error", "failed"}
                        body = _page_text(item)
                        if item_url and not error and (body.strip() or item.get("title") or item.get("status") in {"success", "ok", 200}):
                            verified_reg_urls.add(item_url)
                except Exception as exc:
                    _emit(db, job_id, "stage_error", "Registration link verification encountered an API error", stage="verify", status="failed", error=str(exc)[:200])
            for item in built:
                link = (item.get("registration_url") or "").rstrip("/")
                if item.get("status") == "open":
                    if link and link in verified_reg_urls:
                        item["verified_at"] = datetime.now(timezone.utc)
                    else:
                        item["status"] = "unverified"
                        item["verified_at"] = None
            _emit(db, job_id, "stage", f"Verified {len(verified_reg_urls)} registration link(s)", stage="verify", status="complete", verified=len(verified_reg_urls))
        else:
            for item in built:
                if item.get("status") == "open":
                    item["status"] = "unverified"
                    item["verified_at"] = None
            _emit(db, job_id, "stage", "No registration URLs could be extracted; open status was not assumed", stage="verify", status="complete", verified=0)

        _emit(db, job_id, "stage", f"Extracted {len(built)} candidate event(s)", stage="extract", status="complete", extracted=len(built))

        _emit(db, job_id, "stage", "Removing duplicate listings while preserving source links", stage="deduplicate", status="running")
        deduped = []
        for event in built:
            duplicate = next((x for x in deduped if is_duplicate(x, event)), None)
            if duplicate:
                existing = {s.get("url") for s in duplicate["sources"]}
                duplicate["sources"].extend([s for s in event["sources"] if s.get("url") not in existing])
                if not duplicate.get("registration_url") and event.get("registration_url"):
                    duplicate["registration_url"] = event["registration_url"]
            else:
                deduped.append(event)
        _emit(db, job_id, "stage", f"Kept {len(deduped)} distinct event(s)", stage="deduplicate", status="complete", count=len(deduped))

        _emit(db, job_id, "stage", "Checking registration status and ranking opportunities for your profile", stage="rank", status="running")
        # Save real extracted records only. No fixture or placeholder events are inserted.
        db.query(Event).filter_by(job_id=job_id).delete()
        eligible_events = []
        for ev in deduped:
            if ev["status"] not in {"closed", "cancelled"} and ev["eligibility_label"] != "Not eligible":
                eligible_events.append(ev)
            row = Event(job_id=job_id, **ev)
            db.add(row)
        db.commit()
        _emit(db, job_id, "complete", f"Search complete: {len(eligible_events)} open or unverified recommendation(s) from {len(search_results)} search result(s)", stage="complete", status="complete", events=len(eligible_events), distinct_events=len(deduped), source_failures=source_failures)
        job.status = "completed"
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        db.rollback()
        job = db.get(SearchJob, job_id)
        if job:
            job.status = "failed"
            job.error = str(exc)[:1000]
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
            _emit(db, job_id, "error", "Search could not be completed", stage="error", status="failed", error=str(exc)[:400])
    finally:
        db.close()
