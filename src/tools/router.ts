import { defectCodeSource, lookupDefectCode } from "./defect-codes.ts";
import {
  lookupRepairRecords,
  repairRecordSource,
  type RepairRecordFilters,
} from "./repair-records.ts";
import type {
  ToolCallTrace,
  ToolRoutingResult,
} from "./types.ts";

function extractDefectCode(question: string): string | undefined {
  return question.match(/\bD-\d{3}\b/i)?.[0]?.toUpperCase();
}

function extractRepairRecordId(question: string): string | undefined {
  return question.match(/\bR-\d{8}-\d{2}\b/i)?.[0]?.toUpperCase();
}

function asksDefectCodeLookup(question: string, code: string): boolean {
  if (!new RegExp(`\\b${code}\\b`, "i").test(question)) return false;
  return (
    /缺陷代码|缺陷码|defect\s*code/i.test(question) ||
    /(?:对应|哪一份|哪个|处理)\s*SOP/i.test(question)
  );
}

function asksRepairRecordLookup(question: string): boolean {
  return (
    /维修记录|维修台账|repair\s+records?/i.test(question) ||
    extractRepairRecordId(question) !== undefined
  );
}

function extractRepairFilters(question: string): RepairRecordFilters {
  const equipmentId = question.match(/\bSMT-[A-Z]\d{3}\b/i)?.[0]?.toUpperCase();
  const line = question.match(/\bSMT-\d{2}\b/i)?.[0]?.toUpperCase();
  const alarmCode = question.match(/\bE-\d{3}\b/i)?.[0]?.toUpperCase();
  const status = /未关闭|待处理|\bopen\b/i.test(question)
    ? "open"
    : /已关闭|\bclosed\b/i.test(question)
      ? "closed"
      : undefined;

  return {
    ...(equipmentId ? { equipmentId } : {}),
    ...(line ? { line } : {}),
    ...(alarmCode ? { alarmCode } : {}),
    ...(status ? { status } : {}),
  };
}

async function timedToolCall(
  call: Omit<ToolCallTrace, "durationMs" | "sources" | "error"> &
    Partial<Pick<ToolCallTrace, "sources" | "error">>,
  execute: () => Promise<Pick<ToolCallTrace, "result" | "sources">>,
): Promise<ToolCallTrace> {
  const startedAt = performance.now();
  try {
    const executed = await execute();
    return {
      name: call.name,
      arguments: call.arguments,
      result: executed.result,
      sources: executed.sources,
      durationMs: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    return {
      name: call.name,
      arguments: call.arguments,
      result: null,
      sources: [],
      durationMs: Math.round(performance.now() - startedAt),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function runToolsForQuestion(
  question: string,
): Promise<ToolRoutingResult> {
  const toolCalls: ToolCallTrace[] = [];
  let retrievalDocId: string | undefined;

  const defectCode = extractDefectCode(question);
  if (defectCode && asksDefectCodeLookup(question, defectCode)) {
    let requiredSop: string | undefined;
    const call = await timedToolCall(
      {
        name: "lookup_defect_code",
        arguments: { code: defectCode },
        result: null,
      },
      async () => {
        const record = await lookupDefectCode(defectCode);
        requiredSop = record?.requiredSop;
        return {
          result: record,
          sources: record ? [defectCodeSource(record)] : [],
        };
      },
    );
    toolCalls.push(call);
    if (requiredSop) {
      retrievalDocId = requiredSop;
    }
  }

  if (asksRepairRecordLookup(question)) {
    const recordId = extractRepairRecordId(question);
    const filters: RepairRecordFilters = recordId
      ? { recordId }
      : extractRepairFilters(question);

    toolCalls.push(
      await timedToolCall(
        {
          name: "lookup_repair_records",
          arguments: { ...filters },
          result: [],
        },
        async () => {
          const records = await lookupRepairRecords(filters);
          return {
            result: records,
            sources: records.map(repairRecordSource),
          };
        },
      ),
    );
  }

  return {
    toolCalls,
    ...(retrievalDocId ? { retrievalDocId } : {}),
  };
}
