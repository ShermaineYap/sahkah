// Runs the live test cases against a deployed SahKah and writes evidence.
// Usage: node tests/live/run.mjs https://your-app.vercel.app tests/live/cases.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const [base, file] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(file, "utf8"));
mkdirSync("evidence", { recursive: true });
const rows = [];
for (const tc of cases) {
  const t0 = Date.now();
  const r = await fetch(`${base}/api/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tc.claim) });
  const j = await r.json();
  const ms = Date.now() - t0;
  const got = j.status;
  const pass = Array.isArray(tc.expect) ? tc.expect.includes(got) : got === tc.expect;
  rows.push({ id: tc.id, kind: tc.kind, what: tc.what, expect: tc.expect, got, rule: j.final?.rule, name: j.name?.score, title: j.title ? `${j.title.same ? "same" : "different"} @${j.title.confidence} (${j.title.kind})` : "-", ms, pass, caseId: j.id, reason: j.final?.reason });
  writeFileSync(`evidence/${tc.id}.json`, JSON.stringify({ test: tc, response: j }, null, 2));
  console.log(`${pass ? "PASS" : "FAIL"} ${tc.id} ${got} ${j.final?.rule} ${ms}ms`);
}
writeFileSync("evidence/summary.json", JSON.stringify(rows, null, 2));
const passed = rows.filter((r) => r.pass).length;
const med = rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
console.log(`\n${passed}/${rows.length} passed · median ${med} ms`);
