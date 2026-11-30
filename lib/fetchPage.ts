import { createHash } from "node:crypto";
import { ALLOWED_HOSTS } from "./route";
import type { Snapshot } from "./types";

export class FetchError extends Error {
  constructor(public code: "timeout" | "http" | "redirect_blocked" | "too_large" | "network", msg: string) {
    super(msg);
  }
}

const MAX_BYTES = 3_000_000;
const UA = "Mozilla/5.0 (compatible; SahKah-verifier/1.0; +https://github.com/)";

/** Fetch an allowlisted page. Every redirect hop is re-checked against the allowlist. */
export async function fetchPage(url: string, timeoutMs = 12000): Promise<{ html: string; snapshot: Snapshot }> {
  const t0 = Date.now();
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    const host = new URL(current).hostname.toLowerCase();
    if (!ALLOWED_HOSTS[host]) throw new FetchError("redirect_blocked", `Redirect to non-allowlisted host ${host} was blocked.`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "en" },
        cache: "no-store",
      });
    } catch (e: unknown) {
      clearTimeout(timer);
      if ((e as Error).name === "AbortError") throw new FetchError("timeout", `Issuer page did not answer within ${timeoutMs / 1000}s.`);
      throw new FetchError("network", `Network error: ${(e as Error).message}`);
    }
    clearTimeout(timer);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new FetchError("http", `Redirect without location (HTTP ${res.status}).`);
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) throw new FetchError("http", `Issuer answered HTTP ${res.status}.`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new FetchError("too_large", "Page larger than 3 MB; not processed.");
    const html = buf.toString("utf8");
    return {
      html,
      snapshot: {
        fetchedAt: new Date().toISOString(),
        finalUrl: current,
        httpStatus: res.status,
        sha256: createHash("sha256").update(buf).digest("hex"),
        bytes: buf.byteLength,
        ms: Date.now() - t0,
      },
    };
  }
  throw new FetchError("redirect_blocked", "Too many redirects.");
}
