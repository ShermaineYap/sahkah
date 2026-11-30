import Link from "next/link";
import { notFound } from "next/navigation";
import { getCase } from "@/lib/store";
import CaseView from "../../CaseView";

export const dynamic = "force-dynamic";

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const c = await getCase((await params).id);
  if (!c) notFound();
  return (
    <>
      <div className="kicker" style={{ marginTop: 34 }}>Check result</div>
      <h1 style={{ marginTop: 6 }}>{c.claim.title || "Untitled claim"}</h1>
      <div className="panel"><CaseView c={c} /></div>
      <p className="row" style={{ marginTop: 20 }}>
        <Link className="btn" href="/">Check another</Link>
        <Link className="btn ghost" href="/review">Open reviewer queue</Link>
      </p>
    </>
  );
}
