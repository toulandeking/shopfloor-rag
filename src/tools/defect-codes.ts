import path from "node:path";
import { readCsvRecords } from "./csv.ts";
import type { ToolSource } from "./types.ts";

export interface DefectCodeRecord {
  code: string;
  category: string;
  severity: string;
  description: string;
  requiredSop: string;
  owner: string;
  responseMinutes: number;
}

let defectsPromise: Promise<Map<string, DefectCodeRecord>> | null = null;

async function loadDefectCodes(): Promise<Map<string, DefectCodeRecord>> {
  if (!defectsPromise) {
    defectsPromise = (async () => {
      const rows = await readCsvRecords(
        path.join(process.cwd(), "data", "tables", "defect_codes.csv"),
      );
      return new Map(
        rows.map((row) => {
          const record: DefectCodeRecord = {
            code: row.code.trim().toUpperCase(),
            category: row.category,
            severity: row.severity,
            description: row.description,
            requiredSop: row.required_sop,
            owner: row.owner,
            responseMinutes: Number(row.response_minutes),
          };
          return [record.code, record];
        }),
      );
    })();
  }
  return defectsPromise;
}

export async function lookupDefectCode(
  code: string,
): Promise<DefectCodeRecord | null> {
  const defects = await loadDefectCodes();
  return defects.get(code.trim().toUpperCase()) ?? null;
}

export function defectCodeSource(record: DefectCodeRecord): ToolSource {
  return {
    sourceId: `defect_codes.csv#row:${record.code}`,
    fields: {
      code: record.code,
      category: record.category,
      severity: record.severity,
      description: record.description,
      required_sop: record.requiredSop,
      owner: record.owner,
      response_minutes: record.responseMinutes,
    },
  };
}
