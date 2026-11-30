import { describe, expect, it } from "vitest";
import { nameMatch, tokens } from "../lib/names";

const s = (a: string, b: string) => nameMatch(a, b).score;

describe("D3 name match (structured model)", () => {
  it("is order independent (family name first)", () => {
    expect(s("Yap Shi Min Shermaine", "Shermaine Yap Shi Min")).toBe(1);
  });
  it("ignores Malaysian particles and honorifics", () => {
    expect(tokens("Nur Aisyah binti Ahmad")).toEqual(["nur", "aisyah", "ahmad"]);
    expect(tokens("Rajesh a/l Kumar")).toEqual(["rajesh", "kumar"]);
    expect(s("Dr. Rajesh A/L Kumar", "Rajesh Kumar")).toBe(1);
    expect(s("Muhammad Faiz bin Hassan", "Muhammad Faiz Hassan")).toBe(1);
  });
  it("keeps Tan as a surname", () => {
    expect(tokens("Tan Wei Ling")).toEqual(["tan", "wei", "ling"]);
    expect(tokens("Tan Sri Ahmad")).toEqual(["ahmad"]);
  });
  it("joins split syllables", () => {
    expect(s("Shermaine Yap Shimin", "Shermaine Yap Shi Min")).toBe(1);
  });
  it("puts shortened names between the thresholds (human review)", () => {
    const v = s("Shermaine Yap", "Shermaine Yap Shi Min");
    expect(v).toBeGreaterThanOrEqual(0.7);
    expect(v).toBeLessThan(0.92);
  });
  it("scores a different person low", () => {
    expect(s("Ahmad Faiz", "Shermaine Yap Shi Min")).toBeLessThan(0.3);
    expect(s("Shermaine Tan", "Shermaine Yap Shi Min")).toBeLessThan(0.7);
  });
  it("handles diacritics and case", () => {
    expect(s("JOSÉ GARCÍA", "Jose Garcia")).toBe(1);
  });
});

describe("D3 regression: live test P1 (pipeline 1.1.0)", () => {
  it("does not treat a one-letter-different short syllable as a typo", () => {
    expect(s("Shermaine Yap Shi Ming", "Shermaine Shi Min Yap")).toBeLessThan(0.92);
    expect(s("Lim Wei Jia", "Lim Wei Jie")).toBeLessThan(0.92);
  });
  it("still tolerates a typo in a long name", () => {
    expect(s("Shermain Yap Shi Min", "Shermaine Shi Min Yap")).toBeGreaterThanOrEqual(0.92);
  });
});
