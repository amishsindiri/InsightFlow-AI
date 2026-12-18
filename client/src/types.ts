// Mirrors the API contract (server/README). Single shared contract file.
export type ColType = 'numeric' | 'date' | 'categorical' | 'text';
export type ColRole = 'measure' | 'dimension' | 'time' | 'identifier' | 'attribute';
export interface ColumnInfo {
  name: string; label: string; type: ColType; role: ColRole; missing: number; missingPct: number; distinct: number;
  sample: (string | number)[]; min?: number | string; max?: number | string; mean?: number; topValues: { value: string | number; count: number }[];
}
export interface DatasetInfo {
  datasetId: string; name: string; isDemo: boolean; source: string; createdAt: string;
  stats: { rowCount: number; columnCount: number; duplicateRows: number; malformedRowsSkipped: number; missingCells: number; totalCells: number };
  warnings: string[]; columns: ColumnInfo[];
}
export interface DatasetResponse { dataset: DatasetInfo; suggestions: string[] }
export interface PreviewResponse { columns: string[]; rows: Record<string, string | number | null>[]; total: number }
export interface Health {
  status: string; version: string; gemini: { configured: boolean; model: string }; offlineFallback: boolean; supabase: { configured: boolean };
  limits: { maxFileMb: number; maxRows: number; maxColumns: number; maxResultRows: number; queryTimeoutMs: number }; demoDatasetId: string;
}
export type Cell = string | number | null;
export interface PlannerInfo { engine: 'gemini' | 'offline'; model: string | null; notice: string | null }
export interface Plan { analysis_type: string; dimensions: { column: string; granularity: string | null; alias: string }[]; metrics: { agg: string; column: string; alias: string }[]; [k: string]: unknown }
export interface QueryInfo { title: string; sql: string; explanation_steps: string[]; ms: number }
export interface ChartSpec { type: 'bar' | 'line' | 'area' | 'pie' | 'table' | 'kpi'; x: string | null; y: string[]; series?: string; title: string; xLabel: string; yLabel: string; highlight?: string[] }
export interface Kpi { label: string; value: string | number; format?: 'number' | 'percent' | 'text' }
export interface ResultData { columns: string[]; rows: Cell[][]; rowCount: number; truncated: boolean }
export interface SuccessResponse {
  status: 'success'; question: string; interpretation: string; planner: PlannerInfo; plan: Plan; queries: QueryInfo[]; result: ResultData; chart: ChartSpec;
  kpis: Kpi[]; answer: string; insights: string[]; evidence: string[]; limitations: string[]; follow_up_questions: string[];
  secondary: { title: string; columns: string[]; rows: Cell[][]; sql: string }[]; narrator: 'gemini' | 'deterministic'; warnings: string[]; dataset: { name: string; isDemo: boolean };
}
export interface ClarificationResponse { status: 'clarification_required'; question: string; interpretation: string; clarification_question: string; clarification_options: string[]; planner: PlannerInfo }
export interface UnsupportedResponse { status: 'unsupported'; question: string; message: string; planner: PlannerInfo }
export interface RejectedResponse { status: 'rejected'; question: string; code: 'read_only' | 'sql_injection_blocked'; message: string }
export type AskResponse = SuccessResponse | ClarificationResponse | UnsupportedResponse | RejectedResponse;
export interface HistoryTurn { question: string; interpretation?: string; plan?: Plan }
export interface ChatTurn { id: string; question: string; response?: AskResponse; error?: string; loading?: boolean }
export interface HistoryEntry { id: string; question: string; status: AskResponse['status']; at: number; datasetId: string; datasetName: string; sql?: string; response: AskResponse }
