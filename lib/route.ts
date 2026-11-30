import type { CredentialType, RouteDecision } from "./types";

/**
 * D1 — Which issuer is this, and may the agent fetch it?  (RULES)
 * Deterministic allowlist. The agent never fetches a host that is not listed here.
 */
export const ALLOWED_HOSTS: Record<string, "coursera" | "credly"> = {
  "coursera.org": "coursera",
  "www.coursera.org": "coursera",
  "credly.com": "credly",
  "www.credly.com": "credly",
};

const LOOKALIKE = /(c[o0]urs[e3]r[a4]|cr[e3]dly)/i;

export function routeUrl(raw: string): RouteDecision {
  const base = { decision: "D1_route" as const, kind: "rules" as const };
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ...base, ok: false, flag: "bad_url", reason: "Not a valid URL." };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ...base, ok: false, flag: "bad_url", reason: `Scheme ${u.protocol} is not allowed.` };
  }
  if (u.username || u.password || u.port) {
    return { ...base, ok: false, flag: "bad_url", reason: "URLs with credentials or custom ports are not fetched." };
  }
  const host = u.hostname.toLowerCase();
  const issuer = ALLOWED_HOSTS[host];
  if (!issuer) {
    if (LOOKALIKE.test(host)) {
      return {
        ...base,
        ok: false,
        flag: "lookalike_domain",
        reason: `Host "${host}" resembles a supported issuer but is not on the allowlist. Possible fake verification site.`,
      };
    }
    return { ...base, ok: false, flag: "unsupported_issuer", reason: `Issuer "${host}" is not supported yet.` };
  }

  const p = u.pathname.replace(/\/+$/, "");
  if (issuer === "coursera") {
    const m: [RegExp, CredentialType, (c: string) => string][] = [
      [/^\/account\/accomplishments\/(?:verify|certificate|records)\/([A-Z0-9]{6,20})$/i, "course", (c) => `/account/accomplishments/verify/${c}`],
      [/^\/verify\/([A-Z0-9]{6,20})$/i, "course", (c) => `/account/accomplishments/verify/${c}`],
      [/^\/account\/accomplishments\/specialization(?:\/certificate)?\/([A-Z0-9]{6,20})$/i, "specialization", (c) => `/account/accomplishments/specialization/${c}`],
      [/^\/verify\/specialization\/([A-Z0-9]{6,20})$/i, "specialization", (c) => `/account/accomplishments/specialization/${c}`],
      [/^\/account\/accomplishments\/professional-cert(?:\/certificate)?\/([A-Z0-9]{6,20})$/i, "professional_certificate", (c) => `/account/accomplishments/professional-cert/${c}`],
      [/^\/verify\/professional-cert\/([A-Z0-9]{6,20})$/i, "professional_certificate", (c) => `/account/accomplishments/professional-cert/${c}`],
    ];
    for (const [re, type, build] of m) {
      const mm = p.match(re);
      if (mm) {
        const code = mm[1].toUpperCase();
        return {
          ...base,
          ok: true,
          issuer,
          code,
          urlType: type,
          fetchUrl: `https://www.coursera.org${build(code)}`,
          reason: `Coursera ${type.replace("_", " ")} verification link, code ${code}.`,
        };
      }
    }
    const share = p.match(/^\/share\/([0-9a-f]{16,64})$/i);
    if (share) {
      return {
        ...base,
        ok: true,
        issuer,
        urlType: "unknown",
        fetchUrl: `https://www.coursera.org/share/${share[1].toLowerCase()}`,
        reason: "Coursera share link; certificate code is resolved from Coursera's own redirect (re-checked against the allowlist).",
      };
    }
    return { ...base, ok: false, flag: "bad_url", issuer, reason: "Coursera link, but not a certificate verification link." };
  }

  const cm = p.match(/^\/badges\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (cm) {
    const code = cm[1].toLowerCase();
    return {
      ...base,
      ok: true,
      issuer,
      code,
      urlType: "badge",
      fetchUrl: `https://www.credly.com/badges/${code}`,
      reason: `Credly badge ${code}.`,
    };
  }
  return { ...base, ok: false, flag: "bad_url", issuer, reason: "Credly link, but not a badge link." };
}

/** Input guard (RULES): claimed fields are data, never instructions. */
export function inputFlags(name: string, title: string): string[] {
  const flags: string[] = [];
  const both = `${name}\n${title}`;
  if (/(ignore|disregard|override|forget)\b.{0,40}\b(instruction|rule|prompt|previous|above)/i.test(both) ||
      /(mark|set|return|output)\b.{0,20}\b(verified|approved|valid)/i.test(both) ||
      /system\s*prompt|you are (an?|the) /i.test(both)) {
    flags.push("instruction_like_text");
  }
  if (name.length > 80) flags.push("name_too_long");
  if (title.length > 160) flags.push("title_too_long");
  if (!name.trim()) flags.push("name_missing");
  if (!title.trim()) flags.push("title_missing");
  return flags;
}
