import "dotenv/config";
import { prepareQuestion } from "../src/answer/prepare-question.ts";
import { validateCitations } from "../src/generate/citations.ts";
import {
  assertDeepSeekConfigured,
  generateAnswer,
} from "../src/generate/deepseek.ts";

const DEMO_CASES = [
  {
    label: "版本与直接证据",
    question: "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？",
  },
  {
    label: "工具与多跳",
    question:
      "缺陷代码 D-204 对应哪一份处理 SOP？在该 SOP 中，谁负责初步判定、要求在多少分钟内完成？",
  },
  {
    label: "无证据拒答",
    question: "SMT-A301 的制造商总部位于哪个城市？",
  },
];

assertDeepSeekConfigured();

const totalStartedAt = performance.now();
console.log("shopfloor-rag / M6 demo");
console.log("");

for (let index = 0; index < DEMO_CASES.length; index += 1) {
  const demo = DEMO_CASES[index];
  const startedAt = performance.now();
  console.log(`## ${index + 1}. ${demo.label}`);
  console.log(`Q: ${demo.question}`);

  const prepared = await prepareQuestion(demo.question);
  const generation = await generateAnswer(
    demo.question,
    prepared.retrieval.results,
    prepared.toolCalls,
  );
  const validation = validateCitations(generation.answer, [
    ...prepared.retrieval.results,
    ...prepared.toolSources,
  ]);

  console.log(
    `retrieval: ${prepared.retrieval.results.length} sources, mode=${prepared.retrieval.mode}, strategy=${prepared.retrieval.strategy}`,
  );
  console.log(
    `sources: ${prepared.retrieval.results
      .map((result) => result.sourceId)
      .join(" | ")}`,
  );
  console.log(
    `tools: ${prepared.toolCalls.length === 0 ? "none" : prepared.toolCalls.map((call) => `${call.name}(${JSON.stringify(call.arguments)})`).join(" | ")}`,
  );
  if (prepared.toolSources.length > 0) {
    console.log(
      `tool sources: ${prepared.toolSources.map((source) => source.sourceId).join(" | ")}`,
    );
  }
  console.log("A:");
  console.log(generation.answer);
  console.log(
    `citation_validation: valid=${validation.valid} cited=${validation.citedSourceIds.join(",") || "none"} invalid=${validation.invalidCitations.join(",") || "none"}`,
  );
  console.log(`elapsed: ${Math.round(performance.now() - startedAt)}ms`);
  console.log("");
}

console.log(
  `total: ${Math.round(performance.now() - totalStartedAt)}ms`,
);
