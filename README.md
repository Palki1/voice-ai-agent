# SalesPilot AI: Autonomous AI Sales Voice Agent & CRM Platform

An enterprise-grade, full-stack autonomous sales assistant designed to engage prospective customers over voice and text, retrieve verified commercial facts via RAG, qualify leads using deterministic BANT criteria, schedule demo appointments with ACID double-booking prevention, and synchronize records into a CRM database in real time.

Built for the Fortivex AI Technical Assessment.

---

## Key Modules & Capabilities

1. **Autonomous Voice Pipeline:** Real-time Speech-to-Text (STT) and Text-to-Speech (TTS) via decoupled abstraction layer (`VoiceEngine`), with visual listening/speaking state indicators and speech interruption handling.
2. **Consultative Sales AI Engine:** Multi-turn conversational memory, structured tool calling (`check_availability`, `book_appointment`, `qualify_lead`, `search_knowledge_base`), and strict anti-hallucination guardrails.
3. **High-Precision RAG Vector Store:** Document chunking, 768-dimensional vector embeddings, and real cosine similarity retrieval ($[-1.0, 1.0]$) stored in SQLite.
4. **Deterministic BANT Lead Qualification:** Rule-based scoring matrix evaluating Budget (30 pts), Authority (25 pts), Need (25 pts), and Timeline (20 pts) without hallucinated qualifications.
5. **Double-Booking Proof Scheduling:** Atomic calendar slot reservations protected by database-level partial unique index constraints (`WHERE status = 'confirmed'`).
6. **Executive CRM Dashboard:** 100% database-driven metrics (Total Leads, Qualified, Follow-ups, Booked Demos, Conversion Rate, Average Lead Score) with zero fabricated stats.
7. **Security & BOLA/IDOR Defense:** Passwords hashed with `bcrypt` (12 rounds), short-lived JWTs delivered in `HttpOnly` cookies, parameterized SQL queries, and strict object-level tenant isolation.

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────┐
│                   React + Vite Client                  │
│  - Web Speech API (STT & TTS)                          │
│  - B2B Enterprise Console (Tailwind CSS, Lucide Icons) │
│  - Axios with HttpOnly Session Credentials             │
└───────────────────────────┬────────────────────────────┘
                            │ REST / JSON (TLS 1.3)
┌───────────────────────────▼────────────────────────────┐
│                  Node.js / Express API                 │
│  - Security: Helmet, Rate Limiting, CORS               │
│  - Auth: Bcrypt, JWT in HttpOnly Cookies, RBAC         │
│  - Orchestration: Conversation Engine & Tool Calling   │
└─────────────┬────────────────────────────┬─────────────┘
              │                            │
┌─────────────▼─────────────┐ ┌────────────▼─────────────┐
│    Gemini LLM & RAG       │ │  SQLite Database Engine  │
│  - gemini-1.5-flash       │ │  - node:sqlite (Native)  │
│  - 768-dim Embeddings     │ │  - BANT Leads Table      │
│  - Cosine Similarity Math │ │  - Partial Unique Index  │
└───────────────────────────┘ └──────────────────────────┘
```

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide React, Axios.
- **Backend:** Node.js (v26+ compatible), Express.js, `node:sqlite` (`DatabaseSync`), Zod, Helmet, Cookie-Parser, Express-Rate-Limit.
- **AI & RAG:** Google Gemini API (`@google/generative-ai`), 768-dimensional dense vector embeddings, cosine vector similarity.
- **Voice:** Web Speech API (`webkitSpeechRecognition` + `SpeechSynthesis`) with pluggable abstraction for cloud providers (Deepgram / ElevenLabs).
- **Testing:** Vitest, Supertest.

---

## Installation & Setup

### Prerequisites
- Node.js `v20.0.0` or higher (verified on Node `v26.7.0`)
- npm `v10.0.0` or higher

### 1. Clone & Install Dependencies

Backend installation:
```bash
cd server
npm install
```

Frontend installation:
```bash
cd ../client
npm install
```

### 2. Configure Environment Variables

Create `.env` in `server/`:
```bash
cp server/.env.example server/.env
```

Contents of `server/.env`:
```env
PORT=5001
NODE_ENV=development
JWT_SECRET=your_super_secret_jwt_key_min_32_characters_long
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key_here
DATABASE_PATH=./data/salespilot.db
```
*(Note: If `GEMINI_API_KEY` is not provided or offline, SalesPilot automatically runs the consultative fallback engine with full tool calling and local vector RAG search).*

---

## Running the Application

### Start Backend Server:
```bash
cd server
npm run dev
```
The backend starts on `http://localhost:5001`.

### Start Frontend Application:
```bash
cd client
npm run dev
```
The Vite frontend opens on `http://localhost:5173`.

---

## Running Automated Tests

Run the complete test suite (42 tests across 7 suites):
```bash
cd server
npm test
```

Test Suites:
- `tests/health.test.js`: Health endpoint and Helmet headers.
- `tests/db.test.js`: Schema integrity, cascade deletes, partial unique index constraint.
- `tests/auth.test.js`: Registration, login, password hashing, and cookie issuance.
- `tests/rag.test.js`: Cosine similarity math, chunker, vector storage, and semantic search.
- `tests/ai.test.js`: Multi-turn dialogue, tool execution, session ending, and IDOR protection.
- `tests/crm_and_appointments.test.js`: BANT lead calculation, appointment scheduling, and cancellation.
- `tests/e2e_workflow.test.js`: Full 8-step customer-to-appointment lifecycle.

---

## API Reference Overview

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/health` | Service health check | No |
| `POST` | `/api/auth/register` | Register new sales representative | No |
| `POST` | `/api/auth/login` | Authenticate and issue HttpOnly cookie | No |
| `POST` | `/api/auth/logout` | Invalidate session | No |
| `GET` | `/api/auth/me` | Current authenticated user profile | Yes |
| `POST` | `/api/ai/conversations/start` | Initialize sales conversation session | Yes |
| `POST` | `/api/ai/chat` | Process voice or text turn with RAG & tools | Yes |
| `POST` | `/api/ai/conversations/:id/end` | Complete session and compute analytics | Yes |
| `GET` | `/api/leads/stats/overview` | Live CRM executive metrics | Yes |
| `GET` | `/api/leads` | List and search leads with status filter | Yes |
| `POST` | `/api/leads` | Create lead record with BANT score | Yes |
| `DELETE` | `/api/leads/:id` | Delete lead record | Yes |
| `GET` | `/api/appointments/available-slots` | Check available slots for target date | Yes |
| `POST` | `/api/appointments` | Book appointment with conflict protection | Yes |
| `PATCH` | `/api/appointments/:id/cancel` | Cancel appointment and free slot | Yes |
| `POST` | `/api/rag/search` | Semantic vector search | No |
| `POST` | `/api/rag/documents` | Ingest new knowledge document | Yes |

---

## Known Limitations & Planned Enhancements

- **Current MVP:** Uses browser Web Speech API for zero-cost client-side STT/TTS.
- **Production Architecture:** Decoupled `VoiceEngine` interface is engineered to seamlessly connect WebSocket streams to Deepgram Nova-2 (STT) and ElevenLabs Turbo v2.5 (TTS) without changing UI components.
- **Database Scalability:** SQLite is optimal for single-node MVPs. The schema and transactions are designed for standard migration to PostgreSQL with `pgvector` for multi-node production deployment.
