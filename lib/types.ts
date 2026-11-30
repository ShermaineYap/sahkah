export type Issuer = "coursera" | "credly";
export type CredentialType = "course" | "specialization" | "professional_certificate" | "badge" | "unknown";

export type Verdict = "VERIFIED" | "NEEDS_HUMAN" | "COULD_NOT_CHECK" | "REJECTED";
// REJECTED can only ever be set by a human reviewer. The agent has no reject action.

export interface Claim {
  name: string;
  title: string;
  url: string;
}

/** D1 output */
export interface RouteDecision {
  decision: "D1_route";
  kind: "rules";
  ok: boolean;
  issuer?: Issuer;
  fetchUrl?: string;
  urlType?: CredentialType;
  code?: string;
  reason: string;
  flag?: "lookalike_domain" | "unsupported_issuer" | "bad_url" | "not_https";
}

/** D2 output */
export interface Extraction {
  decision: "D2_extract";
  kind: "rules" | "llm";
  found: boolean;
  holderName?: string;
  title?: string;
  credentialType: CredentialType;
  issuedAt?: string; // ISO date
  expired?: boolean;
  issuerOrg?: string;
  reason: string;
  evidence: string[]; // exact snippets from the page that support each field
}

/** D3 output */
export interface NameMatch {
  decision: "D3_name";
  kind: "structured_model";
  score: number; // 0..1
  claimedTokens: string[];
  pageTokens: string[];
  reason: string;
}

/** D4 output */
export interface TitleMatch {
  decision: "D4_title";
  kind: "llm" | "structured_model";
  same: boolean;
  confidence: number; // 0..1
  typeConflict: boolean;
  reason: string;
  model?: string;
}

/** D5 output */
export interface FinalDecision {
  decision: "D5_verdict";
  kind: "rules";
  verdict: Verdict;
  rule: string; // which rule row fired
  reason: string;
}

export interface Snapshot {
  fetchedAt: string;
  finalUrl: string;
  httpStatus: number;
  sha256: string;
  bytes: number;
  ms: number;
}

export interface CaseRecord {
  id: string;
  createdAt: string;
  claim: Claim;
  inputFlags: string[];
  route: RouteDecision;
  snapshot?: Snapshot;
  extraction?: Extraction;
  name?: NameMatch;
  title?: TitleMatch;
  final: FinalDecision;
  status: Verdict; // current status (may be changed by reviewer)
  decidedBy: "agent" | "reviewer";
  history: { at: string; status: Verdict; by: "agent" | "reviewer"; note: string; ledgerId: string }[];
  timings: Record<string, number>;
  pipelineVersion: string;
}

export interface LedgerEntry {
  id: string;
  at: string;
  caseId: string;
  actor: "agent" | "reviewer";
  action: "verdict" | "approve" | "reject" | "undo" | "recheck";
  from?: Verdict;
  to: Verdict;
  note: string;
  reverses?: string; // ledger id this entry undoes
}
