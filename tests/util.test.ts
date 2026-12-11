import { describe, expect, it } from "vitest";
import { errorText, fileName, isObj, parentDir } from "../src/lib/util";

describe("util", () => {
  it("isObj accepts plain objects only", () => {
    expect(isObj({})).toBe(true);
    expect(isObj([])).toBe(false);
    expect(isObj(null)).toBe(false);
    expect(isObj("x")).toBe(false);
  });

  it("errorText reads an Error's message and stringifies anything else", () => {
    expect(errorText(new Error("boom"))).toBe("boom");
    expect(errorText("plain")).toBe("plain");
    expect(errorText(42)).toBe("42");
  });

  it("fileName and parentDir split a path", () => {
    expect(fileName("/a/b.json")).toBe("b.json");
    expect(parentDir("/a/b.json")).toBe("/a");
    expect(parentDir("/a")).toBe("/");
  });
});
