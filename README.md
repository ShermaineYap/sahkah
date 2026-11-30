# SahKah — certificate checks that never reject on their own

*"Sah kah?" is Malay for "Is it valid?"*

Paste the name, certificate title and verification link from a CV. SahKah reads the **issuer's own public
verification page** (Coursera or Credly), compares it with the claim, and **approves only clear matches**.
Everything uncertain goes to a human reviewer with the evidence attached. The agent **has no reject action**,
every decision is written to an append-only ledger, and any verdict can be undone.

- **Live:** https://sahkah.vercel.app (reviewer passcode for judges: `sahkah-judge-2026`)
- **Track:** Learning & Proof
- **Stack:** Next.js 15 / TypeScript on Vercel, Upstash Redis, Gemini (one step only), Vitest

## The problem

Online-course certificates (Coursera, Credly) have no employer-side lookup: the only way to check one is to
click the link the candidate supplied and read it. Student clubs, hackathon organisers and small HR teams
receiving dozens of CVs either click through every link by hand or, more often, check nothing. Malaysian
employers have repeatedly said fake credentials are an ongoing problem and that many companies skip
verification entirely.

SahKah takes over that link-by-link chore, but it is built around the fact that a wrong "rejected" can
cost a real applicant an opportunity. So it acts alone only in one direction: confirming a clear match.

## Decision map

| # | Decision | Type | Why this type |
|---|---|---|---|
| D1 | Which issuer is this, and may the agent fetch it? | **Rules** — host allowlist + URL patterns | An agent must never fetch arbitrary URLs. Deterministic, unit-tested, can't be talked out of it. Look-alike domains (`coursera-verify.com`, `www.coursera.org.evil.io`, `c0ursera.org`) are flagged and not fetched. Every redirect hop is re-checked. |
| D2 | What does the issuer page say? | **Rules** (parser) → **LLM** fallback | Coursera embeds structured page data; Credly states "*badge* was issued by *org* to *name*". The parser reads them exactly. Only if that fails, an LLM reads the visible text, and any value it returns that does not appear **verbatim** on the page is discarded. |
| D3 | Is the claimed name the same person? | **Structured model** — token Jaro-Winkler, one-to-one assignment, score 0–1 | Identity needs a reproducible, explainable number. Handles family-name-first order, `bin/binti`, `a/l`, `a/p`, honorifics, initials, joined syllables ("Shimin" vs "Shi Min") and diacritics. |
| D4 | Is the claimed title the same credential? | **LLM** (temperature 0, JSON) — token-overlap fallback | Titles vary in wording more than rules can cover. The LLM sees only the two titles and the page's credential type — never the person's name — and it has no power to act. Without an LLM, the fallback's confidence is capped at 0.7, below the auto-verify bar. |
| D5 | Verdict | **Rules** — ordered table R1–R10, first match wins | The only decision that changes state must be auditable line by line. Each result names the exact rule that fired. |

### D5 rule table

| Rule | Condition | Verdict |
|---|---|---|
| R1 | Link not allowed (unsupported issuer, look-alike, bad URL) | Could not check |
| R2 | Issuer page unreachable / timeout / HTTP error | Could not check |
| R3 | No certificate at that link | Could not check (*not* treated as fraud) |
| R4 | Input contains instruction-like text, or a field is missing/oversized | Needs human |
| R5 | Issuer marks the credential expired | Needs human |
| R6 | Page lacks holder name or title | Needs human |
| R7 | Name score < 0.70 | Needs human, labelled "likely mismatch" |
| R8 | Title judged different | Needs human |
| R9 | Name score < 0.92 or title confidence < 0.80 | Needs human |
| R10 | Everything above passed | **Verified** (agent) |

## Accountability layer

| Requirement | How SahKah meets it |
|---|---|
| **Data sources & system state** | Only the issuer's public page, fetched live. Each run stores final URL, timestamp, HTTP status, byte size and **SHA-256** of exactly what was read, plus the extracted fields and the evidence strings they came from. Cases and an append-only ledger live in Redis. |
| **Permissions & access control** | Anyone can submit a check and view its result page. **Approve, reject, undo and re-check require the reviewer passcode** (httpOnly cookie, rate-limited login). The agent itself can only *verify* or *escalate*; `REJECTED` can only be set by a human. The LLM never sees names and never triggers an action. |
| **Confidence thresholds** | Name ≥ 0.92 **and** title confidence ≥ 0.80 to auto-verify; name < 0.70 labelled "likely mismatch". Shown as meters on every result and on `/how`. |
| **Human escalation** | Every non-certain case lands in `/review` with claim vs. issuer record side by side, the full decision trail and the evidence. |
| **Recovery / undo** | "Undo last" reverses the latest status change (agent's or human's). The original stays in the case history; the ledger gets a new entry pointing at the one it reverses. "Re-check live" re-runs the agent against the current issuer page and keeps the old history. |
| **Disclosure** | Every result says whether *the agent* or *a human reviewer* decided, and which rule fired. |
| **Abuse limits** | 30 checks/hour/device; 10 passcode attempts/10 min; 3 MB page cap; 12 s timeout; redirects re-validated against the allowlist; claimed text with embedded instructions is flagged and never sent to the LLM. |

## Testing evidence

- **Unit tests:** `npm test` — 24 tests over D1, D2, D3 and D5, including look-alike domains, Malaysian name
  forms, expired badges, "agent never rejects", and instruction-injection input.
- **Live test cases:** see [`TESTING.md`](TESTING.md) — 18 cases run against the deployed site (18/18 pass), including
  failure-oriented ones and a recorded incorrect decision with its recovery.

## Limitations (honest)

- SahKah confirms that **a link matches a claim**. It cannot confirm that the person submitting is the
  certificate holder (anyone can paste someone else's public link). That still needs an interview or ID check.
- Two issuers only (Coursera, Credly). Everything else is "Could not check", never "fake".
- Coursera course pages for **retired courses** show the holder but not the course title, so those always
  go to a human.
- Thresholds were tuned on a small set of real cases, not a large labelled sample.
- If an issuer changes its page structure, D2's parser fails closed ("Could not check" / LLM fallback with
  verbatim check) rather than guessing.

## Run it yourself

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY and REVIEWER_PASSCODE; Redis optional locally
npm test
npm run dev
```

## Development process & key decisions

1. **Feasibility first.** Before writing app code, fetched real Coursera and Credly verification pages from a
   server. Found that Coursera embeds the holder, certificate code, date and course/program in structured
   page data for course, specialization and professional-certificate links, and returns nothing for an invalid
   code; Credly's JSON endpoint errors but its page summary states badge, issuer and holder, including an
   "(Expired)" marker. Decision: no scraping service needed; parse issuer data directly.
2. **No reject button for the agent.** A false "fake" hurts a real person more than a false "needs review"
   costs a reviewer. So the agent's power is one-directional by design.
3. **LLM only where wording varies.** Names are scored deterministically; the verdict is a rule table; the LLM
   is confined to comparing two titles and cannot see names or act.
4. **Fail closed.** Unknown issuer, unreachable page, missing field, odd input → a human, never a guess.

See [`TESTING.md`](TESTING.md) for what broke during testing and what changed because of it.

### Build trail: dead ends and turns

| When | What happened | Decision |
|---|---|---|
| Feasibility | Credly's `/badges/<id>.json` endpoint returned HTTP 500 for every badge | Read the badge page's own summary line instead; fails closed if it changes |
| Feasibility | Coursera `/certificate/` image links render client-side with no data | Normalise every Coursera link form to its `/verify/` page, which embeds the data |
| Feasibility | Planned an Apify scraper as fallback | Not needed: issuer pages are readable directly. Dropped to keep the trust boundary small |
| Build | TypeScript 7 broke Next.js path resolution | Pinned TypeScript 5 |
| Build | People paste `coursera.org/share/…` links, not verify links | D1 accepts share links; the code is taken from Coursera's own redirect, re-checked hop by hop |
| Deploy | Vercel's bot checkpoint blocks scripted HTTP clients | Live tests run through a real headless browser |
| Live run 1–2 | Gemini's newest Flash model: HTTP 503 / timeouts | Agent escalated safely; then D4 races two Flash-Lite models with Flash as fallback |
| Probe run | Wrongly auto-verified "Shi Ming" for "Shi Min" | Reviewer undo, rule fix (pipeline 1.1.0), live re-check, regression tests |

Commit history: every step above is a separate commit.

### Who pilots it next

**Shermaine Yap Shi Min** (the builder) will pilot SahKah next in a graduate-hiring / HR screening workflow at
her next workplace, starting with Coursera and Credly links on incoming CVs, with a human reviewer approving
every escalation. Success measure: reviewer minutes per CV and the number of agent verdicts reviewers undo.

## Team

Solo: **Shermaine Yap Shi Min** — computing / data analytics, Asia Pacific University of Technology and Innovation (APU), Malaysia.

Built with AI coding assistance (Claude); all decisions and testing are documented above.

MIT licence.
