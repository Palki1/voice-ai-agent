# System Architecture & Technical Specifications: SalesPilot AI

This document details the architectural topology, data flow models, security boundaries, and scalability patterns of the SalesPilot AI platform.

---

## 1. High-Level System Architecture

```mermaid
graph TD
    subgraph Client["Frontend Client (React + Vite)"]
        UI["B2B Enterprise Console"]
        VoiceEngine["VoiceEngine Abstraction"]
        STT["Web Speech Recognition (STT)"]
        TTS["Web Speech Synthesis (TTS)"]
        AxiosClient["Axios HTTP Client"]
    end

    subgraph SecurityBoundary["Security & Middleware Layer"]
        Helmet["Helmet (Secure HTTP Headers)"]
        CORS["Strict CORS Whitelist"]
        RateLimiter["express-rate-limit (300 req / 15 min)"]
        AuthMiddleware["requireAuth (HttpOnly Cookie / JWT)"]
        IDOR["BOLA / Object-Level Access Guard"]
    end

    subgraph BackendCore["Express Backend Core"]
        AuthRouter["/api/auth (Bcrypt, JWT)"]
        AIRouter["/api/ai (Orchestration)"]
        LeadsRouter["/api/leads (BANT Engine)"]
        ApptsRouter["/api/appointments (Atomic Booking)"]
        RAGRouter["/api/rag (Semantic Store)"]
    end

    subgraph AIPlatform["AI & Retrieval Subsystem"]
        GeminiClient["Google Generative AI SDK"]
        Chunker["Sliding Window Chunker"]
        VectorMath["Cosine Similarity Engine"]
        ToolExecutor["Function Calling Runtime"]
    end

    subgraph DatabaseEngine["Database Layer (node:sqlite)"]
        UsersTable["users (Multi-Tenant Isolation)"]
        LeadsTable["leads (BANT Scores & History)"]
        ApptsTable["appointments (Partial Unique Index)"]
        ConvsTable["conversations & messages"]
        EmbeddingsTable["rag_embeddings (768-dim Vectors)"]
    end

    UI --> VoiceEngine
    VoiceEngine --> STT
    VoiceEngine --> TTS
    UI --> AxiosClient

    AxiosClient -->|HTTPS / TLS 1.3| Helmet
    Helmet --> CORS
    CORS --> RateLimiter
    RateLimiter --> AuthMiddleware
    AuthMiddleware --> IDOR

    IDOR --> AuthRouter
    IDOR --> AIRouter
    IDOR --> LeadsRouter
    IDOR --> ApptsRouter
    IDOR --> RAGRouter

    AIRouter --> ToolExecutor
    AIRouter --> GeminiClient
    RAGRouter --> Chunker
    RAGRouter --> VectorMath

    LeadsRouter --> LeadsTable
    ApptsRouter --> ApptsTable
    AuthRouter --> UsersTable
    AIRouter --> ConvsTable
    RAGRouter --> EmbeddingsTable
```

---

## 2. Voice Dialogue & Tool Calling Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer
    participant Mic as Browser Audio
    participant Engine as VoiceEngine
    participant API as Express /api/ai/chat
    participant RAG as Vector Store (SQLite)
    participant LLM as Gemini / AI Engine
    participant DB as SQLite Transaction

    Customer->>Mic: Speaks inquiry ("What are your enterprise prices?")
    Mic->>Engine: SpeechRecognition captures audio stream
    Engine->>Engine: Interrupts any active TTS speech immediately
    Engine->>API: POST /api/ai/chat (userMessage, conversationId)
    API->>DB: Persist user message in messages table
    API->>RAG: searchSimilarChunks("enterprise prices")
    RAG-->>API: Returns verified pricing chunks
    API->>LLM: Prompt + Verified RAG Facts + Tool Declarations
    LLM-->>API: Response text + Tool Calls (qualify_lead, check_availability)
    alt Tool Execution Required
        API->>DB: Execute deterministic tool & update lead BANT score
    end
    API->>DB: Persist assistant message in messages table
    API-->>Engine: JSON { assistantReply, executedTools, ragContextUsed }
    Engine->>Customer: SpeechSynthesis speaks response aloud
```

---

## 3. Concurrency Protection for Appointments

### The Concurrency Problem
When two sales agents or AI sessions attempt to book the exact same 30-minute time slot simultaneously:
- Standard application-level checking (`SELECT COUNT(*) WHERE scheduled_time = ?`) is subject to **Time-of-Check to Time-of-Use (TOCTOU)** race conditions.
- Both requests read count 0, proceed to insert, and result in an embarrassing double-booking.

### The Architectural Solution
In SalesPilot AI, concurrency protection is enforced directly in the database engine using an atomic conditional unique index:
```sql
CREATE UNIQUE INDEX idx_no_double_booking 
  ON appointments(user_id, scheduled_time) 
  WHERE status = 'confirmed';
```
- **Atomicity:** The first transaction commits successfully.
- **Immediate Rejection:** The second concurrent transaction is instantly aborted by SQLite with a constraint violation.
- **Dynamic Re-opening:** Because the index is filtered (`WHERE status = 'confirmed'`), if an appointment is cancelled, the slot is immediately open for booking without manual index intervention.

---

## 4. Deterministic BANT Lead Scoring Model

The LLM is strictly restricted from deciding whether a lead is qualified. The LLM extracts parameters, while the backend evaluates them against a validated rubric:

$$\text{Total Score} = \text{Budget} + \text{Authority} + \text{Need} + \text{Timeline}$$

1. **Budget (Max 30 Points):**
   - $\ge \$1,999/\text{mo} \rightarrow 30\text{ pts}$ (Enterprise)
   - $\ge \$799/\text{mo} \rightarrow 25\text{ pts}$ (Growth)
   - $\ge \$299/\text{mo} \rightarrow 15\text{ pts}$ (Starter)
   - $> 0 \rightarrow 5\text{ pts}$
2. **Authority (Max 25 Points):**
   - Founder, CXO, VP, Director, Owner $\rightarrow 25\text{ pts}$
   - Manager, Lead, Evaluator $\rightarrow 15\text{ pts}$
   - Other $\rightarrow 5\text{ pts}$
3. **Need (Max 25 Points):**
   - Detailed pain points ($\ge 30\text{ characters}$) $\rightarrow 25\text{ pts}$
   - Basic inquiry $\rightarrow 12\text{ pts}$
4. **Timeline (Max 20 Points):**
   - Immediate / This Month $\rightarrow 20\text{ pts}$
   - 1 to 3 Months $\rightarrow 12\text{ pts}$
   - Exploring $\rightarrow 5\text{ pts}$

**Deterministic Status Assignment:**
- $\text{Score} \ge 60 \rightarrow \mathbf{Qualified}$
- $\text{Score} \ge 30 \rightarrow \mathbf{Follow-up}$
- Email or Phone present $\rightarrow \mathbf{Contacted}$
- Default $\rightarrow \mathbf{New}$
