from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import fitz
import httpx
from docx import Document
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from google import genai

load_dotenv()

app = FastAPI(title="BRD-to-UI API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "15"))
ALLOWED = {".pdf", ".docx", ".txt"}
PROMPT_CHAR_LIMIT = 45000


class Component(BaseModel):
    type: str
    title: str | None = None
    text: str | None = None
    label: str | None = None
    value: str | None = None
    src: str | None = None
    alt: str | None = None
    columns: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)
    fields: list[str] = Field(default_factory=list)


class Screen(BaseModel):
    id: str
    name: str
    description: str = ""
    requirements: list[str] = Field(default_factory=list)
    components: list[Component] = Field(default_factory=list)


class DesignSpec(BaseModel):
    application_name: str = "Generated application"
    summary: str = ""
    user_roles: list[str] = Field(default_factory=list)
    screens: list[Screen] = Field(default_factory=list)
    unmapped_requirements: list[str] = Field(default_factory=list)
    processed_chars: int = 0
    total_chars: int = 0


def extract_text(filename: str, data: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix == ".txt":
        return data.decode("utf-8", errors="replace")
    if suffix == ".pdf":
        with fitz.open(stream=data, filetype="pdf") as pdf:
            return "\n".join(page.get_text("text") for page in pdf)
    if suffix == ".docx":
        import io
        doc = Document(io.BytesIO(data))
        chunks = [p.text for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                chunks.append(" | ".join(cell.text.strip() for cell in row.cells))
        return "\n".join(chunks)
    raise ValueError("Unsupported file type")


def prompt_for_brd(brd_text: str) -> str:
    return f"""
You are a senior product designer and business analyst.
Convert the BRD below into a UI screen specification.

Rules:
- Return ONLY valid JSON. No markdown fences.
- Do not invent business facts, amounts, policies, or user roles.
- If a detail is missing, use a sensible neutral placeholder and mention the uncertainty in summary.
- Create 3 to 8 useful screens based on the requirements.
- Each screen should contain 2 to 6 components.
- In each screen's requirements, quote up to three short contiguous passages verbatim from the BRD that justify this screen. Preserve the exact wording and whitespace. Use [] if there is no supporting passage.
- In unmapped_requirements, quote any user-facing requirements in the supplied text that none of your screens address. Use [] if none are identified.
- Allowed component types: heading, text, stat-card, button, table, form, image, panel.
- For image, write descriptive alt text. Include src only for an explicit HTTP(S) image URL in the BRD.
- For a detail screen, group its requested attributes in a panel using title, text and fields.
- Use stat-card only for a named metric. Provide its label and value when specified.
- For table use columns and rows (sample placeholder rows are allowed only when clearly generic).
- For form use fields.
- Use concise, realistic labels.
- JSON shape:
{{
  "application_name": "string",
  "summary": "string",
  "user_roles": ["string"],
  "unmapped_requirements": [],
  "screens": [
    {{
      "id": "lowercase-kebab-case",
      "name": "string",
      "description": "string",
      "requirements": ["exact passage from BRD"],
      "components": [
        {{
          "type": "heading|text|stat-card|button|table|form|image|panel",
          "title": "optional string",
          "text": "optional string",
          "label": "optional string",
          "value": "optional string",
          "src": "optional image URL copied from the BRD",
          "alt": "optional image description",
          "columns": ["optional strings"],
          "rows": [["optional strings"]],
          "fields": ["optional strings"]
        }}
      ]
    }}
  ]
}}

BRD:
{brd_text[:PROMPT_CHAR_LIMIT]}
"""


def generate_with_gemini(prompt: str) -> str:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(400, "GEMINI_API_KEY is missing. Add it to backend/.env.")
    try:
        client = genai.Client(api_key=api_key)
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config={"response_mime_type": "application/json"},
        )
        return response.text or ""
    except Exception as exc:
        raise HTTPException(502, f"Gemini generation failed: {exc}") from exc


async def generate_with_ollama(prompt: str) -> str:
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
    async with httpx.AsyncClient(timeout=180) as client:
        try:
            response = await client.post(
                f"{base_url}/api/generate",
                json={"model": model, "prompt": prompt, "stream": False, "format": "json"},
            )
            response.raise_for_status()
            return response.json().get("response", "")
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"Could not reach Ollama: {exc}") from exc


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/generate", response_model=DesignSpec)
async def generate(file: UploadFile = File(...)) -> DesignSpec:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(415, "Upload a PDF, DOCX, or TXT file.")
    data = await file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"File exceeds {MAX_UPLOAD_MB} MB limit.")

    try:
        text = extract_text(file.filename or "document", data).strip()
    except Exception as exc:
        raise HTTPException(400, f"Could not read document: {exc}") from exc

    if len(text) < 30:
        raise HTTPException(
            422,
            "Very little text was extracted. If this is a scanned PDF, add OCR support first."
        )

    prompt = prompt_for_brd(text)
    provider = os.getenv("AI_PROVIDER", "gemini").strip().lower()
    if provider not in {"gemini", "ollama"}:
        raise HTTPException(500, "AI_PROVIDER must be either 'gemini' or 'ollama'.")
    raw = generate_with_gemini(prompt) if provider == "gemini" else await generate_with_ollama(prompt)

    import json
    try:
        parsed: Any = json.loads(raw)
        spec = DesignSpec.model_validate(parsed)
    except Exception as exc:
        raise HTTPException(502, f"AI returned invalid design JSON: {exc}. Try again.") from exc

    if not spec.screens:
        raise HTTPException(502, "AI returned no screens. Try a more detailed BRD.")
    processed = text[:PROMPT_CHAR_LIMIT]
    spec.total_chars = len(text)
    spec.processed_chars = len(processed)
    linked = set()
    for screen in spec.screens:
        screen.requirements = matching_passages(screen.requirements, processed)
        linked.update(screen.requirements)
        for component in screen.components:
            if component.src and component.src not in text:
                component.src = None
    spec.unmapped_requirements = [
        quote for quote in matching_passages(spec.unmapped_requirements, processed) if quote not in linked
    ]
    return spec


def matching_passages(quotes: list[str], source: str) -> list[str]:
    return list(dict.fromkeys(q for quote in quotes if (q := quote.strip()) and q in source))
