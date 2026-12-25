import type { RetrievedChunk } from "../retrieve/search.ts";

export type PromptMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string };

export const SYSTEM_PROMPT = `你是一个制造现场设备与质量 SOP 的证据助手。

规则：
1. 只能使用用户提供的资料块中的信息，不要使用资料之外的常识补全。
2. 每个事实性结论后面用方括号标注来源 ID，例如 [SOP-EQ-001@v1.2#4.3]。
3. 如果资料不足以回答问题，请明确回答“资料不足，无法回答”，不要猜测。
4. 如果多个来源给出冲突信息，请指出冲突，并分别引用来源。
5. 不要输出资料中没有的数值、参数、代码或升级对象。
6. 用中文回答，先给结论，再给必要步骤或依据。`;

export function formatEvidence(results: RetrievedChunk[]): string {
  return results
    .map(({ sourceId, chunk }) =>
      [
        `[SOURCE: ${sourceId}]`,
        `status: ${chunk.status}`,
        `version: ${chunk.version}`,
        `section: ${chunk.section_path.join(" > ")}`,
        "text:",
        chunk.text,
      ].join("\n"),
    )
    .join("\n\n---\n\n");
}

export function buildMessages(
  question: string,
  results: RetrievedChunk[],
): PromptMessage[] {
  const evidence = formatEvidence(results);
  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `问题：${question}\n\n以下是检索到的资料（可能包含不同版本）：\n\n${evidence}`,
    },
  ];
}
