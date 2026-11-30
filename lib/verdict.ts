import type { Extraction, FinalDecision, NameMatch, RouteDecision, TitleMatch } from "./types";

/**
 * D5 — Final verdict.  (RULES)
 * The only decision that changes anything. Written as an ordered table so every
 * verdict names the exact row that produced it. The agent can only VERIFY or ESCALATE.
 * It has no REJECT action — only a human reviewer can reject.
 */

export const THRESHOLDS = {
  nameAuto: 0.92, // name score needed to auto-verify
  nameLikelyMismatch: 0.7, // below this the escalation is labelled "likely mismatch"
  titleAuto: 0.8, // title confidence needed to auto-verify
};

export interface Inputs {
  inputFlags: string[];
  route: RouteDecision;
  fetchError?: string;
  extraction?: Extraction;
  name?: NameMatch;
  title?: TitleMatch;
}

type Row = { id: string; when: (x: Inputs) => boolean; verdict: FinalDecision["verdict"]; reason: (x: Inputs) => string };

export const RULES: Row[] = [
  { id: "R1 unsafe-or-unsupported-link", when: (x) => !x.route.ok, verdict: "COULD_NOT_CHECK",
    reason: (x) => `${x.route.reason} Sent to a human; the agent will not fetch it.` },
  { id: "R2 issuer-unreachable", when: (x) => !!x.fetchError, verdict: "COULD_NOT_CHECK",
    reason: (x) => `${x.fetchError} Nothing was decided; a human can retry or check by hand.` },
  { id: "R3 no-certificate-at-link", when: (x) => !x.extraction?.found, verdict: "COULD_NOT_CHECK",
    reason: (x) => `${x.extraction?.reason ?? "No data."} The agent does not treat "not found" as proof of fraud.` },
  { id: "R4 suspicious-input", when: (x) => x.inputFlags.length > 0, verdict: "NEEDS_HUMAN",
    reason: (x) => `Input flagged (${x.inputFlags.join(", ")}). Treated as data; a human must look.` },
  { id: "R5 expired", when: (x) => !!x.extraction?.expired, verdict: "NEEDS_HUMAN",
    reason: () => "The issuer marks this credential as expired." },
  { id: "R6 missing-field", when: (x) => !x.extraction?.holderName || !x.extraction?.title, verdict: "NEEDS_HUMAN",
    reason: (x) => x.extraction!.reason },
  { id: "R7 name-likely-mismatch", when: (x) => (x.name?.score ?? 0) < THRESHOLDS.nameLikelyMismatch, verdict: "NEEDS_HUMAN",
    reason: (x) => `Likely mismatch: name score ${x.name!.score} < ${THRESHOLDS.nameLikelyMismatch}. ${x.name!.reason}.` },
  { id: "R8 title-mismatch", when: (x) => !x.title?.same, verdict: "NEEDS_HUMAN",
    reason: (x) => `Title does not match the issuer's record: ${x.title!.reason}` },
  { id: "R9 below-auto-threshold", when: (x) => (x.name?.score ?? 0) < THRESHOLDS.nameAuto || (x.title?.confidence ?? 0) < THRESHOLDS.titleAuto,
    verdict: "NEEDS_HUMAN",
    reason: (x) => `Probably the same, but not certain enough to act alone (name ${x.name!.score}, title confidence ${x.title!.confidence}). ${x.name!.reason}.` },
  { id: "R10 auto-verify", when: () => true, verdict: "VERIFIED",
    reason: (x) => `Name score ${x.name!.score} ≥ ${THRESHOLDS.nameAuto} and title confirmed (confidence ${x.title!.confidence}).` },
];

export function decide(x: Inputs): FinalDecision {
  const row = RULES.find((r) => r.when(x))!;
  return { decision: "D5_verdict", kind: "rules", verdict: row.verdict, rule: row.id, reason: row.reason(x) };
}
