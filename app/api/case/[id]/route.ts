import { NextResponse } from "next/server";
import { getCase } from "@/lib/store";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await getCase((await params).id);
  return c ? NextResponse.json(c) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
