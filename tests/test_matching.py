from app.services.matching import check_eligibility, rank_event, is_duplicate, effective_status


def test_vit_eligibility():
    event = {"eligibility_text": "Open to all college students"}
    label, reason = check_eligibility(event, {"institution": "VIT Vellore", "year": 2, "team_size": 2})
    assert label == "Eligible"
    assert reason


def test_final_year_restriction():
    event = {"eligibility_text": "Only final year students can apply"}
    label, _ = check_eligibility(event, {"institution": "VIT Vellore", "year": 2, "team_size": 2})
    assert label == "Not eligible"


def test_unknown_eligibility_is_unclear():
    label, reason = check_eligibility({"eligibility_text": "Not stated"}, {"institution": "VIT Vellore", "year": 2, "team_size": 1})
    assert label == "Unclear"
    assert reason


def test_deduplication_same_title():
    a = {"name": "AI Hackathon 2026", "event_url": "https://a.com/x", "start_date": "2026-12-20"}
    b = {"name": "AI Hackathon 2026", "event_url": "https://b.com/y", "start_date": "2026-12-20"}
    assert is_duplicate(a, b)


def test_profiles_rank_differently():
    event = {"description": "Build machine learning and AI applications", "themes": ["AI", "Machine Learning"],
             "eligibility_label": "Eligible", "mode": "online", "region": "India", "registration_deadline": None}
    ai_profile = {"interests": ["AI", "Machine Learning"], "skills": ["Python"], "preferred_mode": "any", "preferred_location": "India"}
    web_profile = {"interests": ["Web Development", "React"], "skills": ["TypeScript"], "preferred_mode": "any", "preferred_location": "India"}
    portfolio = [{"title": "ML image classifier", "description": "computer vision", "technologies": ["Python", "TensorFlow"]}]
    ai_score, _, _ = rank_event(event, ai_profile, portfolio)
    web_score, _, _ = rank_event(event, web_profile, portfolio)
    assert ai_score > web_score


def test_past_event_is_not_open():
    assert effective_status({"status": "open", "start_date": "2000-01-01"}) == "closed"


def test_closed_deadline_is_not_open():
    assert effective_status({"status": "open", "registration_deadline": "2000-01-01"}) == "closed"
