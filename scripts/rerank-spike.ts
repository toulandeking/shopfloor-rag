import "dotenv/config";
import path from "node:path";
import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  env,
} from "@huggingface/transformers";
import { retrieveTopK } from "../src/retrieve/search.ts";

const RERANKER_MODEL =
  process.env.BGE_RERANKER_MODEL ?? "Xenova/bge-reranker-base";

env.cacheDir = path.join(process.cwd(), "models");
if (process.env.HF_ENDPOINT) {
  env.remoteHost = process.env.HF_ENDPOINT.replace(/\/+$/, "") + "/";
}

const query =
  process.argv.slice(2).join(" ").trim() ||
  "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？";

console.log(`model: ${RERANKER_MODEL}`);
console.log(`query: ${query}`);

const retrievalStartedAt = performance.now();
const retrieval = await retrieveTopK(query, {
  topK: 20,
  strategy: "hybrid",
});
console.log(
  `retrieval: ${retrieval.results.length} candidates in ${Math.round(performance.now() - retrievalStartedAt)}ms`,
);
console.log(`retrieval mode: ${retrieval.mode}`);
console.log(`tokenizer: ${retrieval.tokenizer}`);
console.log("");

const loadStartedAt = performance.now();
const tokenizer = await AutoTokenizer.from_pretrained(RERANKER_MODEL);
const reranker = await AutoModelForSequenceClassification.from_pretrained(
  RERANKER_MODEL,
  { dtype: "q8" },
);
console.log(`model load: ${Math.round(performance.now() - loadStartedAt)}ms`);

const scoreStartedAt = performance.now();
const scored: Array<{
  result: (typeof retrieval.results)[number];
  beforeRank: number;
  logit: number;
}> = [];

for (let index = 0; index < retrieval.results.length; index += 1) {
  const result = retrieval.results[index];
  const passage = [
    result.chunk.title,
    result.chunk.section_path.join(" > "),
    result.chunk.text,
  ].join("\n");

  const inputs = tokenizer(query, {
    text_pair: passage,
    padding: true,
    truncation: true,
    max_length: 512,
  });
  const output = await reranker(inputs);
  const logit = Number(output.logits.data[0]);

  scored.push({ result, beforeRank: index + 1, logit });
}

scored.sort(
  (left, right) =>
    right.logit - left.logit ||
    left.beforeRank - right.beforeRank ||
    left.result.chunk.chunk_id.localeCompare(right.result.chunk.chunk_id),
);

console.log(`rerank: ${scored.length} pairs in ${Math.round(performance.now() - scoreStartedAt)}ms`);
console.log("");
console.log("top-10 after rerank:");
for (let index = 0; index < Math.min(10, scored.length); index += 1) {
  const { result, beforeRank, logit } = scored[index];
  console.log(
    `${index + 1}. logit=${logit.toFixed(4)} before=${beforeRank} ${result.sourceId}`,
  );
}
