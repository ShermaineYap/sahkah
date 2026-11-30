import type { CredentialType, Extraction, Issuer } from "./types";

/**
 * D2 — What does the issuer's page actually say?  (RULES-based parser; LLM fallback lives in llm.ts)
 * Only reads data the issuer itself embedded in its public page.
 */

type Json = Record<string, unknown>;

function decodeEntities(s: string): string {
  return s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export function apolloState(html: string): Json | null {
  const i = html.indexOf("window.__APOLLO_STATE__");
  if (i < 0) return null;
  const j = html.indexOf("{", i);
  if (j < 0) return null;
  // Find the matching closing brace, respecting strings.
  let depth = 0, inStr = false, esc = false;
  for (let k = j; k < html.length; k++) {
    const c = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(j, k + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function collect(o: unknown, out: Json[] = []): Json[] {
  if (Array.isArray(o)) o.forEach((x) => collect(x, out));
  else if (o && typeof o === "object") {
    const r = o as Json;
    if (typeof r.__typename === "string") out.push(r);
    Object.values(r).forEach((v) => collect(v, out));
  }
  return out;
}

const iso = (ms: unknown) => (typeof ms === "number" ? new Date(ms).toISOString().slice(0, 10) : undefined);

export function extractCoursera(html: string, code: string, urlType: CredentialType): Extraction {
  const base = { decision: "D2_extract" as const, kind: "rules" as const };
  const state = apolloState(html);
  if (!state) {
    return { ...base, found: false, credentialType: "unknown", reason: "Page carried no embedded certificate data.", evidence: [] };
  }
  const objs = collect(state);
  const byType = (t: string) => objs.filter((o) => o.__typename === t);
  const profile = byType("AccomplishmentsSignatureTrackProfile")[0];
  const evidence: string[] = [];

  let holderName: string | undefined;
  if (profile) {
    holderName = [profile.firstName, profile.middleName, profile.lastName]
      .filter((x) => typeof x === "string" && x.trim())
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    evidence.push(`signatureTrackProfile: firstName="${profile.firstName}"${profile.middleName ? ` middleName="${profile.middleName}"` : ""} lastName="${profile.lastName}"`);
  }

  let title: string | undefined;
  let credentialType: CredentialType = "unknown";
  let issuedAt: string | undefined;
  let codeSeen = false;

  const vc = byType("AccomplishmentsVCMembership").find((o) => String(o.certificateCode).toUpperCase() === code);
  if (vc) {
    codeSeen = true;
    credentialType = "course";
    issuedAt = iso(vc.grantedAt);
    evidence.push(`vcMembership: certificateCode="${vc.certificateCode}" grantedAt=${vc.grantedAt}`);
    const course = byType("Course_Course")[0];
    if (course && typeof course.name === "string") {
      title = course.name;
      evidence.push(`course: name="${course.name}" slug="${course.slug}"`);
    }
  }

  const cert = byType("CertificateV1").find((o) => String(o.verifyCode).toUpperCase() === code);
  const spec = byType("AccomplishmentsOnDemandSpecialization")[0];
  if (cert && spec) {
    codeSeen = true;
    issuedAt = iso(cert.grantedAt);
    title = typeof spec.name === "string" ? spec.name : undefined;
    const meta = Object.entries(spec).find(([k]) => k.startsWith("metadata"))?.[1] as Json | undefined;
    const desc = typeof meta?.certificateDescription === "string" ? meta.certificateDescription : "";
    credentialType =
      urlType === "professional_certificate" || /professional certificate/i.test(desc)
        ? "professional_certificate"
        : "specialization";
    evidence.push(`certificate: verifyCode="${cert.verifyCode}" grantedAt=${cert.grantedAt}`);
    evidence.push(`program: name="${spec.name}"${desc ? ` description mentions "${/professional certificate/i.test(desc) ? "Professional Certificate" : "Specialization"}"` : ""}`);
  }

  if (!codeSeen) {
    return {
      ...base,
      found: false,
      credentialType: "unknown",
      reason: `Coursera returned no certificate for code ${code}. The code may be wrong, revoked, or for a different certificate type.`,
      evidence,
    };
  }
  return {
    ...base,
    found: true,
    holderName,
    title,
    credentialType,
    issuedAt,
    issuerOrg: "Coursera",
    reason:
      !holderName ? "Certificate found but holder name missing on page." :
      !title ? "Certificate and holder found, but the page does not state the course title (course may be retired)." :
      "Holder, title and date read from Coursera's own page data.",
    evidence,
  };
}

export function extractCredly(html: string): Extraction {
  const base = { decision: "D2_extract" as const, kind: "rules" as const };
  const m = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i);
  if (!m) return { ...base, found: false, credentialType: "unknown", reason: "Credly returned no badge for this ID.", evidence: [] };
  const og = decodeEntities(m[1]);
  const mm = og.match(/^(.*) was issued by (.*) to (.*?)\.?$/);
  if (!mm) return { ...base, found: false, credentialType: "badge", reason: "Badge page found but summary line not in the expected form.", evidence: [og] };
  let title = mm[1].trim();
  const expired = /\(Expired\)\s*$/i.test(title);
  title = title.replace(/\s*\(Expired\)\s*$/i, "");
  return {
    ...base,
    found: true,
    holderName: mm[3].trim(),
    title,
    credentialType: "badge",
    expired,
    issuerOrg: mm[2].trim(),
    reason: expired ? "Badge found but Credly marks it as EXPIRED." : "Holder, badge and issuing organisation read from Credly's page.",
    evidence: [`og:title="${og}"`],
  };
}

export function extract(issuer: Issuer, html: string, code: string, urlType: CredentialType): Extraction {
  return issuer === "coursera" ? extractCoursera(html, code, urlType) : extractCredly(html);
}

/** Visible page text, used only for the LLM fallback and its verbatim check. */
export function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}
