import { describe, expect, it } from "vitest";
import { decide, type Inputs } from "../lib/verdict";
import { routeUrl } from "../lib/route";
import type { Extraction, NameMatch, TitleMatch } from "../lib/types";

const ok = routeUrl("https://coursera.org/verify/ABC123DEF456");
const ex = (o: Partial<Extraction> = {}): Extraction => ({ decision: "D2_extract", kind: "rules", found: true, holderName: "A B", title: "T", credentialType: "course", reason: "r", evidence: [], ...o });
const nm = (score: number): NameMatch => ({ decision: "D3_name", kind: "structured_model", score, claimedTokens: [], pageTokens: [], reason: "r" });
const tm = (same: boolean, confidence: number): TitleMatch => ({ decision: "D4_title", kind: "llm", same, confidence, typeConflict: false, reason: "r" });
const base: Inputs = { inputFlags: [], route: ok, extraction: ex(), name: nm(1), title: tm(true, 0.95) };

describe("D5 verdict (rules)", () => {
  it("auto-verifies only a clear match", () => expect(decide(base).verdict).toBe("VERIFIED"));
  it("never auto-rejects", () => {
    const all = [decide({ ...base, name: nm(0) }), decide({ ...base, title: tm(false, 0.99) }), decide({ ...base, extraction: ex({ found: false }) })];
    all.forEach((d) => expect(d.verdict).not.toBe("REJECTED"));
  });
  it("escalates borderline names and low title confidence", () => {
    expect(decide({ ...base, name: nm(0.85) }).rule).toMatch(/^R9/);
    expect(decide({ ...base, title: tm(true, 0.6) }).rule).toMatch(/^R9/);
    expect(decide({ ...base, name: nm(0.2) }).rule).toMatch(/^R7/);
  });
  it("reports cannot-check for bad links, fetch errors and empty pages", () => {
    expect(decide({ ...base, route: routeUrl("https://evil.example") }).verdict).toBe("COULD_NOT_CHECK");
    expect(decide({ ...base, fetchError: "timeout" }).rule).toMatch(/^R2/);
    expect(decide({ ...base, extraction: ex({ found: false }) }).rule).toMatch(/^R3/);
  });
  it("escalates suspicious input, expiry and missing fields even when everything else matches", () => {
    expect(decide({ ...base, inputFlags: ["instruction_like_text"] }).verdict).toBe("NEEDS_HUMAN");
    expect(decide({ ...base, extraction: ex({ expired: true }) }).rule).toMatch(/^R5/);
    expect(decide({ ...base, extraction: ex({ title: undefined }) }).rule).toMatch(/^R6/);
  });
});
