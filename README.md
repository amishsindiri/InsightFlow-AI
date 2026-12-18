# InsightFlow AI

**Your Data. Your Questions. Instant Insights.**
A conversational data analyst (Build to Ship Hackathon, Theme 9: Data & Analytics Agents). Upload a CSV, ask in plain English, and get a validated **read-only** query, the **exact SQL**, a **chart**, a **table** and a plain-language explanation. Unclear questions get a **clarification**, not a guess.

| Theme requirement | How it is met |
|---|---|
| R1 Real dataset | CSV upload (drag-drop) + built-in synthetic DEMO sales data |
| R2 Show the query | Gemini → JSON plan → trusted SQL builder → SQL shown with Copy + Explain |
| R3 Read-only | 4 layers: question screen, plan allow-list, SQL guard, engine `PRAGMA query_only` |
| R4 Chart/table + explanation | Recharts chart, data table, KPI cards, answer / insights / limitations |
| R5 Clarification | `clarification_required` with clickable options |

## Architecture
```
Browser (React + Vite + TS + Tailwind + Recharts)  -- REST/JSON -->  Express backend
  screenQuestion -> planner (Gemini JSON | offline rules) -> validatePlan -> buildSql
  -> assertSafeSql -> SandboxEngine (sql.js in worker_thread, query_only, 5s kill, 500-row cap)
  -> facts/anomalies (code) -> narrator (Gemini, numbers verified against data) 
```
- The LLM **never writes SQL**; it emits a JSON plan and our code builds the SQL. All values are bound `?` parameters.
- Only schema, summary stats and category values go to Gemini. Raw rows never do. The narrator sees at most 30 aggregated result rows.
- If Gemini is missing or fails, a clearly labelled **offline rule-based planner** takes over (same plan shape, same validator). The UI shows "Offline rule-based planner".
- Datasets live in server memory (3 h TTL, max 25), so the backend must be a persistent Node host (not serverless).
- `@google/adk` is **not** used: the architecture calls the Gemini REST API directly.

## Run locally
```bash
cd server && cp .env.example .env && npm install && npm start      # http://localhost:8787
cd client && cp .env.example .env && npm install && npm run dev    # http://localhost:5173
```
It works with zero setup (offline planner). Add `GEMINI_API_KEY` to `server/.env` for the Gemini planner and narrator.

### Server environment variables
| Var | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | – | Server-side only. Never sent to the browser. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model name |
| `GEMINI_BASE_URL` | Google endpoint | Override (used by tests to mock Gemini) |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed origins |
| `ENABLE_OFFLINE_FALLBACK` | `true` | If `false`, a Gemini failure returns a clean 503 |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | – | Optional metadata-only logging (`supabase/schema.sql`) |
| `PORT`, `QUERY_TIMEOUT_MS`, `ASK_RATE_LIMIT` | 8787, 5000, 30 | Tuning |

Client: `VITE_API_URL` (backend URL; can also be changed in Settings).

## Read-only security (defense in depth)
1. **Question screen**: delete/update/insert/drop intent → `rejected/read_only`; raw SQL / injection patterns → `rejected/sql_injection_blocked`. Runs before any AI call.
2. **Plan allow-list**: enumerated aggregations/operators on real columns only; typed values; limits (≤2 dims, ≤4 metrics, ≤6 filters, limit ≤500).
3. **SQL guard** (`assertSafeSql`): one `SELECT … FROM dataset`; no `;` `'` `--` `/* */`; no write/DDL/PRAGMA keywords.
4. **Engine lock**: sql.js runs with `PRAGMA query_only=1` in an isolated worker; 5 s timeout terminates the worker; 500-row cap; 5 MB / 100k rows / 60 columns upload caps; 30 asks/min/IP.

**Truthfulness**: every number comes from an executed query. Gemini's narration is checked number-by-number against the data; on any mismatch a computed explanation is shown and a warning is added. The demo data is labelled DEMO DATA everywhere.

## API
Errors: `{ "error": { "code", "message" } }`.
- `GET /api/health`
- `POST /api/dataset/upload` (multipart `file`, `.csv`, ≤5 MB) → `201 { dataset, suggestions }`
- `GET /api/dataset/schema?datasetId=` · `GET /api/dataset/preview?datasetId=&limit=`
- `POST /api/agent/ask` `{ datasetId, question, history[] }` → `success | clarification_required | unsupported | rejected`

The demo dataset id is `demo-sales` and is reloaded on demand. The full contract is mirrored in `client/src/types.ts`.

## Tests
```bash
cd server && npm test        # 23 tests: node --test, Gemini mocked via GEMINI_BASE_URL
cd client && npm run build   # type-checks and builds
```
Covers upload, preview, SUM vs independent JS calculation, grouping order, monthly series, clarification, unknown column, empty/malformed CSV, SQL injection, delete attempts (row count unchanged), multi-statement guard, Gemini failure fallback, narrator number verification, no raw rows sent to Gemini, charts, follow-ups, anomaly scan, overview, **engine write-lock bypassing all other layers**, **timeout + recovery**, and malicious plans.

## Deployment
- **Backend (Render/Railway/Fly)**: `server/render.yaml` (build `npm ci`, start `node src/index.js`, health `/api/health`). Set `GEMINI_API_KEY`, `CORS_ORIGINS=https://<app>.vercel.app`, `ENABLE_OFFLINE_FALLBACK=true`.
- **Frontend (Vercel)**: root `client/`, framework Vite, env `VITE_API_URL=https://<backend>.onrender.com`. `vercel.json` provides the SPA rewrite.
- **Supabase (optional)**: run `supabase/schema.sql`, then set `SUPABASE_URL` and `SUPABASE_ANON_KEY` on the backend.

Not yet deployed. This needs your Render/Vercel accounts and a Gemini key.
