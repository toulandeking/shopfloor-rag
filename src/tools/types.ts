export type ToolName = "lookup_defect_code" | "lookup_repair_records";

export interface ToolSource {
  sourceId: string;
  fields: Record<string, string | number>;
}

export interface ToolCallTrace {
  name: ToolName;
  arguments: Record<string, unknown>;
  result: unknown;
  sources: ToolSource[];
  durationMs: number;
  error?: string;
}

export interface ToolRoutingResult {
  toolCalls: ToolCallTrace[];
  retrievalDocId?: string;
}
