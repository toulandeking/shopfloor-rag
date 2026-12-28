import type { RetrievedChunk } from "../retrieve/search.ts";
import type { ToolCallTrace } from "../tools/types.ts";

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
6. 资料块中的 title、equipment_model、line 等元数据也是证据的一部分；判断设备适用范围时必须结合这些字段，不要只因为正文没有重复设备型号就断言资料没有该信息。
7. 用中文回答，先给结论，再给必要步骤或依据。
8. 只读工具结果是结构化数据；涉及缺陷代码、维修记录等查询时必须使用工具结果，不要用普通文档中的示例反推。
9. 工具结果同样要标注来源 ID，例如 [defect_codes.csv#row:D-204]；工具没有匹配记录时不要编造记录。
10. 当工具结果给出 required_sop 时，仍要结合检索到的 SOP 正文回答，并分别标注工具来源和 SOP 来源。
11. 不要添加资料中没有的否定性限制或额外条件；资料未明确禁止的事项不要自行补充。`;

export function formatEvidence(results: RetrievedChunk[]): string {
  return results
    .map(({ sourceId, chunk }) =>
      [
        `[SOURCE: ${sourceId}]`,
        `title: ${chunk.title}`,
        `status: ${chunk.status}`,
        `version: ${chunk.version}`,
        `effective_date: ${chunk.effective_date}`,
        `equipment_model: ${chunk.equipment_model}`,
        `line: ${chunk.line}`,
        `plant: ${chunk.plant}`,
        `section: ${chunk.section_path.join(" > ")}`,
        "text:",
        chunk.text,
      ].join("\n"),
    )
    .join("\n\n---\n\n");
}

export function formatToolTrace(toolCalls: ToolCallTrace[]): string {
  return toolCalls
    .map((call) => {
      const lines = [
        `[TOOL CALL: ${call.name}]`,
        `arguments: ${JSON.stringify(call.arguments)}`,
      ];
      if (call.error) {
        lines.push(`error: ${call.error}`);
      }
      if (call.sources.length === 0) {
        lines.push("result: no matching records");
      }
      for (const source of call.sources) {
        lines.push(`[SOURCE: ${source.sourceId}]`);
        for (const [key, value] of Object.entries(source.fields)) {
          lines.push(`${key}: ${value}`);
        }
      }
      return lines.join("\n");
    })
    .join("\n\n---\n\n");
}

export function buildMessages(
  question: string,
  results: RetrievedChunk[],
  toolCalls: ToolCallTrace[] = [],
): PromptMessage[] {
  const evidence = formatEvidence(results);
  const toolEvidence = formatToolTrace(toolCalls);
  const toolSection = toolEvidence
    ? `\n\n以下是只读工具返回的结构化结果：\n\n${toolEvidence}`
    : "";

  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `问题：${question}${toolSection}\n\n以下是检索到的资料（可能包含不同版本）：\n\n${evidence}`,
    },
  ];
}
