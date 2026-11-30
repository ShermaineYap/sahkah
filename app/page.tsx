import Link from "next/link";
import { EXAMPLES } from "@/lib/examples";
import { llmProvider } from "@/lib/llm";
import { listCases, persistent } from "@/lib/store";
import CheckForm from "./CheckForm";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { VERIFIED: "Verified", NEEDS_HUMAN: "Needs human", COULD_NOT_CHECK: "Could not check", REJECTED: "Rejected" };

export default async function Home() {
  const recent = (await listCases(200)).slice(0, 200);
  const counts = recent.reduce<Record<string, number>>((a, c) => ((a[c.status] = (a[c.status] || 0) + 1), a), {});
  const llm = llmProvider();
  return (
    <>
      <div className="kicker" style={{ marginTop: 34 }}>Learning &amp; Proof · accountable agent</div>
      <h1>Paste a certificate link.<br />Get a verdict you can audit.</h1>
      <p className="lede">
        SahKah reads the issuer&apos;s own verification page, compares it with what the applicant claimed, and
        approves only clear matches. Anything uncertain goes to a human with the evidence attached.
        It <b>never rejects anyone on its own</b>, and every decision can be undone.
      </p>
      <div className="steps">
        <div><b>1 · Reads the source</b>Fetches only coursera.org or credly.com — never a link it can&apos;t vouch for.</div>
        <div><b>2 · Decides in the open</b>Five typed decisions: rules, a scored name model, and an LLM only where wording varies.</div>
        <div><b>3 · Answers for it</b>Append-only ledger, reviewer queue, one-click undo, live re-check.</div>
      </div>
      <div className="grid2">
        <CheckForm examples={EXAMPLES} />
        <div>
          <div className="panel" style={{ boxShadow: "none" }}>
            <div className="kicker">Three honest outcomes</div>
            <p style={{ margin: "10px 0" }}><span className="stamp v-VERIFIED">Verified</span></p>
            <p className="muted">Issuer page names this person and this credential. Agent acts alone.</p>
            <p style={{ margin: "10px 0" }}><span className="stamp v-NEEDS_HUMAN">Needs human</span></p>
            <p className="muted">Probably fine, or probably not — either way a person decides.</p>
            <p style={{ margin: "10px 0" }}><span className="stamp v-COULD_NOT_CHECK">Could not check</span></p>
            <p className="muted">Unsupported, unreachable or empty. Never treated as proof of fraud.</p>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            So far: {Object.entries(counts).map(([k, v]) => `${v} ${LABEL[k] || k}`).join(" · ") || "no checks yet"}.{" "}
            <Link href="/ledger">See the ledger →</Link>
          </p>
          {!persistent && <p className="note warn">Dev mode: storage is in memory and resets on restart.</p>}
          {!llm && <p className="note warn">No LLM key configured: title matching falls back to a token model and never auto-verifies.</p>}
        </div>
      </div>
    </>
  );
}
