import "dotenv/config";
import { prepareQuestion } from "../answer/prepare-question.ts";
import { parseQuestionArgs } from "../retrieve/cli-args.ts";
import { validateCitations } from "./citations.ts";
import { assertDeepSeekConfigured, generateAnswer } from "./deepseek.ts";

async function main(): Promise<void> {
  const { question, mode, strategy, tokenizer } = parseQuestionArgs(
    process.argv.slice(2),
  );

  if (!question) {
    console.error(
      'Usage: npm run ask -- [--mode current|history] [--strategy vector|bm25|hybrid|hybrid-rerank] [--tokenizer bigram|jieba] "你的问题"',
    );
    process.exitCode = 1;
    return;
  }

  assertDeepSeekConfigured();

  const startedAt = performance.now();
  const prepared = await prepareQuestion(question, {
    mode,
    strategy,
    tokenizer,
  });
  const retrieval = prepared.retrieval;
  const retrievalElapsed = Math.round(performance.now() - startedAt);

  console.log(`question: ${question}`);
  console.log(`model: ${retrieval.model}`);
  console.log(`collection: ${retrieval.collection}`);
  console.log(`mode: ${retrieval.mode}`);
  console.log(`strategy: ${retrieval.strategy}`);
  console.log(`tokenizer: ${retrieval.tokenizer}`);
  console.log(`chunks: ${retrieval.chunkCount}`);
  console.log(`topK: ${retrieval.topK}`);
  if (retrieval.rerankModel) {
    console.log(
      `rerank_model: ${retrieval.rerankModel} rerank_ms=${Math.round(retrieval.rerankMs ?? 0)} model_load_ms=${Math.round(retrieval.rerankModelLoadMs ?? 0)}`,
    );
  }
  console.log(`filter: ${JSON.stringify(retrieval.filter)}`);
  if (prepared.toolCalls.length > 0) {
    console.log("tool_calls:");
    for (const call of prepared.toolCalls) {
      console.log(
        `- ${call.name} ${JSON.stringify(call.arguments)} sources=${call.sources.map((source) => source.sourceId).join(",") || "none"} duration_ms=${call.durationMs}${call.error ? ` error=${call.error}` : ""}`,
      );
    }
  } else {
    console.log("tool_calls: none");
  }
  console.log("");

  const generationStartedAt = performance.now();
  const result = await generateAnswer(
    question,
    retrieval.results,
    prepared.toolCalls,
  );
  const generationElapsed = Math.round(performance.now() - generationStartedAt);

  console.log("answer:");
  console.log(result.answer);
  console.log("");

  console.log("sources:");
  for (let index = 0; index < retrieval.results.length; index += 1) {
    const { chunk, score, sourceId, preRerankRank } =
      retrieval.results[index];
    console.log(
      `${index + 1}. [${sourceId}] score=${score.toFixed(4)}${preRerankRank ? ` preRerankRank=${preRerankRank}` : ""} status=${chunk.status} section=${chunk.section_path.join(" > ")}`,
    );
  }

  for (const source of prepared.toolSources) {
    console.log(`- [${source.sourceId}] ${JSON.stringify(source.fields)}`);
  }

  const citationValidation = validateCitations(result.answer, [
    ...retrieval.results,
    ...prepared.toolSources,
  ]);

  console.log("");
  console.log(`retrieval: ${retrievalElapsed}ms`);
  console.log(`generation: ${generationElapsed}ms`);
  console.log(`generation_model: ${result.model}`);
  console.log(
    `citation_validation: valid=${citationValidation.valid} cited=${citationValidation.citedSourceIds.join(",") || "none"} invalid=${citationValidation.invalidCitations.join(",") || "none"}`,
  );
  if (result.usage) {
    console.log(
      `tokens: prompt=${result.usage.promptTokens ?? "?"} completion=${result.usage.completionTokens ?? "?"} total=${result.usage.totalTokens ?? "?"}`,
    );
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
