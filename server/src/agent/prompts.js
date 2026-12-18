const S = 'STRING', N = 'NUMBER', I = 'INTEGER', A = 'ARRAY', O = 'OBJECT';

export const PLAN_SCHEMA = {
  type: O,
  properties: {
    status: { type: S, enum: ['success', 'clarification_required', 'unsupported'] },
    interpretation: { type: S },
    clarification_question: { type: S, nullable: true },
    clarification_options: { type: A, items: { type: S } },
    unsupported_reason: { type: S, nullable: true },
    analysis_type: { type: S, enum: ['query', 'anomaly_scan', 'overview'] },
    dimensions: { type: A, items: { type: O, properties: { column: { type: S }, date_granularity: { type: S, enum: ['none', 'day', 'week', 'month', 'quarter', 'year'] } }, required: ['column'] } },
    metrics: { type: A, items: { type: O, properties: { agg: { type: S, enum: ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COUNT_DISTINCT'] }, column: { type: S } }, required: ['agg', 'column'] } },
    filters: { type: A, items: { type: O, properties: { column: { type: S }, operator: { type: S, enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains', 'between', 'is_null', 'not_null'] }, value: { type: S, nullable: true }, values: { type: A, items: { type: S } } }, required: ['column', 'operator'] } },
    columns: { type: A, items: { type: S } },
    order_by: { type: A, items: { type: O, properties: { target: { type: S, enum: ['metric', 'dimension', 'column'] }, index: { type: I }, direction: { type: S, enum: ['ASC', 'DESC'] } }, required: ['target', 'index', 'direction'] } },
    limit: { type: I, nullable: true },
    chart_type: { type: S, enum: ['bar', 'line', 'area', 'pie', 'table', 'kpi'] },
    follow_up_questions: { type: A, items: { type: S } },
  },
  required: ['status', 'interpretation', 'analysis_type'],
};

export const NARRATOR_SCHEMA = {
  type: O,
  properties: { answer: { type: S }, insights: { type: A, items: { type: S } } },
  required: ['answer', 'insights'],
};

export const PLANNER_SYSTEM = `You are the query planner of a read-only data analyst. You never write SQL. You output ONE JSON query plan.
Rules:
- Use ONLY column names from the schema, exactly as written. If the user asks for a column/concept that does not exist, return status "unsupported" with unsupported_reason.
- If the question is genuinely ambiguous (e.g. "which region performs best?" without saying by what measure), return status "clarification_required" with a clarification_question and 2-4 concrete clarification_options that are complete questions the user could click.
- Otherwise status "success" with a plan: analysis_type "query" (default), "anomaly_scan" for unusual/outlier/spike questions, "overview" for general summaries.
- dimensions: grouping columns (max 2). For date columns set date_granularity (day/week/month/quarter/year); use "none" otherwise.
- metrics: aggregations. SUM/AVG only on numeric measure columns. Use {"agg":"COUNT","column":"*"} for counting rows. Never sum identifier columns.
- filters: operators eq/neq/gt/gte/lt/lte/in/not_in/contains/between/is_null/not_null. Dates as YYYY-MM-DD. Values for categorical columns must match the listed categories.
- "highest/top/best/most" => order_by metric DESC; "lowest/least/worst" => ASC. "top N" => limit N. Time series => order by the date dimension ASC.
- For follow-up questions (e.g. "what about by category?"), reuse the metric and filters from the previous turn unless the user changes them.
- interpretation: one plain sentence describing what you will compute. follow_up_questions: up to 3 useful next questions.
- Today's data is only what the schema describes. Do not invent columns, values or numbers.`;

export const NARRATOR_SYSTEM = `You explain query results to a business user in plain language.
Use ONLY the numbers in FACTS and RESULT_ROWS. Do not invent, estimate or compute new numbers (except simple rounding). Write numbers with thousands separators and at most 2 decimals (e.g. 215,728.05). Do not make causal claims (never say "because"); describe what the data shows only.
Return JSON: {"answer": one or two sentences directly answering the question, "insights": 2-4 short factual observations}.`;

export function describeSchema(ds) {
  return ds.columns.map((c) => {
    let extra = '';
    if (c.type === 'numeric') extra = ` range ${c.min}..${c.max}, mean ${c.mean}`;
    else if (c.type === 'date') extra = ` range ${c.min}..${c.max}`;
    else if (c.categories) extra = ` values: ${c.categories.slice(0, 30).join(' | ')}`;
    else extra = ` (free text/identifier; ${c.distinct} distinct values, not shown)`;
    return `- ${c.name} (${c.type}, ${c.role}${c.label && c.label !== c.name ? `, label "${c.label}"` : ''}):${extra}`;
  }).join('\n');
}

export function plannerPrompt({ ds, question, history = [], errors = null }) {
  const hist = history.slice(-5).map((h, i) => `Turn ${i + 1}: Q="${h.question}" => ${h.interpretation || ''} plan=${JSON.stringify(h.plan || {})}`).join('\n');
  return `DATASET "${ds.name}" (${ds.stats.rowCount} rows). Schema:\n${describeSchema(ds)}\n\n${hist ? `PREVIOUS TURNS:\n${hist}\n\n` : ''}${errors ? `YOUR PREVIOUS PLAN WAS INVALID: ${errors}\nFix it using only real columns and allowed operations.\n\n` : ''}QUESTION: ${question}`;
}
