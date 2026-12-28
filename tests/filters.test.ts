import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildQdrantFilter,
  extractQueryFilters,
  parseAsOfTimestamp,
} from "../src/retrieve/filters.ts";
import { parseQuestionArgs } from "../src/retrieve/cli-args.ts";

describe("Qdrant retrieval filters", () => {
  it("adds active status and as-of date to current mode", () => {
    const filter = buildQdrantFilter({
      mode: "current",
      asOf: "2026-12-25",
    });

    const serialized = JSON.stringify(filter);
    assert.ok(serialized.includes('"key":"status"'));
    assert.ok(serialized.includes('"value":"active"'));
    assert.ok(serialized.includes('"key":"effective_ts"'));
    assert.ok(serialized.includes('"lte":1798243199999'));
  });

  it("does not restrict status or date in history mode", () => {
    const filter = buildQdrantFilter({
      mode: "history",
      asOf: "2026-12-25",
    });
    assert.deepEqual(filter, { must: [] });
  });

  it("adds optional entity filters", () => {
    const filter = buildQdrantFilter({
      mode: "current",
      equipmentModel: "SMT-A301",
      line: "SMT-01",
      plant: "FICT-SZ-01",
    });
    const serialized = JSON.stringify(filter);
    assert.ok(serialized.includes('"key":"equipment_model"'));
    assert.ok(serialized.includes('"key":"line"'));
    assert.ok(serialized.includes('"key":"plant"'));
  });

  it("parses a calendar date as the end of that UTC day", () => {
    assert.equal(
      parseAsOfTimestamp("2026-12-25"),
      Date.parse("2026-12-25T23:59:59.999Z"),
    );
  });

  it("extracts equipment and line from a question", () => {
    assert.deepEqual(
      extractQueryFilters("SMT-A301 在 SMT-01 上更换吸嘴时要注意什么？"),
      {
        equipmentModel: "SMT-A301",
        line: "SMT-01",
      },
    );
    assert.deepEqual(extractQueryFilters("SOP-EQ-001 v1.2 的扭矩"), {});
  });
});

describe("question CLI arguments", () => {
  it("extracts an optional mode override from the question arguments", () => {
    assert.deepEqual(
      parseQuestionArgs(["SOP-EQ-001", "v1.1", "现在有效吗", "--mode", "history"]),
      { question: "SOP-EQ-001 v1.1 现在有效吗", mode: "history" },
    );
    assert.deepEqual(
      parseQuestionArgs(["--mode=current", "现行 SOP 的扭矩"]),
      { question: "现行 SOP 的扭矩", mode: "current" },
    );
  });

  it("rejects an unknown mode", () => {
    assert.throws(() => parseQuestionArgs(["--mode", "all", "问题"]), /Invalid retrieval mode/);
  });
});
