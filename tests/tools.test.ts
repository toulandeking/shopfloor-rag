import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defectCodeSource,
  lookupDefectCode,
} from "../src/tools/defect-codes.ts";
import { parseCsv } from "../src/tools/csv.ts";
import {
  lookupRepairRecords,
  repairRecordSource,
} from "../src/tools/repair-records.ts";
import { runToolsForQuestion } from "../src/tools/router.ts";

describe("read-only CSV tools", () => {
  it("parses quoted CSV fields", () => {
    const records = parseCsv('a,b\n"x,y","z""q"\n');
    assert.deepEqual(records, [{ a: "x,y", b: 'z"q' }]);
  });

  it("looks up a defect code and exposes a citation source", async () => {
    const record = await lookupDefectCode("d-204");
    assert.ok(record);
    assert.equal(record.requiredSop, "SOP-QA-005");
    assert.equal(record.owner, "质量工程师");
    assert.equal(record.responseMinutes, 30);

    const source = defectCodeSource(record);
    assert.equal(source.sourceId, "defect_codes.csv#row:D-204");
    assert.equal(source.fields.required_sop, "SOP-QA-005");
  });

  it("returns null for an unknown defect code", async () => {
    assert.equal(await lookupDefectCode("D-999"), null);
  });

  it("filters repair records by equipment, alarm and status", async () => {
    const records = await lookupRepairRecords({
      equipmentId: "SMT-A301",
      alarmCode: "E-204",
      status: "open",
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].recordId, "R-20261219-01");
    assert.equal(records[0].downtimeMinutes, 16);

    const source = repairRecordSource(records[0]);
    assert.equal(
      source.sourceId,
      "repair_records.csv#row:R-20261219-01",
    );
  });

  it("limits repair-record results", async () => {
    const records = await lookupRepairRecords({
      equipmentId: "SMT-A301",
      limit: 2,
    });
    assert.equal(records.length, 2);
  });
});

describe("tool routing", () => {
  it("routes q009 through lookup_defect_code and constrains the next SOP", async () => {
    const routing = await runToolsForQuestion(
      "缺陷代码 D-204 对应哪一份处理 SOP？在该 SOP 中，谁负责初步判定、要求在多少分钟内完成？",
    );
    assert.equal(routing.toolCalls.length, 1);
    assert.equal(routing.toolCalls[0].name, "lookup_defect_code");
    assert.deepEqual(routing.toolCalls[0].arguments, { code: "D-204" });
    assert.equal(routing.toolCalls[0].sources.length, 1);
    assert.equal(
      routing.toolCalls[0].sources[0].sourceId,
      "defect_codes.csv#row:D-204",
    );
    assert.equal(routing.retrievalDocId, "SOP-QA-005");
  });

  it("does not call the defect-code tool for q006", async () => {
    const routing = await runToolsForQuestion(
      "同一批次连续 3 件出现 D-204 时，操作员应做什么？质量工程师需要在多长时间内完成初步判定？",
    );
    assert.deepEqual(routing.toolCalls, []);
    assert.equal(routing.retrievalDocId, undefined);
  });

  it("routes repair-record questions and extracts filters", async () => {
    const routing = await runToolsForQuestion(
      "查询 SMT-A301 的 E-204 维修记录，未关闭的有哪些？",
    );
    assert.equal(routing.toolCalls.length, 1);
    assert.equal(routing.toolCalls[0].name, "lookup_repair_records");
    assert.deepEqual(routing.toolCalls[0].arguments, {
      equipmentId: "SMT-A301",
      alarmCode: "E-204",
      status: "open",
    });
    assert.ok(routing.toolCalls[0].sources.length > 0);
  });

  it("routes an exact repair record id", async () => {
    const routing = await runToolsForQuestion(
      "R-20261219-01 这条维修记录是什么状态？",
    );
    assert.equal(routing.toolCalls.length, 1);
    assert.equal(routing.toolCalls[0].name, "lookup_repair_records");
    assert.deepEqual(routing.toolCalls[0].arguments, {
      recordId: "R-20261219-01",
    });
    assert.equal(
      routing.toolCalls[0].sources[0].sourceId,
      "repair_records.csv#row:R-20261219-01",
    );
  });
});
