# Quality Assurance & Testing Report: SalesPilot AI

Testing in SalesPilot AI is mandatory and strictly verified. This document details the test suites, execution commands, and verified scenarios.

---

## 1. Test Suite Summary

- **Test Runner:** Vitest v3.2.7
- **HTTP Assertions:** Supertest v7.0.0
- **Total Test Files:** 7
- **Total Tests Passed:** 42
- **Total Tests Failed:** 0
- **Execution Time:** ~3.9 seconds

---

## 2. Test Suites Breakdown

### 1. `tests/health.test.js`
- Verifies `GET /api/health` returns HTTP 200 with service metadata.
- Validates that Helmet security headers (`nosniff`, DNS prefetch) are attached.

### 2. `tests/db.test.js`
- Tests Foreign Key enforcement (invalid `user_id` throws constraint violation).
- Tests Cascade Deletions (deleting a user removes associated leads and conversations).
- Tests Partial Unique Index double-booking prevention (`WHERE status = 'confirmed'`).
- Tests high-precision vector serialization and deserialization in SQLite.

### 3. `tests/auth.test.js`
- Tests user registration and password hashing with `bcryptjs`.
- Rejects duplicate email registrations (HTTP 409 Conflict).
- Rejects short passwords (HTTP 400 Bad Request).
- Authenticates valid credentials and issues HttpOnly session cookie.
- Rejects invalid passwords (HTTP 401 Unauthorized).
- Validates Bearer token authentication on `/api/auth/me`.

### 4. `tests/rag.test.js`
- Validates Cosine Similarity math for identical ($1.0$), orthogonal ($0.0$), and opposite ($-1.0$) vectors.
- Tests sliding-window text chunker with overlap retention.
- Validates semantic retrieval of pricing facts for commercial queries.
- Tests REST endpoint `POST /api/rag/search`.

### 5. `tests/ai.test.js`
- Tests session initialization via `POST /api/ai/conversations/start`.
- Tests context-augmented query response with RAG facts.
- Validates parameter extraction and deterministic BANT lead qualification via tool calling.
- Verifies post-call analytics (sentiment classification, duration calculation, and summary).
- Validates BOLA/IDOR protection (user B cannot access user A's conversation transcript).

### 6. `tests/crm_and_appointments.test.js`
- Tests lead creation and deterministic BANT score calculation ($100/100$ score).
- Tests lead search and status filtering.
- Validates real-time CRM dashboard overview metrics calculated strictly from live database records.
- Tests past-date booking rejection (HTTP 400).
- Validates atomic appointment booking.
- Tests duplicate booking conflict rejection (HTTP 409).
- Validates appointment cancellation and re-booking of the newly freed slot.

### 7. `tests/e2e_workflow.test.js`
- End-to-end integration test validating the complete 8-step customer lifecycle:
  1. Customer starts voice session.
  2. Customer provides business requirements.
  3. AI retrieves verified commercial RAG facts.
  4. Customer confirms budget and urgency (BANT score calculated).
  5. AI checks live calendar availability for requested date.
  6. Backend atomically reserves appointment slot.
  7. Session completes and generates sentiment analytics.
  8. CRM Executive Dashboard reflects updated database counts.

---

## 3. Running the Test Suite

Execute in terminal:
```bash
cd server
npm test
```

### Verified Terminal Output:
```text
 ✓ tests/auth.test.js (7 tests)
 ✓ tests/crm_and_appointments.test.js (8 tests)
 ✓ tests/e2e_workflow.test.js (8 tests)
 ✓ tests/ai.test.js (5 tests)
 ✓ tests/rag.test.js (8 tests)
 ✓ tests/health.test.js (2 tests)
 ✓ tests/db.test.js (4 tests)

 Test Files  7 passed (7)
      Tests  42 passed (42)
   Duration  3.92s
```
