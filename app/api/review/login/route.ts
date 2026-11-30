import { NextResponse } from "next/server";
import { checkPasscode, setReviewerCookie } from "@/lib/auth";
import { rateLimit } from "@/lib/store";
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (!(await rateLimit(`login:${ip}`, 10, 600))) return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  const { passcode } = await req.json().catch(() => ({ passcode: "" }));
  if (!checkPasscode(String(passcode || ""))) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  await setReviewerCookie();
  return NextResponse.json({ ok: true });
}
