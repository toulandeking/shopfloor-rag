import { retrieveTopK, type RetrievalOptions, type RetrievalRun } from "../retrieve/search.ts";
import { runToolsForQuestion } from "../tools/router.ts";
import type { ToolCallTrace, ToolSource } from "../tools/types.ts";

export interface PrepareQuestionOptions extends RetrievalOptions {
  tools?: boolean;
}

export interface PreparedQuestion {
  retrieval: RetrievalRun;
  toolCalls: ToolCallTrace[];
  toolSources: ToolSource[];
}

export async function prepareQuestion(
  question: string,
  options: PrepareQuestionOptions = {},
): Promise<PreparedQuestion> {
  const { tools = true, ...retrievalOptions } = options;
  const routing = tools
    ? await runToolsForQuestion(question)
    : { toolCalls: [], retrievalDocId: undefined };
  const docId = routing.retrievalDocId ?? retrievalOptions.docId;

  const retrieval = await retrieveTopK(question, {
    ...retrievalOptions,
    ...(docId ? { docId } : {}),
  });

  return {
    retrieval,
    toolCalls: routing.toolCalls,
    toolSources: routing.toolCalls.flatMap((call) => call.sources),
  };
}
