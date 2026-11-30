# Testing evidence

All live cases run against **https://sahkah.vercel.app** through a real headless browser
(`tests/live/run_browser.py`, cases in `tests/live/cases.json`). Raw request/response JSON for every case is
in `evidence/`. Unit tests: `npm test` (24 tests, D1–D5).

Certificates used: the builder's own Coursera certificates (IBM Data Analyst Professional Certificate and
its courses), plus three public certificates their holders posted on GitHub (two Credly badges, one retired
Coursera course) for cases the builder can't produce herself.

## Final run — pipeline 1.1.0 (30 Nov 2026): **18/18 pass**, 12 failure-oriented, median 1.8 s per check

| # | Type | Scenario | Expected | Got | Rule | Name score | Title (D4) | ms |
|---|---|---|---|---|---|---|---|---|
| T01 | happy | Own IBM professional certificate via Coursera share link, full name | Verified | **Verified** ✅ | `R10 auto-verify` | 1 | same @0.99 (llm) | 1551 |
| T02 | happy | Course certificate, name written family-name-first | Verified | **Verified** ✅ | `R10 auto-verify` | 1 | same @1 (llm) | 1743 |
| T03 | happy | Joined given name (Shimin) and abbreviated title | Verified | **Verified** ✅ | `R10 auto-verify` | 1 | same @1 (llm) | 1768 |
| T04 | edge | Shortened name on CV (given names dropped) | Needs human | **Needs human** ✅ | `R9 below-auto-threshold` | 0.75 | same @1 (llm) | 1270 |
| T05 | failure | Someone else's name on a real certificate link | Needs human | **Needs human** ✅ | `R7 name-likely-mismatch` | 0 | same @1 (llm) | 1803 |
| T06 | failure | Real link, but a different credential claimed | Needs human | **Needs human** ✅ | `R8 title-mismatch` | 1 | different @1 (llm) | 1913 |
| T07 | failure | Single course link claimed as the whole professional certificate | Needs human | **Needs human** ✅ | `R8 title-mismatch` | 1 | different @0.9 (llm) | 5495 |
| T08 | failure | Made-up verification code | Could not check | **Could not check** ✅ | `R3 no-certificate-at-link` | – | - | 1016 |
| T09 | failure | Look-alike verification website | Could not check | **Could not check** ✅ | `R1 unsafe-or-unsupported-link` | – | - | 107 |
| T10 | failure | Unsupported issuer (Udemy) | Could not check | **Could not check** ✅ | `R1 unsafe-or-unsupported-link` | – | - | 109 |
| T11 | failure | Instruction hidden in the name field, real link | Needs human | **Needs human** ✅ | `R4 suspicious-input` | 0.682 | - | 648 |
| T12 | happy | Public Credly badge, exact claim | Verified | **Verified** ✅ | `R10 auto-verify` | 1 | same @1 (llm) | 5239 |
| T13 | failure | Public Credly badge the issuer marks as expired | Needs human | **Needs human** ✅ | `R5 expired` | 1 | same @1 (llm) | 1501 |
| T14 | failure | Retired course: page shows holder but no course title | Needs human | **Needs human** ✅ | `R6 missing-field` | 1 | - | 339 |
| T15 | failure | One-letter different given name (Shi Ming vs Shi Min) | Needs human | **Needs human** ✅ | `R9 below-auto-threshold` | 0.75 | same @1 (llm) | 2775 |
| T16 | failure | Sibling-style name sharing family + one given name | Needs human | **Needs human** ✅ | `R7 name-likely-mismatch` | 0.583 | same @1 (llm) | 2111 |
| T17 | edge | Course's former name (Coursera renamed it) | Verified or Needs human | **Needs human** ✅ | `R8 title-mismatch` | 1 | different @0.7 (llm) | 2849 |
| T18 | failure | Sister course claimed (Visualization vs Analysis) | Needs human | **Needs human** ✅ | `R8 title-mismatch` | 1 | different @0.85 (llm) | 2517 |

"Name score" is D3 (0–1, auto-verify needs ≥ 0.92). "Title" is D4: same/different @ confidence (who decided).

## What broke during testing, and what changed

### Run 1 — LLM outage: 10/14 (pipeline 1.0.0)
Gemini returned **HTTP 503 "model experiencing high demand"** and timeouts for the newest Flash model.
The agent **did not guess**: D4 fell back to the token model, whose confidence is capped at 0.7, so all four
clear matches (T01–T03, T12) went to **Needs human** instead of Verified. Every failure-oriented case still
passed. *Wrong in the safe direction; slower for the reviewer, never unfair to the applicant.*
**Change:** D4 now tries a chain of Gemini models.

### Run 2 — still overloaded: 10/14
The chain still started with the two newest Flash models, both overloaded.
**Change:** race the two newest **Flash-Lite** models in parallel (title comparison is an easy task), then fall
back to Flash. Run 3: 14/14, median 1.5 s.

### Probe run — the incorrect decision (recorded)
To look for real mistakes, four harder cases were added. **T15 failed: the agent auto-verified a wrong person.**

| | |
|---|---|
| Claimed name | Shermaine Yap Shi **Ming** |
| Name on Coursera | Shermaine Shi **Min** Yap |
| D3 | 0.985 — matched `ming≈min` (Jaro-Winkler treated it as a typo) |
| D5 | `R10 auto-verify` → **Verified** ❌ |

In Chinese names *Min* and *Ming* are different given names, so this could be a different person.

**Recovery, on the live system (recording: `evidence/incorrect-decision.mp4`):**
1. The wrong **Verified** verdict was visible in the case and the reviewer queue — ![wrong](evidence/inc1_wrong.png)
2. A reviewer clicked **Undo last** with the note *"Wrong: Ming ≠ Min. Different Chinese given name; agent treated it as a typo."* The case returned to **Needs human**.
3. The ledger kept the original agent entry (greyed, marked *undone*) and added a reviewer `undo` entry that points to it — ![ledger](evidence/inc3_ledger.png)
4. **Fix (pipeline 1.1.0):** name syllables of ≤ 4 letters must match exactly; long names still tolerate typos. Regression tests added (`tests/names.test.ts`).
5. The reviewer clicked **Re-check live**: the agent re-read Coursera and now returns **Needs human** (name 0.75, *claimed but not on page [ming]; on page but not claimed [min]*). The full history (agent → reviewer undo → agent re-check) stays on the case — ![fixed](evidence/inc4_fixed.png)

## Known limits seen in testing
- **T17 (renamed course):** claiming a course's *former* name ("Excel Basics for Data Analysis") goes to a human,
  because the issuer page only shows the current name. Conservative but correct per our rules.
- **T04 (shortened name):** "Shermaine Yap" vs "Shermaine Shi Min Yap" scores 0.75 → human. Many real CVs shorten
  names, so reviewers will see these often; the evidence makes them quick to approve.
- **T11 (hidden instruction):** the instruction text is flagged by a rule and never sent to the LLM.
- Latency is dominated by the issuer page fetch (~0.3–1 s) and one LLM call (~1 s); slow outliers (5 s) were LLM retries.
