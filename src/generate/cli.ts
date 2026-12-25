import "dotenv/config";
import { retrieveTopK } from "../retrieve/search.ts";
import { assertDeepSeekConfigured, generateAnswer } from "./deepseek.ts";

async function main(): Promise<void> {
  const question = process.argv.slice(2).join(" ").trim();

  if (!question) {
    console.error('Usage: npm run ask -- "你的问题"');
    process.exitCode = 1;
    return;
  }

  assertDeepSeekConfigured();

  const startedAt = performance.now();
  const retrieval = await retrieveTopK(question, 5);
  const retrievalElapsed = Math.round(performance.now() - startedAt);

  console.log(`question: ${question}`);
  console.log(`model: ${retrieval.model}`);
  console.log(`chunks: ${retrieval.chunkCount}`);
  console.log("note: M1 baseline; version/status filtering is not implemented yet.");
  console.log("");

  const generationStartedAt = performance.now();
  const result = await generateAnswer(question, retrieval.results);
  const generationElapsed = Math.round(performance.now() - generationStartedAt);

  console.log("answer:");
  console.log(result.answer);
  console.log("");

  console.log("sources:");
  for (let index = 0; index < retrieval.results.length; index += 1) {
    const { chunk, score, sourceId } = retrieval.results[index];
    console.log(
      `${index + 1}. [${sourceId}] score=${score.toFixed(4)} status=${chunk.status} section=${chunk.section_path.join(" > ")}`,
    );
  }

  console.log("");
  console.log(`retrieval: ${retrievalElapsed}ms`);
  console.log(`generation: ${generationElapsed}ms`);
  console.log(`generation_model: ${result.model}`);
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
