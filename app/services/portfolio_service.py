import io
import re
from pypdf import PdfReader
from docx import Document

KNOWN_TECH = [
    "python", "java", "c++", "c", "javascript", "typescript", "react", "node.js", "fastapi",
    "django", "flask", "sql", "mysql", "postgresql", "mongodb", "html", "css", "tailwind",
    "machine learning", "deep learning", "tensorflow", "pytorch", "scikit-learn", "opencv",
    "data science", "llm", "generative ai", "cybersecurity", "linux", "git", "docker", "kubernetes",
    "aws", "azure", "firebase", "android", "flutter", "figma", "arduino", "iot", "blockchain",
]


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    if name.endswith(".docx"):
        doc = Document(io.BytesIO(data))
        return "\n".join(p.text for p in doc.paragraphs)
    if name.endswith(".txt"):
        return data.decode("utf-8", errors="replace")
    raise ValueError("Only PDF, DOCX and TXT files are supported.")


def candidate_entries(text: str) -> list[dict]:
    clean = re.sub(r"\r", "", text)
    lines = [re.sub(r"\s+", " ", x).strip(" •\t-") for x in clean.splitlines()]
    lines = [x for x in lines if len(x) > 2]
    lower = clean.lower()
    found = []

    skills = [tech for tech in KNOWN_TECH if re.search(r"(?<![a-z0-9])" + re.escape(tech) + r"(?![a-z0-9])", lower)]
    if skills:
        found.append({"kind": "skill", "title": "Extracted technologies", "description": "Technologies detected in the uploaded document. Review before confirming.", "technologies": skills, "confirmed": False})

    section_words = ("projects", "project experience", "personal projects", "selected projects")
    project_mode = False
    project_lines = []
    for line in lines:
        if any(x in line.lower() for x in section_words):
            project_mode = True
            continue
        if project_mode and len(line) < 100 and line.isupper():
            project_mode = False
        if project_mode and len(line) >= 8:
            project_lines.append(line)
    for line in project_lines[:8]:
        found.append({"kind": "project", "title": line[:180], "description": "Extracted from the portfolio. Review and edit this entry.", "technologies": [s for s in skills if s.lower() in line.lower()], "confirmed": False})

    for line in lines:
        if any(word in line.lower() for word in ["winner", "finalist", "runner-up", "hackathon", "award", "certification", "ranked"]):
            found.append({"kind": "achievement", "title": line[:180], "description": "Extracted achievement; verify the wording.", "technologies": [], "confirmed": False})
            if len(found) >= 20:
                break

    # Avoid returning a document-sized payload or duplicate candidates.
    unique, seen = [], set()
    for item in found:
        key = (item["kind"], item["title"].lower())
        if key not in seen:
            unique.append(item)
            seen.add(key)
    return unique[:25]
