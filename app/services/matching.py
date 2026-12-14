import re
from datetime import date, datetime, timezone
from difflib import SequenceMatcher


def normalise(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def is_duplicate(a: dict, b: dict) -> bool:
    ua, ub = (a.get("event_url") or "").rstrip("/"), (b.get("event_url") or "").rstrip("/")
    if ua and ub and ua == ub:
        return True
    na, nb = normalise(a.get("name", "")), normalise(b.get("name", ""))
    if not na or not nb:
        return False
    similarity = SequenceMatcher(None, na, nb).ratio()
    same_date = bool(a.get("start_date") and a.get("start_date") == b.get("start_date"))
    same_org = normalise(a.get("organiser", "")) == normalise(b.get("organiser", ""))
    return similarity >= 0.92 or (similarity >= 0.82 and (same_date or same_org))


def check_eligibility(event: dict, profile: dict) -> tuple[str, str]:
    text = (event.get("eligibility_text") or "").lower()
    institution = (profile.get("institution") or "").lower()
    year = int(profile.get("year") or 1)
    team = int(profile.get("team_size") or 1)

    if not text.strip() or text.strip() in {"not stated", "unknown"}:
        return "Unclear", "The source page does not state enough eligibility information."

    if any(x in text for x in ["vit vellore students only", "only vit vellore", "students of vit vellore only"]):
        if "vit" not in institution or "vellore" not in institution:
            return "Not eligible", "This event is restricted to VIT Vellore students, which does not match the supplied institution."

    if "final year" in text and year not in (4, 5):
        return "Not eligible", f"The event requires final-year students; the supplied profile is year {year}."
    if "first year" in text and year != 1:
        return "Not eligible", f"The event requires first-year students; the supplied profile is year {year}."
    if "second year" in text and year != 2:
        return "Not eligible", f"The event requires second-year students; the supplied profile is year {year}."
    if "third year" in text and year != 3:
        return "Not eligible", f"The event requires third-year students; the supplied profile is year {year}."

    team_match = re.search(r"(?:team of|teams of|team size|between)\s*(\d+)\s*(?:to|-|and)\s*(\d+)", text)
    exact_team = re.search(r"(?:team of|teams of)\s*(\d+)(?!\s*(?:to|-|and))", text)
    if team_match:
        low, high = int(team_match.group(1)), int(team_match.group(2))
        if not low <= team <= high:
            return "Not eligible", f"The listed team size is {low}–{high}; the profile currently has {team} member(s)."
    elif exact_team and int(exact_team.group(1)) != team:
        return "Not eligible", f"The event appears to require a team of {exact_team.group(1)}; the profile has {team} member(s)."

    if any(x in text for x in ["open to all", "all college students", "students from any college", "any university", "no restriction"]):
        return "Eligible", "The source explicitly describes participation as open to students broadly; no profile conflict was found."
    if "college students" in text or "undergraduate" in text or "university students" in text:
        return "Likely eligible", "The event is open to students, but the source does not fully specify all institution/year restrictions."
    return "Unclear", "The source contains eligibility wording, but it is insufficient to confirm this profile's eligibility."


def rank_event(event: dict, profile: dict, portfolio_entries: list[dict]) -> tuple[int, dict, list[str]]:
    themes = " ".join(event.get("themes") or []) + " " + (event.get("description") or "")
    interests = profile.get("interests") or []
    skills = profile.get("skills") or []
    portfolio_text = " ".join(
        [str(x.get("title", "")) + " " + str(x.get("description", "")) + " " + " ".join(x.get("technologies", [])) for x in portfolio_entries]
    )
    theme_norm = normalise(themes)
    interest_hits = sum(1 for term in interests + skills if normalise(term) and normalise(term) in theme_norm)
    interest_score = min(30, round(30 * interest_hits / max(1, min(4, len(interests + skills))))) if (interests or skills) else 10

    combined_portfolio = normalise(portfolio_text)
    portfolio_terms = [normalise(x) for x in (interests + skills) if normalise(x)]
    portfolio_hits = sum(1 for term in portfolio_terms if term in combined_portfolio and term in theme_norm)
    portfolio_score = min(25, portfolio_hits * 7)
    if not portfolio_entries:
        portfolio_score = 5

    eligibility = event.get("eligibility_label", "Unclear")
    eligibility_score = {"Eligible": 20, "Likely eligible": 15, "Unclear": 8, "Not eligible": 0}.get(eligibility, 8)

    mode_pref = profile.get("preferred_mode", "any")
    actual_mode = event.get("mode", "unknown")
    mode_ok = mode_pref == "any" or actual_mode in (mode_pref, "hybrid", "unknown")
    location = (profile.get("preferred_location") or "").lower()
    region = (event.get("region") or "").lower()
    location_ok = not location or location in {"india", "any", "anywhere"} or not region or location in region or "online" == actual_mode
    feasibility_score = 15 if mode_ok and location_ok else 7

    prep_score = 5
    deadline = event.get("registration_deadline")
    if deadline:
        try:
            d = date.fromisoformat(deadline[:10])
            days = (d - date.today()).days
            prep_score = 10 if days >= 14 else 7 if days >= 7 else 4 if days >= 0 else 0
        except ValueError:
            prep_score = 5

    breakdown = {
        "interest_skills": interest_score,
        "portfolio_relevance": portfolio_score,
        "eligibility": eligibility_score,
        "practical_feasibility": feasibility_score,
        "preparation_time": prep_score,
    }
    reasons = [
        f"Interest and skills fit: {interest_score}/30",
        f"Portfolio relevance: {portfolio_score}/25",
        f"Eligibility: {eligibility_score}/20 ({eligibility})",
        f"Practical feasibility: {feasibility_score}/15",
        f"Preparation time: {prep_score}/10",
    ]
    return sum(breakdown.values()), breakdown, reasons


def effective_status(event: dict) -> str:
    status = (event.get("status") or "unverified").lower()
    if status in {"cancelled", "closed"}:
        return status
    deadline = event.get("registration_deadline")
    start_date = event.get("start_date")
    for value in (deadline, start_date):
        if value:
            try:
                if date.fromisoformat(value[:10]) < date.today():
                    return "closed"
            except ValueError:
                pass
    return status
