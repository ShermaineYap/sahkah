"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CaseRecord } from "@/lib/types";
import CaseView from "../CaseView";

type Filter = "NEEDS_HUMAN" | "COULD_NOT_CHECK" | "VERIFIED" | "REJECTED" | "ALL";

export default function Review() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [pass, setPass] = useState("");
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [filter, setFilter] = useState<Filter>("NEEDS_HUMAN");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const r = await fetch("/api/review/queue", { cache: "no-store" });
    if (r.status === 401) return setAuthed(false);
    setAuthed(true);
    setCases(await r.json());
  }, []);
  useEffect(() => { load(); }, [load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const r = await fetch("/api/review/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode: pass }) });
    if (!r.ok) return setErr((await r.json()).error || "Login failed");
    load();
  }

  async function act(caseId: string, action: string) {
    setBusy(caseId + action);
    setErr("");
    const r = await fetch("/api/review/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ caseId, action, note: notes[caseId] || "" }) });
    const j = await r.json();
    if (!r.ok) setErr(j.error);
    else setCases((cs) => cs.map((c) => (c.id === caseId ? j : c)));
    setBusy("");
  }

  if (authed === null) return <p style={{ marginTop: 40 }}>Loading…</p>;
  if (!authed)
    return (
      <>
        <div className="kicker" style={{ marginTop: 34 }}>Human in the loop</div>
        <h1 style={{ marginTop: 6 }}>Reviewer queue</h1>
        <form className="panel" onSubmit={login} style={{ maxWidth: 420 }}>
          <label htmlFor="p">Reviewer passcode</label>
          <input id="p" type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <div className="row" style={{ marginTop: 14 }}><button>Enter</button>{err && <span className="err">{err}</span>}</div>
          <p className="muted">Only reviewers can approve, reject, undo or re-check. Judges: the passcode is in the submission.</p>
        </form>
      </>
    );

  const shown = cases.filter((c) => filter === "ALL" || c.status === filter);
  const count = (f: Filter) => cases.filter((c) => f === "ALL" || c.status === f).length;
  return (
    <>
      <div className="kicker" style={{ marginTop: 34 }}>Human in the loop</div>
      <h1 style={{ marginTop: 6 }}>Reviewer queue</h1>
      <div className="row chips" style={{ marginBottom: 18 }}>
        {(["NEEDS_HUMAN", "COULD_NOT_CHECK", "VERIFIED", "REJECTED", "ALL"] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} style={filter === f ? { background: "var(--ink)", color: "var(--paper)" } : undefined}>
            {f.replace(/_/g, " ").toLowerCase()} ({count(f)})
          </button>
        ))}
        <button onClick={load}>↻ refresh</button>
      </div>
      {err && <p className="err">{err}</p>}
      {shown.map((c) => (
        <div className="queue-item" key={c.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div><b style={{ fontFamily: "var(--display)", fontSize: 19 }}>{c.claim.name || "(no name)"}</b> <span className="muted">· {c.claim.title}</span></div>
            <Link className="mono" href={`/case/${c.id}`}>open full case →</Link>
          </div>
          <div style={{ marginTop: 12 }}><CaseView c={c} compact /></div>
          <div className="row" style={{ marginTop: 14 }}>
            <input style={{ maxWidth: 340 }} placeholder="Reviewer note (optional)" value={notes[c.id] || ""} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
            <button className="ok" disabled={!!busy} onClick={() => act(c.id, "approve")}>Approve</button>
            <button className="bad" disabled={!!busy} onClick={() => act(c.id, "reject")}>Reject</button>
            <button className="ghost" disabled={!!busy} onClick={() => act(c.id, "undo")}>Undo last</button>
            <button className="ghost" disabled={!!busy} onClick={() => act(c.id, "recheck")}>{busy === c.id + "recheck" ? "Re-checking…" : "Re-check live"}</button>
          </div>
        </div>
      ))}
      {!shown.length && <p className="muted">Nothing here.</p>}
    </>
  );
}
