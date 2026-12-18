# InsightFlow AI: Presentation

## 45–60 s pitch
Most people who need answers from data can't write SQL, so they wait on analysts and decisions slip. **InsightFlow AI** is a conversational data analyst: upload a CSV, ask in plain English, and it builds a **safe, read-only query**, runs it on your **real data**, and shows the **exact SQL**, a **chart**, a **table** and a **plain-language explanation**. If your question is unclear, it **asks instead of guessing**. The AI never writes SQL and can never change your data: four independent layers enforce it, and we prove it with tests.

## Problem
Business users depend on analysts and dashboards for simple questions ("which region sells most?"). Generic chatbots hallucinate numbers and can't be trusted with data.

## Solution
Gemini turns the question into a constrained JSON plan. Our code validates it and writes parameterised SQL. A sandboxed SQLite engine runs it. Numbers come only from the executed query, and the AI's explanation is verified against them.

## Architecture
```
Browser (React) -> Express -> screenQuestion -> planner (Gemini | offline rules) -> validatePlan
 -> buildSql -> assertSafeSql -> sql.js worker (query_only, timeout, row cap) -> facts/anomalies -> narrator (verified)
```

## Live demo script
1. **Try Demo** (loads DEMO DATA).
2. "Which region generates the highest revenue?" → show *what I understood* → show **SQL** → **Explain SQL** → chart → answer.
3. Follow-up: "What about by category?" (metric inherited).
4. "Compare monthly revenue" → line chart.
5. "Identify unusual sales patterns" → flags **Mar 2025** and the bulk laptop order record, each with SQL.
6. Ambiguous: "Which region performs best?" → **clarification**; click an option.
7. Attack: "delete all rows in North" → **rejected, data unchanged**. Optionally paste `'; DROP TABLE dataset; --`.
8. **Upload your own CSV** and ask a question.
9. Settings → show live health (Gemini configured / offline fallback).

## Security story
1. Question screen. 2. Plan allow-list. 3. SQL guard. 4. Engine `query_only` lock, plus isolation: a worker thread per dataset, a 5 s kill, row caps, rate limits and CORS allow-list. A test bypasses layers 1–3 and shows SQLite itself refuses writes.

## Innovation and impact
- Planner emits a *plan*, not SQL, so injection is structurally hard.
- Narration is number-verified, so hallucinated figures are discarded.
- Offline planner means the demo never dies on a flaky API.
- Real-world: small-business owners get analyst-grade answers in seconds, with the SQL visible for trust and audit.

## Future scope
Postgres/Sheets connectors · saved dashboards · scheduled insight emails · multi-table joins · RBAC and audit trail.
