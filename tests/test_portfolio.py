from app.services.portfolio_service import candidate_entries, extract_text


def test_candidate_extraction():
    text = """SKILLS\nPython, React, FastAPI\nPROJECTS\nHackathon Radar - Built a web app with React and Python\nACHIEVEMENTS\nWinner of college hackathon 2025"""
    items = candidate_entries(text)
    assert any(x["kind"] == "skill" for x in items)
    assert any(x["kind"] == "achievement" for x in items)


def test_txt_extract():
    assert "Python" in extract_text("resume.txt", b"Python developer")
