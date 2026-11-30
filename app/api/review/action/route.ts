import { NextResponse } from "next/server";
import { recheck, reviewerSet, undoLast } from "@/lib/actions";
import { isReviewer } from "@/lib/auth";
export const maxDuration = 30;
export async function POST(req: Request) {
  if (!(await isReviewer())) return NextResponse.json({ error: "Only a reviewer can do this" }, { status: 401 });
  const { caseId, action, note } = await req.json().catch(() => ({}));
  const n = typeof note === "string" ? note.slice(0, 300) : "";
  try {
    if (action === "approve") return NextResponse.json(await reviewerSet(caseId, "VERIFIED", n));
    if (action === "reject") return NextResponse.json(await reviewerSet(caseId, "REJECTED", n));
    if (action === "undo") return NextResponse.json(await undoLast(caseId, n));
    if (action === "recheck") return NextResponse.json(await recheck(caseId));
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
