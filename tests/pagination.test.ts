import { describe, expect, test } from "bun:test";
import { decodeTrail, encodeTrail, popTrail, pushTrail } from "../src/lib/pagination";

describe("trail encoding", () => {
  test("round-trips cursors containing slashes and colons", () => {
    const trail = ["ac.inference.sh/mcp:2.0.1", "other/server:1.0.0"];
    expect(decodeTrail(encodeTrail(trail))).toEqual(trail);
  });

  test("encoded form is URL-safe (no + / =)", () => {
    const encoded = encodeTrail(["a/b:c", "d"]);
    expect(encoded).not.toMatch(/[+/=]/);
  });

  test("decodes null/undefined/garbage to []", () => {
    expect(decodeTrail(null)).toEqual([]);
    expect(decodeTrail(undefined)).toEqual([]);
    expect(decodeTrail("")).toEqual([]);
    expect(decodeTrail("!!!not-base64!!!")).toEqual([]);
    expect(decodeTrail(Buffer.from("42").toString("base64"))).toEqual([]);
  });

  test("drops non-string entries", () => {
    const raw = Buffer.from(JSON.stringify(["ok", 42, null, "fine"]), "utf-8").toString("base64");
    expect(decodeTrail(raw)).toEqual(["ok", "fine"]);
  });
});

describe("pushTrail / popTrail", () => {
  test("push appends the followed cursor", () => {
    expect(pushTrail([], "c1")).toEqual(["c1"]);
    expect(pushTrail(["c1"], "c2")).toEqual(["c1", "c2"]);
  });

  test("pop on empty trail returns null (first page)", () => {
    expect(popTrail([])).toBeNull();
  });

  test("pop single-entry trail returns to first page", () => {
    expect(popTrail(["c1"])).toEqual({ cursor: undefined, trail: [] });
  });

  test("pop multi-entry trail steps back one cursor", () => {
    expect(popTrail(["c1", "c2"])).toEqual({ cursor: "c1", trail: ["c1"] });
  });
});
