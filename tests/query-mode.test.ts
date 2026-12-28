import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectQueryMode } from "../src/retrieve/query-mode.ts";

describe("retrieval query mode", () => {
  it("keeps current-version questions in current mode", () => {
    assert.equal(
      detectQueryMode("SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"),
      "current",
    );
    assert.equal(
      detectQueryMode("SOP-EQ-001 v1.2 的吸嘴更换扭矩是多少？"),
      "current",
    );
  });

  it("routes explicit history and old-version questions to history mode", () => {
    assert.equal(
      detectQueryMode(
        "SOP-EQ-001 v1.1 现在是否仍然有效？如果无效，从什么时候开始、由哪一版替代？",
      ),
      "history",
    );
    assert.equal(detectQueryMode("旧版 SOP 的扭矩是多少？"), "history");
    assert.equal(detectQueryMode("旧版和现行版本有什么差异？"), "history");
  });
});
