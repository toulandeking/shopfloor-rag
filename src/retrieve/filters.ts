import type { Schemas } from "@qdrant/js-client-rest";
import type { QueryMode } from "./query-mode.ts";

export const DEFAULT_AS_OF = "2026-12-25";

export interface FilterOptions {
  mode: QueryMode;
  asOf?: string;
  equipmentModel?: string;
  line?: string;
  plant?: string;
}

export interface QueryEntityFilters {
  equipmentModel?: string;
  line?: string;
}

export function parseAsOfTimestamp(asOf: string): number {
  const value = /^\d{4}-\d{2}-\d{2}$/.test(asOf)
    ? `${asOf}T23:59:59.999Z`
    : asOf;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    throw new Error(`Invalid as-of date: ${asOf}`);
  }
  return timestamp;
}

export function extractQueryFilters(question: string): QueryEntityFilters {
  const equipmentModel = question.match(/\bSMT-[A-Z]\d+\b/i)?.[0];
  const line = question.match(/\bSMT-\d{2}\b/i)?.[0];

  return {
    ...(equipmentModel ? { equipmentModel: equipmentModel.toUpperCase() } : {}),
    ...(line ? { line: line.toUpperCase() } : {}),
  };
}

export function buildQdrantFilter(options: FilterOptions): Schemas["Filter"] {
  const must: Schemas["Condition"][] = [];

  if (options.mode === "current") {
    must.push({ key: "status", match: { value: "active" } });
    must.push({
      key: "effective_ts",
      range: { lte: parseAsOfTimestamp(options.asOf ?? DEFAULT_AS_OF) },
    });
  }

  if (options.equipmentModel) {
    must.push({
      key: "equipment_model",
      match: { value: options.equipmentModel },
    });
  }
  if (options.line) {
    must.push({ key: "line", match: { value: options.line } });
  }
  if (options.plant) {
    must.push({ key: "plant", match: { value: options.plant } });
  }

  return { must };
}
