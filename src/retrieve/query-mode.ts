export type QueryMode = "current" | "history";

const HISTORY_PATTERNS: readonly RegExp[] = [
  /旧版/,
  /旧版本/,
  /归档/,
  /\barchived\b/i,
  /作废/,
  /失效/,
  /历史/,
  /之前/,
  /以前/,
  /变更/,
  /更改/,
  /差异/,
  /对比/,
  /相比/,
  /上一版/,
  /v1\.1/i,
];

/**
 * M2 uses a deterministic heuristic instead of an LLM query planner.
 * Current-version questions must stay on active documents; explicit
 * history/version questions may include archived documents.
 */
export function detectQueryMode(question: string): QueryMode {
  return HISTORY_PATTERNS.some((pattern) => pattern.test(question))
    ? "history"
    : "current";
}
