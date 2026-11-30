import Link from "next/link";
import { readLedger } from "@/lib/store";
import { Stamp } from "../CaseView";

export const dynamic = "force-dynamic";

export default async function Ledger() {
  const l = (await readLedger()).reverse();
  const undone = new Set(l.filter((e) => e.reverses).map((e) => e.reverses));
  return (
    <>
      <div className="kicker" style={{ marginTop: 34 }}>Append-only</div>
      <h1 style={{ marginTop: 6 }}>Ledger</h1>
      <p className="lede">Every action by the agent or a reviewer, newest first. Entries are never edited or deleted; an undo is a new entry that points at the one it reverses.</p>
      <div className="panel" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>When (UTC)</th><th>Case</th><th>Actor</th><th>Action</th><th>Result</th><th>Note</th></tr></thead>
          <tbody>
            {l.map((e) => (
              <tr key={e.id} style={undone.has(e.id) ? { opacity: 0.55 } : undefined}>
                <td className="mono">{e.at.replace("T", " ").slice(0, 19)}</td>
                <td className="mono"><Link href={`/case/${e.caseId}`}>{e.caseId}</Link></td>
                <td>{e.actor}</td>
                <td className="mono">{e.action}{undone.has(e.id) ? " (undone)" : ""}</td>
                <td>{e.from ? <><Stamp v={e.from} /> → </> : null}<Stamp v={e.to} /></td>
                <td className="muted">{e.note}{e.reverses ? ` · reverses ${e.reverses}` : ""}</td>
              </tr>
            ))}
            {!l.length && <tr><td colSpan={6} className="muted">No entries yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
