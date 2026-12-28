import "dotenv/config";
import OpenAI from "openai";
import type { RetrievedChunk } from "../retrieve/search.ts";
import type { ToolCallTrace } from "../tools/types.ts";
import { buildMessages } from "./prompt.ts";

export interface GenerationResult {
  answer: string;
  model: string;
  guarded?: boolean;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export function assertDeepSeekConfigured(): void {
  if (!process.env.DEEPSEEK_API_KEY?.trim()) {
    throw new Error(
      "缺少 DEEPSEEK_API_KEY。请在项目根目录 .env 中设置 DEEPSEEK_API_KEY，或使用环境变量。",
    );
  }
}

export async function generateAnswer(
  question: string,
  sources: RetrievedChunk[],
  toolCalls: ToolCallTrace[] = [],
): Promise<GenerationResult> {
  const hasEvidence =
    sources.length > 0 || toolCalls.some((call) => call.sources.length > 0);
  if (!hasEvidence) {
    return {
      answer: "资料不足，无法回答。",
      model: "evidence-guard",
      guarded: true,
    };
  }

  assertDeepSeekConfigured();

  const client = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY!.trim(),
    baseURL:
      process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com",
  });

  const configuredModel = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
  const response = await client.chat.completions.create({
    model: configuredModel,
    messages: buildMessages(question, sources, toolCalls),
    temperature: 0,
  });

  const answer = response.choices[0]?.message?.content?.trim();
  if (!answer) {
    throw new Error("DeepSeek returned an empty response");
  }

  return {
    answer,
    model: response.model ?? configuredModel,
    usage: response.usage
      ? {
          promptTokens: response.usage.prompt_tokens,
          completionTokens: response.usage.completion_tokens,
          totalTokens: response.usage.total_tokens,
        }
      : undefined,
  };
}
