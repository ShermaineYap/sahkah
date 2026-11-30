import { NextResponse } from "next/server";
import { isReviewer } from "@/lib/auth";
import { listCases } from "@/lib/store";
export async function GET() {
  if (!(await isReviewer())) return NextResponse.json({ error: "Reviewer passcode required" }, { status: 401 });
  return NextResponse.json(await listCases(200));
}
