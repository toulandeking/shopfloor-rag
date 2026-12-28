import type { QueryMode } from "./query-mode.ts";
import type { RetrievalStrategy } from "./search.ts";

export interface ParsedQuestionArgs {
  question: string;
  mode?: QueryMode;
  strategy?: RetrievalStrategy;
}

function parseMode(value: string | undefined): QueryMode {
  if (value === "current" || value === "history") return value;
  throw new Error(`Invalid retrieval mode "${value ?? ""}" (expected current or history)`);
}

export function parseRetrievalStrategy(
  value: string | undefined,
): RetrievalStrategy {
  if (value === "vector" || value === "bm25" || value === "hybrid") {
    return value;
  }
  throw new Error(
    `Invalid retrieval strategy "${value ?? ""}" (expected vector, bm25 or hybrid)`,
  );
}

export function parseQuestionArgs(args: string[]): ParsedQuestionArgs {
  const questionParts: string[] = [];
  let mode: QueryMode | undefined;
  let strategy: RetrievalStrategy | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--mode") {
      mode = parseMode(args[index + 1]);
      index += 1;
      continue;
    }

    if (arg.startsWith("--mode=")) {
      mode = parseMode(arg.slice("--mode=".length));
      continue;
    }

    if (arg === "--strategy") {
      strategy = parseRetrievalStrategy(args[index + 1]);
      index += 1;
      continue;
    }

    if (arg.startsWith("--strategy=")) {
      strategy = parseRetrievalStrategy(arg.slice("--strategy=".length));
      continue;
    }

    questionParts.push(arg);
  }

  return {
    question: questionParts.join(" ").trim(),
    ...(mode ? { mode } : {}),
    ...(strategy ? { strategy } : {}),
  };
}
