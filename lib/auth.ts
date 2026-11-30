import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "sahkah_reviewer";
const token = (p: string) => createHash("sha256").update(`sahkah:${p}`).digest("hex");

export function passcodeConfigured() {
  return !!process.env.REVIEWER_PASSCODE;
}
export function checkPasscode(p: string) {
  const want = process.env.REVIEWER_PASSCODE;
  if (!want) return false;
  const a = Buffer.from(token(p)), b = Buffer.from(token(want));
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function setReviewerCookie() {
  (await cookies()).set(COOKIE, token(process.env.REVIEWER_PASSCODE!), { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 8 });
}
export async function isReviewer() {
  const want = process.env.REVIEWER_PASSCODE;
  if (!want) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  return v === token(want);
}
