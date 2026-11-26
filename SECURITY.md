# Security Architecture & Vulnerability Mitigation: SalesPilot AI

This security review outlines the defense mechanisms implemented in SalesPilot AI to protect enterprise data and maintain compliance.

---

## 1. Authentication & Session Security

- **Password Hashing:** Implemented with `bcryptjs` using a workload factor of 12 salt rounds, ensuring protection against precomputed rainbow table and brute-force GPU attacks.
- **Session Tokens:** Cryptographically signed JSON Web Tokens (JWT) containing user ID and expiration claims (7 days).
- **Cookie Security:** Tokens are delivered in `HttpOnly` cookies to protect against client-side script token theft via Cross-Site Scripting (XSS).
- **Cookie Flags:** `SameSite=Lax` (development) and `SameSite=None; Secure` (production) to mitigate Cross-Site Request Forgery (CSRF).

---

## 2. Broken Object Level Authorization (BOLA / IDOR) Prevention

In insecure applications, changing a query parameter (e.g. `GET /api/leads/led_123` to `GET /api/leads/led_456`) allows unauthorized access to another user's private records.

### Implementation Defense
SalesPilot AI prevents BOLA at the query level by requiring both resource ID and authenticated user ID on every single database operation:
```javascript
// Secure: Always binds req.user.id
const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(id, req.user.id);
if (!lead) {
  return res.status(404).json({ error: 'Lead not found or unauthorized.' });
}
```
If an attacker attempts to guess another tenant's record ID, the query returns null and rejects the attempt. This is verified by our automated test suite (`tests/ai.test.js` and `tests/crm_and_appointments.test.js`).

---

## 3. SQL Injection Defense

- **Parameterized Queries:** All SQL statements throughout the application use SQLite prepared statements with parameter binding (`?` placeholders).
- **Zero String Concatenation:** User input is never concatenated directly into SQL strings.
- **Data Validation:** All incoming request payloads are validated against strict Zod schemas before reaching database query builders.

---

## 4. API Abuse & Denial of Service (DoS) Prevention

- **Rate Limiting:** `express-rate-limit` enforces a ceiling of 300 requests per 15-minute window per IP address on all `/api/` routes.
- **Payload Size Capping:** Body parsers strictly limit incoming JSON and url-encoded payloads to `1mb` to prevent memory exhaustion attacks.
- **HTTP Security Headers:** `helmet` applies critical enterprise headers:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Strict-Transport-Security: max-age=15552000; includeSubDomains`
  - DNS prefetch controls.

---

## 5. RAG Prompt Injection & Anti-Hallucination

- **Strict System Instructions:** The LLM prompt explicitly commands the model to use only grounded facts retrieved from the vector knowledge store.
- **Commercial Guardrails:** The model is prohibited from inventing pricing, discounts, features, or policy details.
- **Deterministic Tool Calling:** When commercial actions occur (checking calendar availability, scheduling demos, qualifying leads), they are executed by backend code rather than unverified LLM generation.
