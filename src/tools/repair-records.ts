import path from "node:path";
import { readCsvRecords } from "./csv.ts";
import type { ToolSource } from "./types.ts";

export interface RepairRecord {
  recordId: string;
  equipmentId: string;
  line: string;
  date: string;
  alarmCode: string;
  faultSummary: string;
  downtimeMinutes: number;
  action: string;
  operator: string;
  status: string;
}

export interface RepairRecordFilters {
  recordId?: string;
  equipmentId?: string;
  line?: string;
  alarmCode?: string;
  status?: "open" | "closed";
  limit?: number;
}

let recordsPromise: Promise<RepairRecord[]> | null = null;

async function loadRepairRecords(): Promise<RepairRecord[]> {
  if (!recordsPromise) {
    recordsPromise = (async () => {
      const rows = await readCsvRecords(
        path.join(process.cwd(), "data", "tables", "repair_records.csv"),
      );
      return rows.map((row) => ({
        recordId: row.record_id,
        equipmentId: row.equipment_id,
        line: row.line,
        date: row.date,
        alarmCode: row.alarm_code,
        faultSummary: row.fault_summary,
        downtimeMinutes: Number(row.downtime_minutes),
        action: row.action,
        operator: row.operator,
        status: row.status,
      }));
    })();
  }
  return recordsPromise;
}

export async function lookupRepairRecords(
  filters: RepairRecordFilters = {},
): Promise<RepairRecord[]> {
  const records = await loadRepairRecords();
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);

  const matched = records.filter((record) => {
    if (
      filters.recordId &&
      record.recordId.toUpperCase() !== filters.recordId.trim().toUpperCase()
    ) {
      return false;
    }
    if (
      filters.equipmentId &&
      record.equipmentId.toUpperCase() !==
        filters.equipmentId.trim().toUpperCase()
    ) {
      return false;
    }
    if (
      filters.line &&
      record.line.toUpperCase() !== filters.line.trim().toUpperCase()
    ) {
      return false;
    }
    if (
      filters.alarmCode &&
      record.alarmCode.toUpperCase() !==
        filters.alarmCode.trim().toUpperCase()
    ) {
      return false;
    }
    if (
      filters.status &&
      record.status.toLowerCase() !== filters.status.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  return [...matched]
    .sort(
      (left, right) =>
        right.date.localeCompare(left.date) ||
        right.recordId.localeCompare(left.recordId),
    )
    .slice(0, limit);
}

export function repairRecordSource(record: RepairRecord): ToolSource {
  return {
    sourceId: `repair_records.csv#row:${record.recordId}`,
    fields: {
      record_id: record.recordId,
      equipment_id: record.equipmentId,
      line: record.line,
      date: record.date,
      alarm_code: record.alarmCode,
      fault_summary: record.faultSummary,
      downtime_minutes: record.downtimeMinutes,
      action: record.action,
      operator: record.operator,
      status: record.status,
    },
  };
}
