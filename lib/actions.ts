import { runAgent } from "./pipeline";
import { appendLedger, getCase, newId, saveCase } from "./store";
import type { CaseRecord, Verdict } from "./types";

/** Reviewer-only actions. Every one is appended to the ledger; nothing is overwritten. */

export async function reviewerSet(caseId: string, to: Extract<Verdict, "VERIFIED" | "REJECTED">, note: string): Promise<CaseRecord> {
  const c = await getCase(caseId);
  if (!c) throw new Error("Case not found");
  const from = c.status;
  const ledgerId = newId("l");
  const at = new Date().toISOString();
  c.status = to;
  c.decidedBy = "reviewer";
  c.history.push({ at, status: to, by: "reviewer", note: note || (to === "VERIFIED" ? "Approved by reviewer" : "Rejected by reviewer"), ledgerId });
  await saveCase(c, false);
  await appendLedger({ id: ledgerId, at, caseId, actor: "reviewer", action: to === "VERIFIED" ? "approve" : "reject", from, to, note: note || "" });
  return c;
}

/** Undo the most recent status change. The undone entry stays in history and the ledger. */
export async function undoLast(caseId: string, note: string): Promise<CaseRecord> {
  const c = await getCase(caseId);
  if (!c) throw new Error("Case not found");
  if (c.history.length < 1) throw new Error("Nothing to undo");
  const last = c.history[c.history.length - 1];
  // Undoing the agent's own first verdict sends the case to a human, it does not invent a verdict.
  const prev: Verdict = c.history.length >= 2 ? c.history[c.history.length - 2].status : "NEEDS_HUMAN";
  const ledgerId = newId("l");
  const at = new Date().toISOString();
  c.status = prev;
  c.decidedBy = "reviewer";
  c.history.push({ at, status: prev, by: "reviewer", note: `UNDO of "${last.status}" (${last.by}). ${note}`.trim(), ledgerId });
  await saveCase(c, false);
  await appendLedger({ id: ledgerId, at, caseId, actor: "reviewer", action: "undo", from: last.status, to: prev, note, reverses: last.ledgerId });
  return c;
}

/** Re-run the agent against the live issuer page; keeps the full earlier history. */
export async function recheck(caseId: string): Promise<CaseRecord> {
  const old = await getCase(caseId);
  if (!old) throw new Error("Case not found");
  const fresh = await runAgent(old.claim, { id: caseId });
  fresh.createdAt = old.createdAt;
  fresh.history = [...old.history, ...fresh.history.map((h) => ({ ...h, note: `RE-CHECK → ${h.note}` }))];
  await saveCase(fresh, false);
  return fresh;
}
