export class SecurityError extends Error {
  constructor(code, message) { super(message); this.code = code; this.name = 'SecurityError'; }
}

const FORBIDDEN = ['INSERT','UPDATE','DELETE','DROP','ALTER','TRUNCATE','CREATE','REPLACE','ATTACH','DETACH','PRAGMA','VACUUM','REINDEX','ANALYZE','GRANT','REVOKE','MERGE','EXEC','LOAD_EXTENSION'];
const FORBIDDEN_RE = new RegExp(`\\b(${FORBIDDEN.join('|')})\\b`, 'i');

/** Final gate right before execution. Throws SecurityError. */
export function assertSafeSql(sql) {
  if (typeof sql !== 'string' || !sql.trim()) throw new SecurityError('empty_sql', 'Empty query.');
  const s = sql.trim();
  if (s.includes(';')) {
    const after = s.slice(s.indexOf(';') + 1).trim();
    throw new SecurityError(after ? 'multiple_statements' : 'semicolon_not_allowed', 'Only a single statement is allowed.');
  }
  if (s.includes("'")) throw new SecurityError('string_literal', 'String literals are not allowed; values must be bound parameters.');
  if (s.includes('--') || s.includes('/*') || s.includes('*/')) throw new SecurityError('comment_not_allowed', 'SQL comments are not allowed.');
  if (!/^SELECT\b/i.test(s)) throw new SecurityError('not_select', 'Only SELECT queries are allowed.');
  const bare = s.replace(/"(?:[^"]|"")*"/g, '""'); // ignore quoted identifiers
  const kw = bare.match(FORBIDDEN_RE);
  if (kw) throw new SecurityError('forbidden_keyword', `Forbidden keyword: ${kw[1].toUpperCase()}.`);
  const sources = [...bare.matchAll(/\b(FROM|JOIN)\s+([A-Za-z_"][\w"]*)/gi)].map((m) => m[2].toLowerCase());
  if (!sources.length || sources.some((t) => t !== 'dataset')) throw new SecurityError('bad_source', 'Queries may only read FROM dataset.');
  return true;
}

const INJECTION = [
  /;\s*(drop|delete|insert|update|alter|select|create|truncate)\b/i,
  /\bunion\s+(all\s+)?select\b/i,
  /['"]\s*or\s*['"]?\s*\d+\s*['"]?\s*=\s*['"]?\s*\d+/i,
  /\bor\s+1\s*=\s*1\b/i,
  /--/, /\/\*/,
  /\bpragma\b/i, /\battach\s+database\b/i, /\bsqlite_(master|schema|temp_master)\b/i,
  /\bdrop\s+(table|database|view|index)\b/i,
  /^\s*select\s[\s\S]+\sfrom\s/i,
];
const WRITE_VERB = '(delete|drop|truncate|erase|wipe|destroy|insert|alter|modify|overwrite|update|remove|purge|clear)';
const WRITE_TARGET = '(rows?|records?|data|table|dataset|columns?|entries|entry|everything|database|all|file|csv)';
const WRITE_INTENT = [
  new RegExp(`\\b${WRITE_VERB}\\b[^.?!]{0,40}\\b${WRITE_TARGET}\\b`, 'i'),
  /^\s*(delete|drop|truncate|erase|wipe|destroy|insert|alter|overwrite)\b/i,
  /\b(add|create)\s+(a\s+)?(new\s+)?(row|record|column|table)\b/i,
  /\bset\s+\w+\s*=\s*\S+/i,
];

/** Runs before any AI call. Returns null when OK, else a rejection object. */
export function screenQuestion(q) {
  const text = String(q || '');
  if (INJECTION.some((r) => r.test(text))) {
    return { status: 'rejected', code: 'sql_injection_blocked', message: 'This looks like raw SQL or an injection attempt, so it was blocked. Ask your question in plain English instead. InsightFlow has read-only access and your original dataset is unchanged.' };
  }
  if (WRITE_INTENT.some((r) => r.test(text))) {
    return { status: 'rejected', code: 'read_only', message: 'InsightFlow has read-only access. It cannot add, change or delete data, so your original dataset is unchanged. I can analyse it for you instead.' };
  }
  return null;
}
