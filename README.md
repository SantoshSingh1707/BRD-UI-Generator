# BRD-to-UI Generator (free prototype)

A local prototype that accepts PDF/DOCX/TXT BRDs, extracts text, asks an LLM to produce a constrained UI specification, and renders preview screens with React.

## Stack
- Frontend: React + Vite + JSX
- Backend: Python + FastAPI
- Parsing: PyMuPDF + python-docx
- AI: Google Gemini API (optional; free-tier availability/quotas vary) or Ollama local model
- Output: JSON UI spec rendered through a safe React component registry

## Requirements
- Python 3.10+
- Node.js 20+
- For local AI: Ollama installed and enough RAM/disk for the model
- For Gemini: an API key from Google AI Studio

## 1. Backend setup

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env   # Windows
# cp .env.example .env   # macOS/Linux
```

Edit `backend/.env`:
- `AI_PROVIDER=gemini` and `GEMINI_API_KEY=...` for Gemini
- or `AI_PROVIDER=ollama` for local Ollama

Start backend:
```bash
uvicorn app.main:app --reload --port 8000
```

## 2. Frontend setup

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the Vite URL shown (usually http://localhost:5173).

## 3. Optional local AI with Ollama

Install Ollama, then:
```bash
ollama pull qwen2.5:3b
ollama serve
```
Set `AI_PROVIDER=ollama` in `backend/.env`.
The default Ollama endpoint is `http://localhost:11434`.

If your machine struggles with 7B, try `qwen2.5:1.5b`. Local inference speed depends heavily on CPU/GPU and available RAM.

## Prototype flow
1. Upload a BRD file.
2. Backend extracts text.
3. AI creates a JSON screen specification.
4. React renders only known component types (heading, text, stat-card, button, table, form).
5. No arbitrary code from the model is executed.

## Important limitations
- This is a prototype, not a production document-processing service.
- Scanned PDFs need OCR; this starter reports that no extractable text was found.
- Keep API keys in `backend/.env`; never put them in the frontend.
- Review generated requirements and screens against the BRD. AI can omit or invent details.
- Free API quotas and model availability can change.
