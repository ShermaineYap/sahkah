import { NextResponse } from "next/server";
import { runAgent } from "@/lib/pipeline";
import { rateLimit } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (!(await rateLimit(`check:${ip}`, 30, 3600))) {
    return NextResponse.json({ error: "Rate limit: 30 checks per hour per device. Try again later." }, { status: 429 });
  }
  let body: { name?: unknown; title?: unknown; url?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const claim = { name: s(body.name, 200), title: s(body.title, 300), url: s(body.url, 500) };
  if (!claim.url) return NextResponse.json({ error: "A verification URL is required." }, { status: 400 });
  const rec = await runAgent(claim);
  return NextResponse.json(rec);
}
