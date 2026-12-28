import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { prepareQuestion } from "../answer/prepare-question.ts";
import { validateCitations, isRefusalAnswer } from "../generate/citations.ts";
import type { CitationValidation } from "../generate/citations.ts";
import { assertDeepSeekConfigured, generateAnswer } from "../generate/deepseek.ts";
import {
  parseRetrievalStrategy,
  parseTokenizer,
  parseTopK,
} from "../retrieve/cli-args.ts";
import type { RetrievalRun } from "../retrieve/search.ts";
import type { ToolCallTrace } from "../tools/types.ts";
import { retrievalHitAtK } from "./metrics.ts";

interface Question {
  id: string;
  question: string;
  type: string;
  expected_docs: string[];
  expected_sections: string[];
  answer_points: string[];
  should_answer: boolean;
  requires_tool: boolean;
  tool_name: string | null;
  split: "dev" | "holdout";
  difficulty: string;
  notes: string;
}

interface BaselineResult {
  id: string;
  question: string;
  type: string;
  expected_docs: string[];
  expected_sections: string[];
  answer_points: string[];
  should_answer: boolean;
  requires_tool: boolean;
  tool_name: string | null;
  difficulty: string;
  mode: "full" | "retrieval-only";
  queryMode: RetrievalRun["mode"];
  strategy: RetrievalRun["strategy"];
  tokenizer: string;
  candidateK: number;
  topK: number;
  vectorCandidateCount: number;
  bm25CandidateCount: number;
  collection: string;
  retrievalFilter: RetrievalRun["filter"];
  rerankModel?: string;
  rerankMs?: number;
  rerankModelLoadMs?: number;
  retrieved: Array<{
    sourceId: string;
    chunkId: string;
    score: number;
    status: string;
    docKey: string;
    sectionRef: string;
    vectorRank?: number;
    bm25Rank?: number;
    rerankScore?: number;
    preRerankRank?: number;
    preRerankScore?: number;
  }>;
  retrievalHitAt5: boolean | null;
  retrievalHitAt6: boolean | null;
  toolCalls: ToolCallTrace[];
  toolCompliance: boolean | null;
  answer: string | null;
  citedSourceIds: string[];
  citationValidation: CitationValidation | null;
  answerRefusal: boolean | null;
  citedExpectedSections: string[];
  missingExpectedSections: string[];
  generationError?: string;
  generationModel?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  retrievalMs: number;
  generationMs: number | null;
  generatedAt: string;
}

const retrievalOnly = process.argv.includes("--retrieval-only");
const tools = !process.argv.includes("--no-tools");
const splitIndex = process.argv.indexOf("--split");
const split = splitIndex === -1 ? "dev" : process.argv[splitIndex + 1];
if (split !== "dev" && split !== "holdout" && split !== "all") {
  throw new Error(
    `Invalid --split value "${split ?? ""}" (expected dev, holdout or all)`,
  );
}
const tagIndex = process.argv.indexOf("--tag");
const resultTag = tagIndex === -1 ? "m5" : process.argv[tagIndex + 1];
const strategyIndex = process.argv.indexOf("--strategy");
const strategy =
  strategyIndex === -1
    ? "hybrid-rerank"
    : parseRetrievalStrategy(process.argv[strategyIndex + 1]);
const tokenizerIndex = process.argv.indexOf("--tokenizer");
const tokenizer =
  tokenizerIndex === -1
    ? "jieba"
    : parseTokenizer(process.argv[tokenizerIndex + 1]);
const topKIndex = process.argv.indexOf("--top-k");
const topK =
  topKIndex === -1
    ? strategy === "hybrid-rerank"
      ? 6
      : 5
    : parseTopK(process.argv[topKIndex + 1]);

if (!resultTag || !/^[a-z0-9_-]+$/i.test(resultTag)) {
  throw new Error(`Invalid or missing --tag value: ${resultTag ?? ""}`);
}

if (!retrievalOnly) {
  assertDeepSeekConfigured();
}

const rawQuestions = await readFile(
  path.join(process.cwd(), "eval", "questions.jsonl"),
  "utf8",
);
const questions = rawQuestions
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line) as Question)
  .filter((question) => split === "all" || question.split === split);

const results: BaselineResult[] = [];

for (const question of questions) {
  const retrievalStartedAt = performance.now();
  const prepared = await prepareQuestion(question.question, {
    topK,
    strategy,
    tokenizer,
    tools,
  });
  const retrieval = prepared.retrieval;
  const retrievalMs = Math.round(performance.now() - retrievalStartedAt);
  const toolCalls = prepared.toolCalls;
  const toolSources = prepared.toolSources;

  const retrieved = retrieval.results.map(
    ({
      sourceId,
      score,
      chunk,
      vectorRank,
      bm25Rank,
      rerankScore,
      preRerankRank,
      preRerankScore,
    }) => ({
      sourceId,
      chunkId: chunk.chunk_id,
      score,
      status: chunk.status,
      docKey: chunk.doc_key,
      sectionRef: chunk.section_ref,
      ...(vectorRank ? { vectorRank } : {}),
      ...(bm25Rank ? { bm25Rank } : {}),
      ...(rerankScore === undefined ? {} : { rerankScore }),
      ...(preRerankRank ? { preRerankRank } : {}),
      ...(preRerankScore === undefined ? {} : { preRerankScore }),
    }),
  );

  let answer: string | null = null;
  let citedSourceIds: string[] = [];
  let citationValidation: CitationValidation | null = null;
  let answerRefusal: boolean | null = null;
  let citedExpectedSections: string[] = [];
  let missingExpectedSections: string[] = [];
  let generationError: string | undefined;
  let generationModel: string | undefined;
  let usage: BaselineResult["usage"];
  let generationMs: number | null = null;

  if (!retrievalOnly) {
    const generationStartedAt = performance.now();
    try {
      const generated = await generateAnswer(
        question.question,
        retrieval.results,
        toolCalls,
      );
      answer = generated.answer;
      generationModel = generated.model;
      usage = generated.usage;
      citationValidation = validateCitations(generated.answer, [
        ...retrieval.results,
        ...toolSources,
      ]);
      citedSourceIds = citationValidation.citedSourceIds;
      answerRefusal = isRefusalAnswer(generated.answer);
      citedExpectedSections = question.expected_sections.filter((section) =>
        citationValidation?.citedSourceIds.includes(section),
      );
      missingExpectedSections = question.expected_sections.filter(
        (section) => !citedExpectedSections.includes(section),
      );
    } catch (error) {
      generationError = error instanceof Error ? error.message : String(error);
    }
    generationMs = Math.round(performance.now() - generationStartedAt);
  }

  const expectedToolCall = question.tool_name
    ? toolCalls.find((call) => call.name === question.tool_name)
    : undefined;
  const toolCompliance = question.requires_tool
    ? Boolean(expectedToolCall && expectedToolCall.sources.length > 0)
    : null;

  const result: BaselineResult = {
    id: question.id,
    question: question.question,
    type: question.type,
    expected_docs: question.expected_docs,
    expected_sections: question.expected_sections,
    answer_points: question.answer_points,
    should_answer: question.should_answer,
    requires_tool: question.requires_tool,
    tool_name: question.tool_name,
    difficulty: question.difficulty,
    mode: retrievalOnly ? "retrieval-only" : "full",
    queryMode: retrieval.mode,
    strategy: retrieval.strategy,
    tokenizer: retrieval.tokenizer,
    candidateK: retrieval.candidateK,
    topK: retrieval.topK,
    vectorCandidateCount: retrieval.vectorCandidateCount,
    bm25CandidateCount: retrieval.bm25CandidateCount,
    collection: retrieval.collection,
    retrievalFilter: retrieval.filter,
    ...(retrieval.rerankModel
      ? { rerankModel: retrieval.rerankModel }
      : {}),
    ...(retrieval.rerankMs === undefined
      ? {}
      : { rerankMs: retrieval.rerankMs }),
    ...(retrieval.rerankModelLoadMs === undefined
      ? {}
      : { rerankModelLoadMs: retrieval.rerankModelLoadMs }),
    retrieved,
    retrievalHitAt5:
      retrieval.results.length >= 5
        ? retrievalHitAtK(
            question.expected_sections,
            retrieval.results.slice(0, 5),
          )
        : null,
    retrievalHitAt6:
      retrieval.results.length >= 6
        ? retrievalHitAtK(
            question.expected_sections,
            retrieval.results.slice(0, 6),
          )
        : null,
    toolCalls,
    toolCompliance,
    answer,
    citedSourceIds,
    citationValidation,
    answerRefusal,
    citedExpectedSections,
    missingExpectedSections,
    generationError,
    generationModel,
    usage,
    retrievalMs,
    generationMs,
    generatedAt: new Date().toISOString(),
  };

  results.push(result);
  console.log(
    `${result.id} [${result.type}] mode=${result.queryMode} strategy=${result.strategy} hit@5=${result.retrievalHitAt5 === null ? "n/a" : result.retrievalHitAt5} hit@6=${result.retrievalHitAt6 === null ? "n/a" : result.retrievalHitAt6} tool=${result.toolCompliance === null ? "n/a" : result.toolCompliance} citation=${result.citationValidation === null ? "n/a" : result.citationValidation.valid} generated=${result.answer ? "yes" : "no"}${result.generationError ? ` error=${result.generationError}` : ""}`,
  );
}

const resultsDir = path.join(process.cwd(), "eval", "results");
const splitSuffix =
  split === "dev" ? "-dev" : split === "holdout" ? "-holdout" : "-all";
const outputPath = path.join(
  resultsDir,
  `${resultTag}${splitSuffix}${retrievalOnly ? "-retrieval" : ""}.jsonl`,
);
await mkdir(resultsDir, { recursive: true });
await writeFile(
  outputPath,
  results.map((result) => JSON.stringify(result)).join("\n") + "\n",
  "utf8",
);

const evaluable = results.filter((result) => result.retrievalHitAt5 !== null);
const hits = evaluable.filter((result) => result.retrievalHitAt5 === true);
const evaluable6 = results.filter((result) => result.retrievalHitAt6 !== null);
const hits6 = evaluable6.filter((result) => result.retrievalHitAt6 === true);
const generationErrors = results.filter((result) => result.generationError);
const toolRequired = results.filter((result) => result.toolCompliance !== null);
const toolCompliant = toolRequired.filter((result) => result.toolCompliance === true);
const fullResults = results.filter((result) => result.citationValidation !== null);
const invalidCitations = fullResults.flatMap(
  (result) => result.citationValidation?.invalidCitations ?? [],
);

console.log("");
console.log(`dev questions: ${results.length}`);
console.log(`retrieval hit@5: ${hits.length}/${evaluable.length}`);
console.log(
  `retrieval hit@6: ${evaluable6.length === 0 ? "n/a" : `${hits6.length}/${evaluable6.length}`}`,
);
console.log(
  `tool compliance: ${toolRequired.length === 0 ? "n/a" : `${toolCompliant.length}/${toolRequired.length}`}`,
);
console.log(
  `citation validation: ${fullResults.length === 0 ? "n/a" : `${fullResults.filter((result) => result.citationValidation?.valid).length}/${fullResults.length} valid`}`,
);
console.log(`invalid citations: ${invalidCitations.length}`);
console.log(`generation errors: ${generationErrors.length}`);
console.log(`wrote: ${path.relative(process.cwd(), outputPath)}`);

if (generationErrors.length > 0) {
  process.exitCode = 1;
}
