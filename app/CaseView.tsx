import { THRESHOLDS } from "@/lib/verdict";
import type { CaseRecord } from "@/lib/types";

const LABEL: Record<string, string> = { VERIFIED: "Verified", NEEDS_HUMAN: "Needs human", COULD_NOT_CHECK: "Could not check", REJECTED: "Rejected" };
const KIND: Record<string, string> = { rules: "rules", structured_model: "structured model", llm: "LLM" };

function Kind({ k }: { k: string }) {
  return <span className={`pill k-${k}`}>{KIND[k] || k}</span>;
}
function Meter({ v, mark }: { v: number; mark: number }) {
  return (
    <span className="meter" title={`${v} (threshold ${mark})`}>
      <i style={{ width: `${Math.round(v * 100)}%` }} />
      <b style={{ left: `${mark * 100}%` }} />
    </span>
  );
}

export function Stamp({ v }: { v: string }) {
  return <span className={`stamp v-${v}`}>{LABEL[v] || v}</span>;
}

export default function CaseView({ c, compact = false }: { c: CaseRecord; compact?: boolean }) {
  const x = c.extraction;
  const fetchError = (c as CaseRecord & { fetchError?: string }).fetchError;
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
        <div className="row">
          <Stamp v={c.status} />
          <span className="muted">
            decided by <b>{c.decidedBy === "agent" ? "the agent" : "a human reviewer"}</b>
            {c.decidedBy === "agent" ? ` · rule ${c.final.rule}` : ""}
          </span>
        </div>
        <span className="mono muted">{c.id}</span>
      </div>
      <p className="note" style={{ marginTop: 0 }}>{c.decidedBy === "agent" ? c.final.reason : c.history[c.history.length - 1].note}</p>

      <h3>Claim vs. issuer&apos;s record</h3>
      <table>
        <thead><tr><th></th><th>Claimed</th><th>On issuer page</th></tr></thead>
        <tbody>
          <tr><th>Name</th><td>{c.claim.name || <i className="muted">empty</i>}</td><td>{x?.holderName || <i className="muted">—</i>}</td></tr>
          <tr><th>Title</th><td>{c.claim.title || <i className="muted">empty</i>}</td><td>{x?.title || <i className="muted">—</i>}{x?.credentialType && x.credentialType !== "unknown" ? <span className="muted"> · {x.credentialType.replace("_", " ")}</span> : null}</td></tr>
          <tr><th>Issued</th><td className="muted">—</td><td>{x?.issuedAt || "—"}{x?.issuerOrg ? ` · ${x.issuerOrg}` : ""}{x?.expired ? <b className="err"> · EXPIRED</b> : null}</td></tr>
          <tr><th>Link</th><td colSpan={2} className="mono"><a href={c.claim.url} target="_blank" rel="noopener noreferrer nofollow">{c.claim.url}</a></td></tr>
        </tbody>
      </table>

      <h3>Decision trail</h3>
      <ol className="trail">
        <li><span className="n">D1</span><div><div className="head">Route &amp; permission <Kind k="rules" /> {c.route.ok ? "allowed" : <span className="err">not fetched</span>}</div><div className="why">{c.route.reason}{c.inputFlags.length ? ` Input flags: ${c.inputFlags.join(", ")}.` : ""}</div></div></li>
        <li><span className="n">D2</span><div><div className="head">Read issuer page {x ? <Kind k={x.kind} /> : <Kind k="rules" />} {x?.found ? "found" : <span className="err">{fetchError ? "fetch failed" : c.route.ok ? "nothing found" : "skipped"}</span>}</div><div className="why">{fetchError || x?.reason || "Skipped: link was not allowed."}</div>
          {!compact && x?.evidence?.length ? <div className="mono muted" style={{ marginTop: 6 }}>{x.evidence.map((e, i) => <div key={i}>› {e}</div>)}</div> : null}</div></li>
        <li><span className="n">D3</span><div><div className="head">Same person? <Kind k="structured_model" /> {c.name ? <>{c.name.score.toFixed(3)} <Meter v={c.name.score} mark={THRESHOLDS.nameAuto} /></> : "skipped"}</div><div className="why">{c.name ? c.name.reason : "No holder name to compare."}</div></div></li>
        <li><span className="n">D4</span><div><div className="head">Same credential? {c.title ? <><Kind k={c.title.kind} /> {c.title.same ? "same" : <span className="err">different</span>} · confidence {c.title.confidence.toFixed(2)} <Meter v={c.title.confidence} mark={THRESHOLDS.titleAuto} /></> : <><Kind k="llm" /> skipped</>}</div><div className="why">{c.title ? `${c.title.reason}${c.title.model ? ` (${c.title.model})` : ""}` : c.inputFlags.includes("instruction_like_text") ? "Skipped: input contained instruction-like text, so it was not sent to the LLM." : "No title on page to compare."}</div></div></li>
        <li><span className="n">D5</span><div><div className="head">Verdict <Kind k="rules" /> <span className="mono">{c.final.rule}</span> → {LABEL[c.final.verdict]}</div><div className="why">{c.final.reason}</div></div></li>
      </ol>

      {!compact && (
        <>
          <h3>Evidence snapshot</h3>
          {c.snapshot ? (
            <table><tbody>
              <tr><th>Fetched</th><td className="mono">{c.snapshot.fetchedAt} · HTTP {c.snapshot.httpStatus} · {c.snapshot.ms} ms</td></tr>
              <tr><th>Final URL</th><td className="mono">{c.snapshot.finalUrl}</td></tr>
              <tr><th>SHA-256</th><td className="mono">{c.snapshot.sha256}</td></tr>
              <tr><th>Size</th><td className="mono">{(c.snapshot.bytes / 1024).toFixed(0)} KB</td></tr>
            </tbody></table>
          ) : <p className="muted">No page was fetched.</p>}
        </>
      )}

      <h3>History</h3>
      <table><tbody>
        {c.history.map((h) => (
          <tr key={h.ledgerId}><td className="mono" style={{ width: 170 }}>{h.at.replace("T", " ").slice(0, 19)}</td><td><Stamp v={h.status} /></td><td>{h.by}</td><td className="muted">{h.note}</td></tr>
        ))}
      </tbody></table>
      <p className="muted mono" style={{ marginTop: 8 }}>pipeline {c.pipelineVersion} · total {c.timings.total} ms</p>
    </div>
  );
}
