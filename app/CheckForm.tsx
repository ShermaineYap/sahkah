"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Claim } from "@/lib/types";

export default function CheckForm({ examples }: { examples: { label: string; claim: Claim }[] }) {
  const router = useRouter();
  const [c, setC] = useState<Claim>({ name: "", title: "", url: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      router.push(`/case/${j.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <div className="kicker">Claimed credential</div>
      <label htmlFor="name">Applicant&apos;s name <small>as written on the CV</small></label>
      <input id="name" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="e.g. Yap Shi Min" autoComplete="off" />
      <label htmlFor="title">Certificate title <small>as claimed</small></label>
      <input id="title" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} placeholder="e.g. IBM Data Analyst Professional Certificate" autoComplete="off" />
      <label htmlFor="url">Verification link <small>Coursera or Credly</small></label>
      <input id="url" value={c.url} onChange={(e) => setC({ ...c, url: e.target.value })} placeholder="https://www.coursera.org/account/accomplishments/verify/…" autoComplete="off" required />
      <div className="row" style={{ marginTop: 18 }}>
        <button type="submit" disabled={busy}>{busy ? "Checking the issuer…" : "Check it"}</button>
        {err && <span className="err">{err}</span>}
      </div>
      {examples.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div className="kicker" style={{ marginBottom: 6 }}>Or load an example</div>
          <div className="row chips">
            {examples.map((x) => (
              <button type="button" key={x.label} onClick={() => setC(x.claim)}>{x.label}</button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
