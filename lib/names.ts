import type { NameMatch } from "./types";

/**
 * D3 — Is the claimed name the same person as the page's holder?  (STRUCTURED MODEL)
 * Deterministic, explainable similarity score in [0,1]. No LLM: a person's identity
 * should not depend on a model's mood.
 *
 * Handles Malaysian naming: any token order (Chinese family-name-first),
 * patronymic particles (bin/binti/a/l/a/p/s/o/d/o), honorifics, initials,
 * split or joined syllables ("Shi Min" vs "Shimin"), and diacritics.
 */

const PARTICLES = new Set([
  "bin", "binti", "bte", "bt", "bn", "binte", "al", "ap", "so", "do",
  "dr", "mr", "mrs", "ms", "miss", "madam", "puan", "encik", "cik", "ir", "ts", "prof",
  "dato", "datuk", "datin", "tan", "sri", "haji", "hj", "hajjah", "hjh", "tun", "tunku", "tengku", "raja",
]);
// "tan" is also a common surname — only drop it as a title when followed by "sri".

export function tokens(name: string): string[] {
  let s = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  s = s.replace(/\b(a\/l|a\/p|s\/o|d\/o)\b/g, " ");
  s = s.replace(/\btan\s+sri\b/g, " ");
  s = s.replace(/[^a-z\s]/g, " ");
  return s
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !(PARTICLES.has(t) && t !== "tan"));
}

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  const la = a.length, lb = b.length;
  if (!la || !lb) return 0;
  const range = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1);
  const ma = new Array(la).fill(false), mb = new Array(lb).fill(false);
  let m = 0;
  for (let i = 0; i < la; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(lb, i + range + 1); j++) {
      if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break; }
    }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < la; i++) {
    if (!ma[i]) continue;
    while (!mb[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (m / la + m / lb + (m - t / 2) / m) / 3;
  let p = 0;
  while (p < Math.min(4, la, lb) && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

function tokenSim(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length === 1 || b.length === 1) return a[0] === b[0] ? 0.85 : 0; // initial
  // Short syllables (common in Chinese, Tamil and Malay names) must match exactly:
  // "Min" vs "Ming" or "Wei" vs "Way" are different names, not typos. (Found in live test P1.)
  if (a.length <= 4 && b.length <= 4) return 0;
  const s = jaroWinkler(a, b);
  return s >= 0.88 ? s : 0; // below this, treat as different words
}

/** Expand joined syllables: page "shimin" can match claimed "shi"+"min" and vice versa. */
function mergeJoined(x: string[], y: string[]): string[] {
  const ySet = new Set(y);
  const out: string[] = [];
  for (let i = 0; i < x.length; i++) {
    if (i + 1 < x.length && ySet.has(x[i] + x[i + 1]) && !ySet.has(x[i])) {
      out.push(x[i] + x[i + 1]);
      i++;
    } else out.push(x[i]);
  }
  return out;
}

export function nameMatch(claimed: string, onPage: string): NameMatch {
  let c = tokens(claimed);
  let p = tokens(onPage);
  c = mergeJoined(c, p);
  p = mergeJoined(p, c);
  const base = { decision: "D3_name" as const, kind: "structured_model" as const, claimedTokens: c, pageTokens: p };
  if (!c.length || !p.length) return { ...base, score: 0, reason: "One of the names is empty after normalisation." };

  // Greedy one-to-one assignment, best pairs first.
  const pairs: [number, number, number][] = [];
  c.forEach((a, i) => p.forEach((b, j) => pairs.push([tokenSim(a, b), i, j])));
  pairs.sort((x, y) => y[0] - x[0]);
  const usedC = new Set<number>(), usedP = new Set<number>();
  let S = 0;
  const matched: string[] = [];
  for (const [s, i, j] of pairs) {
    if (s <= 0 || usedC.has(i) || usedP.has(j)) continue;
    usedC.add(i); usedP.add(j); S += s;
    matched.push(c[i] === p[j] ? c[i] : `${c[i]}≈${p[j]}`);
  }
  const precision = S / c.length; // how much of the claim is on the page
  const recall = S / p.length; // how much of the page name was claimed
  const score = Math.round(((precision + recall) / 2) * 1000) / 1000;
  const extraC = c.filter((_, i) => !usedC.has(i));
  const extraP = p.filter((_, j) => !usedP.has(j));
  const parts = [`matched [${matched.join(", ") || "none"}]`];
  if (extraC.length) parts.push(`claimed but not on page [${extraC.join(", ")}]`);
  if (extraP.length) parts.push(`on page but not claimed [${extraP.join(", ")}]`);
  return { ...base, score, reason: parts.join("; ") };
}
