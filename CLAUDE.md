# CLAUDE.md — Nejib21 / EduEval MVP

This file gives Claude Code full context for working on this project across sessions and devices.

---

## Project Overview

**EduEval MVP** — an AI-powered educational management platform for the NGO **Arc en Ciel** (Tunisia).

Key features:
- AI-based student evaluation with history tracking
- Teacher management with RAG-powered teaching techniques lookup
- Fundraising agent: scans grant websites, extracts opportunities, drafts outreach emails, notifies director via WhatsApp
- Admin dashboard for director (applications, reports, history)
- Class-level and individual student evaluations

**Stack:** React 18 + Vite (frontend) · FastAPI + SQLite (backend) · Groq LLM (chat/eval) · MistralAI (fundraising agent) · Twilio (WhatsApp) · Gmail SMTP (email digests)

---

## Repository Layout

```
Nejib21-main/
├── backend/                    # Python FastAPI API
│   ├── config.py               # Pydantic settings — reads from .env
│   ├── main.py                 # App entry point, CORS, routers, scheduler
│   ├── requirements.txt        # Python dependencies
│   ├── routers/                # FastAPI route handlers
│   │   ├── ai_chat.py          # /chat/ — AI conversation (Groq)
│   │   ├── enseignates.py      # /enseignantes/ — teacher CRUD
│   │   ├── eval.py             # /eval/ — scoring & history
│   │   ├── fundraising.py      # /fundraising/ — full fundraising API
│   │   ├── reports.py          # /reports/ — reporting
│   │   └── students.py         # /students/ — student management
│   ├── services/               # Business logic
│   │   ├── ai_service.py       # Groq LLM wrapper
│   │   ├── mistral_service.py  # Mistral AI wrapper (fundraising)
│   │   ├── email_service.py    # Gmail SMTP digest sending
│   │   ├── excel_parser.py     # Parse suivi_sections_1.xlsx
│   │   ├── fundraising_service.py  # Web scraping + opportunity extraction
│   │   ├── persistence.py      # SQLite ORM / all DB queries
│   │   ├── rag_service.py      # RAG (FAISS + sentence-transformers)
│   │   ├── scoring.py          # Evaluation scoring logic
│   │   └── whatsapp_service.py # Twilio WhatsApp messaging
│   ├── scripts/
│   │   └── ingest_rag.py       # One-time: ingest teaching techniques into RAG
│   ├── mock/                   # Mock student/teacher data for dev
│   └── data/                   # Runtime data (gitignored: .sqlite3, rag/)
│       ├── edueval_data.sqlite3      # SQLite DB — auto-created on first run
│       ├── teaching_techniques.json  # Source data for RAG
│       └── rag/                      # FAISS vector embeddings (generated)
│
├── frontend/                   # React + Vite SPA
│   ├── package.json            # React 18, Vite 5, TailwindCSS, Axios, Plotly
│   ├── vite.config.js          # Dev server port 5173, proxy → localhost:8000
│   ├── public/
│   │   └── landing/            # Background images: bg1.jpg – bg6.jpg
│   └── src/
│       ├── api/client.js       # Axios client — all endpoint definitions
│       ├── App.jsx             # Router setup
│       ├── pages/              # Route-level page components
│       │   ├── AccueilPage.jsx         # Landing page (6-photo collage background)
│       │   ├── FundraisingPage.jsx     # Director: fundraising agent UI
│       │   ├── OrgProfilePage.jsx      # Director: org profile editor
│       │   ├── EvaluationPage.jsx      # Evaluation interface
│       │   ├── ClassDashboardPage.jsx  # Class overview
│       │   ├── DirectorApplicationPage.jsx
│       │   ├── DirectorHistoryPage.jsx
│       │   ├── DirectorReportPage.jsx
│       │   ├── TeacherHistoryPage.jsx
│       │   ├── OrientationPage.jsx
│       │   └── Home.jsx
│       ├── components/         # Reusable components
│       ├── context/            # React context (state management)
│       ├── hooks/              # Custom hooks
│       ├── utils/              # Helpers
│       └── constants/          # App-wide constants
│
├── .env.example                # Template — copy to backend/.env and fill in keys
├── .gitignore
└── CLAUDE.md                   # This file
```

---

## How to Run

### Prerequisites
- Node.js ≥ 18
- Python ≥ 3.10
- The Excel data file `suivi_sections_1.xlsx` placed in `backend/` (not committed — ask the team)

### Backend
```bash
cd backend
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt

# Copy environment template and fill in real keys:
cp ../.env.example .env   # then edit .env

uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

API docs: http://localhost:8000/docs

### Frontend
```bash
cd frontend
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # production build → dist/
```

---

## Environment Variables

Copy `.env.example` to `backend/.env` and fill in every value.

| Variable | Purpose | Default |
|---|---|---|
| `GROQ_API_KEY` | Groq LLM — chat & evaluation | **required** |
| `GROQ_MODEL` | Groq model ID | `llama-3.3-70b-versatile` |
| `MISTRAL_API_KEY` | Mistral AI — fundraising agent | **required** |
| `MISTRAL_MODEL` | Mistral model ID | `mistral-small-latest` |
| `TWILIO_ACCOUNT_SID` | Twilio — WhatsApp messaging | **required** |
| `TWILIO_AUTH_TOKEN` | Twilio auth | **required** |
| `TWILIO_WHATSAPP_FROM` | Twilio sender number | `whatsapp:+14155238886` |
| `WHATSAPP_DIGEST_TO` | Director's WhatsApp number | **required** |
| `SMTP_USER` | Gmail address for sending digests | **required** |
| `SMTP_PASSWORD` | Gmail app password | **required** |
| `PRESIDENT_EMAIL` | Email that receives opportunity drafts | **required** |
| `FUNDRAISING_ORG_NAME` | Org name shown in AI prompts | `Arc en Ciel` |
| `FUNDRAISING_SCAN_INTERVAL_HOURS` | How often to auto-scan websites | `6` |
| `SQLITE_FILE_NAME` | SQLite filename inside `data/` | `edueval_data.sqlite3` |
| `DEBUG` | Enables FastAPI debug mode | `True` |

---

## Architecture Notes

### Database (SQLite via `persistence.py`)
- Auto-created on first run via `init_database()` in `persistence.py`
- Schema includes: students, classes, evaluations, eval_history, fundraising_websites, fundraising_opportunities, fundraising_emails, org_profile
- `init_database()` also runs one-time migrations (e.g., adding `source_url` column, cleaning root-URL entries)

### Fundraising Agent Flow
1. Director adds grant websites in the UI (`FundraisingPage.jsx`)
2. Backend (`fundraising_service.py`) scrapes each site with `httpx` + `BeautifulSoup`
3. **MistralAI** (`mistral_service.py`) extracts structured opportunities from the scraped text
4. Opportunities saved to SQLite; `source_url` stores the specific page URL (not the website root)
5. Director sees opportunities in the UI; can click "Voir la page" (specific URL) or "Voir le site source" (website root fallback)
6. Director drafts an outreach email via AI, edits it, sends to president's email
7. Scheduled scan runs every 6 hours; Monday digest sent via email + WhatsApp

### RAG (Teaching Techniques)
- Source: `backend/data/teaching_techniques.json`
- Vectorized with `sentence-transformers` and stored as FAISS index in `backend/data/rag/`
- Run `python scripts/ingest_rag.py` once to generate the index (or regenerate after updating the JSON)

### Landing Page Background (`AccueilPage.jsx`)
- 6-photo CSS grid collage using images from `frontend/public/landing/bg1.jpg` – `bg6.jpg`
- Top row: 2 wide landscape photos spanning 2 columns each (58vh tall)
- Bottom row: 4 equal-width photos (42vh tall)
- Semi-transparent violet/teal gradient overlay on top

### Scheduled Jobs (APScheduler in `main.py`)
- **Fundraising scan**: every `FUNDRAISING_SCAN_INTERVAL_HOURS` hours
- **Weekly digest**: every Monday at 08:00 — sends email + WhatsApp summary to director

---

## Key Files Quick Reference

| Task | File |
|---|---|
| Add/change an API endpoint | `backend/routers/<domain>.py` |
| Change DB schema or queries | `backend/services/persistence.py` |
| Change AI prompts (fundraising) | `backend/services/fundraising_service.py` |
| Change AI prompts (chat/eval) | `backend/services/ai_service.py` |
| Add a new frontend page | `frontend/src/pages/` + route in `App.jsx` |
| Change API base URL or add endpoint | `frontend/src/api/client.js` |
| Change landing page layout | `frontend/src/pages/AccueilPage.jsx` |
| Change fundraising UI | `frontend/src/pages/FundraisingPage.jsx` |
| Change org profile UI | `frontend/src/pages/OrgProfilePage.jsx` |

---

## Development Notes

- The frontend Axios client (`client.js`) calls `http://localhost:8000` **directly** — no Vite proxy is used for API calls
- All inline styles in JSX — no CSS modules, no Tailwind utility classes in the pages (Tailwind is installed but sparingly used)
- SQLite database is gitignored; it is recreated automatically on backend startup
- The `.env` file is gitignored — never commit real keys
- `suivi_sections_1.xlsx` is gitignored — it contains student PII
