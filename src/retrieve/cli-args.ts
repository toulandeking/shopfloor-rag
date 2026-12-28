import type { QueryMode } from "./query-mode.ts";

export interface ParsedQuestionArgs {
  question: string;
  mode?: QueryMode;
}

function parseMode(value: string | undefined): QueryMode {
  if (value === "current" || value === "history") return value;
  throw new Error(`Invalid retrieval mode "${value ?? ""}" (expected current or history)`);
}

export function parseQuestionArgs(args: string[]): ParsedQuestionArgs {
  const questionParts: string[] = [];
  let mode: QueryMode | undefined;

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

    questionParts.push(arg);
  }

  return {
    question: questionParts.join(" ").trim(),
    mode,
  };
}
