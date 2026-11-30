import { RULES, THRESHOLDS } from "@/lib/verdict";
import { ALLOWED_HOSTS } from "@/lib/route";
import { llmProvider } from "@/lib/llm";

export const dynamic = "force-dynamic";

export default function How() {
  const llm = llmProvider();
  const D = [
    ["D1", "Which issuer is this, and may the agent fetch it?", "rules", "An agent must never fetch arbitrary URLs. A host allowlist is deterministic, testable and can't be talked out of it. Look-alike domains are flagged, not fetched."],
    ["D2", "What does the issuer's page actually say?", "rules → LLM fallback", "Coursera embeds structured data; Credly states holder and issuer in one line. A parser reads them exactly. Only if that fails does an LLM read the visible text, and any value it returns that isn't on the page word for word is thrown away."],
    ["D3", "Is the claimed name the same person?", "structured model", "Identity needs a reproducible number, not a model's opinion. Token-level Jaro-Winkler with one-to-one matching handles name order, bin/binti, a/l, a/p, initials and joined syllables."],
    ["D4", "Is the claimed title the same credential?", "LLM", "Titles vary in wording far more than rules can cover. The LLM sees only the two titles and the page's credential type, never the name, and it has no power to act. Without an LLM a token model takes over, capped below the auto-verify bar."],
    ["D5", "What is the verdict?", "rules", "The only decision that changes state is an ordered, auditable table. The agent can verify or escalate; it has no reject action."],
  ];
  return (
    <>
      <div className="kicker" style={{ marginTop: 34 }}>Decision map</div>
      <h1 style={{ marginTop: 6 }}>How SahKah decides</h1>
      <div className="panel" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>#</th><th>Decision</th><th>Type</th><th>Why this type</th></tr></thead>
          <tbody>{D.map((d) => <tr key={d[0]}><td className="mono"><b>{d[0]}</b></td><td><b>{d[1]}</b></td><td className="mono">{d[2]}</td><td className="muted">{d[3]}</td></tr>)}</tbody>
        </table>
      </div>
      <h2>Thresholds</h2>
      <div className="panel">
        <table><tbody>
          <tr><th>Auto-verify name score</th><td className="mono">≥ {THRESHOLDS.nameAuto}</td></tr>
          <tr><th>Title confidence to auto-verify</th><td className="mono">≥ {THRESHOLDS.titleAuto}</td></tr>
          <tr><th>&quot;Likely mismatch&quot; label below</th><td className="mono">{THRESHOLDS.nameLikelyMismatch}</td></tr>
          <tr><th>Fetchable hosts</th><td className="mono">{Object.keys(ALLOWED_HOSTS).join(", ")}</td></tr>
          <tr><th>LLM in use</th><td className="mono">{llm ? `${llm.provider}:${llm.model}` : "none (fallback model)"}</td></tr>
        </tbody></table>
      </div>
      <h2>Verdict rules (D5), first match wins</h2>
      <div className="panel">
        <table>
          <thead><tr><th>Rule</th><th>Verdict</th></tr></thead>
          <tbody>{RULES.map((r) => <tr key={r.id}><td className="mono">{r.id}</td><td className="mono">{r.verdict}</td></tr>)}</tbody>
        </table>
      </div>
      <h2>Accountability</h2>
      <div className="panel">
        <table><tbody>
          <tr><th>Data sources</th><td>Only the issuer&apos;s public page, fetched live. Each run stores the URL, time, HTTP status and SHA-256 of what was read.</td></tr>
          <tr><th>Permissions</th><td>Anyone can submit a check and view its result. Approve, reject, undo and re-check need the reviewer passcode. The agent itself can only verify or escalate.</td></tr>
          <tr><th>Escalation</th><td>Every non-certain case lands in the reviewer queue with the evidence side by side.</td></tr>
          <tr><th>Undo</th><td>Any verdict, by the agent or a human, can be reversed. The original stays in the history and the ledger.</td></tr>
          <tr><th>Disclosure</th><td>Every result says whether the agent or a human decided, and which rule fired.</td></tr>
          <tr><th>Abuse limits</th><td>30 checks per hour per device; 10 passcode attempts per 10 minutes; redirects re-checked against the allowlist; 3 MB page cap; 12 s timeout.</td></tr>
        </tbody></table>
      </div>
    </>
  );
}
