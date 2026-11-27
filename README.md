# MediApproveAI — Cashless Claims, Discharge & Claim-Status Copilot

Explainable full-stack cashless hospitalization claims copilot powered by a **Java 17 / Spring Boot 3** backend and an **Angular 21** frontend.

## Architecture (Hybrid AI + Deterministic Rules)
- **AI Layer (`AiExtractionClient` / `HybridAiExtractionClient`):** Extracts structured facts, itemized bill lines, per-field confidence scores, and source snippets from PDFs (Apache PDFBox), JSON, TXT, and scanned images (multimodal Vision OCR via `AI_API_KEY`, with automatic offline heuristic fallback). Generates plain-language patient and hospital updates.
- **Deterministic Java Rules (`ClaimAuditEngine` + `ClaimWorkflowService`):** Checks mandatory documents, duplicate line items, non-payable consumables (`Clause 5.1`), room/ICU sub-limits (`Clause 3.4` / `Clause 3.5`), out-of-network co-pay (`Clause 5.4`), waiting periods (`Clause 2.1` / `Clause 4.2`), date mismatches, and length-of-stay (LOS) guidelines (`GuidelineEntry`), then enforces confidence-threshold (`< 0.80`) routing and immutable audit logging.

---

## Prerequisites
- Java 17+ and Maven 3.8+
- PostgreSQL 15+ (default active profile `postgres`)
- Node.js 20+ and npm 10+

---

## 1. Database Setup (PostgreSQL Default)
Create the `mediapprove` database in PostgreSQL:
```sql
CREATE DATABASE mediapprove;
```

Set connection environment variables (or rely on the local defaults):
- `DB_URL` (default: `jdbc:postgresql://localhost:5432/mediapprove`)
- `DB_USERNAME` (default: `postgres`)
- `DB_PASSWORD` (default: `postgres`)

### Optional H2 Fallback Profile (Zero-Setup)
To run without PostgreSQL, activate the `h2` profile:
```bash
mvn spring-boot:run -Dspring-boot.run.profiles=h2
```

### Optional Live AI / Vision OCR
By default, if `AI_API_KEY` is not set, the backend runs in offline heuristic/simulated-OCR mode. To enable live Gemini or OpenAI extraction:
- `AI_API_KEY=<your-api-key>`
- `AI_PROVIDER=gemini` (or `openai`)
- `AI_MODEL=gemini-2.5-flash` (optional override)

---

## 2. Running the Backend (`/backend`)
```bash
cd backend
mvn spring-boot:run
```
Backend starts on `http://localhost:8080` and seeds:
- 10 numbered health-insurance policy clauses (`Clause 1.2` – `Clause 8.2`)
- 6 clinical LOS & package guidelines (`PROC-CARD-01` – `PROC-MAT-06`)
- 5 ready-to-demo synthetic claims (`CLM-1001` through `CLM-1005`)

Run backend tests:
```bash
cd backend
mvn test
```

---

## 3. Running the Frontend (`/frontend`)
```bash
cd frontend
npm install --legacy-peer-deps
npm start
```
Frontend starts on `http://localhost:4200` (with `/api` proxied to `http://localhost:8080`).

Build production bundle:
```bash
cd frontend
npm run build
```

---

## Key REST Endpoints
- `GET /api/claims` — Filterable claims list (`status`, `owner`, `reviewQueueOnly`, `search`)
- `GET /api/claims/{id}` — Full claim detail, documents, extracted fields, financial breakdown, rule findings, and audit trail
- `POST /api/claims/upload` — Multipart multi-file upload (`files`, optional `docTypes`, optional `claimId`)
- `POST /api/claims/{id}/evaluate` — Re-run extraction mapping & deterministic audit rules
- `POST /api/claims/{id}/decision` — Reviewer decision (`APPROVE`, `QUERY_HOSPITAL`, `REJECT`) with notes & optional override
- `GET /api/claims/policy-clauses` — Seeded policy wording
- `GET /api/claims/guidelines` — Seeded clinical LOS guidelines
- `GET /api/claims/sample-packets` — Sample claim packet presets for instant UI upload testing
