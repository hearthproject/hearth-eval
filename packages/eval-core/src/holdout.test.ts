import { describe, expect, it } from "vitest";
import { assertSelectable, parseHoldout, validateHoldoutCatalog } from "./holdout.ts";

const spec = parseHoldout({
  version: "test",
  selection: "fixed",
  caseIds: Array.from({ length: 30 }, (_, index) => `CASE-${String(index + 1).padStart(2, "0")}`)
});

describe("holdout registry", () => {
  it("requires exactly 30 unique existing cases", () => {
    expect(validateHoldoutCatalog(spec.caseIds, spec)).toEqual([]);
    expect(validateHoldoutCatalog(spec.caseIds.slice(1), spec)).toContain("holdout 引用了不存在的 case：CASE-01");
  });

  it("rejects ordinary experiments that select a holdout case", () => {
    expect(() => assertSelectable(["CASE-01"], spec)).toThrow(/holdout/);
    expect(() => assertSelectable(["CASE-31"], spec)).not.toThrow();
    expect(() => assertSelectable(["CASE-01"], spec, true)).not.toThrow();
  });
});
