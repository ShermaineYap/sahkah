# Live test runner: drives a real headless browser (passes Vercel's bot checkpoint) and calls the API from the page.
import asyncio, json, sys, os, statistics
from playwright.async_api import async_playwright
BASE, FILE = sys.argv[1], sys.argv[2]
cases = json.load(open(FILE))
os.makedirs("evidence", exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        await pg.goto(BASE, wait_until="networkidle"); await pg.wait_for_selector("form", timeout=60000)
        rows = []
        for tc in cases:
            r = await pg.evaluate("""async (c) => { const t0=performance.now(); const r = await fetch('/api/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c)}); const j = await r.json(); return {j, ms: Math.round(performance.now()-t0), status: r.status}; }""", tc["claim"])
            j = r["j"]; got = j.get("status")
            exp = tc["expect"]; ok = got in exp if isinstance(exp, list) else got == exp
            t = j.get("title")
            rows.append({"id": tc["id"], "kind": tc["kind"], "what": tc["what"], "expect": exp, "got": got, "rule": (j.get("final") or {}).get("rule"),
                         "name": (j.get("name") or {}).get("score"), "title": f"{'same' if t['same'] else 'different'} @{t['confidence']} ({t['kind']})" if t else "-",
                         "ms": r["ms"], "pass": ok, "caseId": j.get("id"), "reason": (j.get("final") or {}).get("reason"), "titleReason": t and t.get("reason"), "model": t and t.get("model")})
            json.dump({"test": tc, "response": j}, open(f"evidence/{tc['id']}.json", "w"), indent=2)
            print(("PASS" if ok else "FAIL"), tc["id"], got, rows[-1]["rule"], rows[-1]["name"], rows[-1]["title"], f"{r['ms']}ms", flush=True)
        json.dump(rows, open("evidence/summary.json", "w"), indent=2)
        print(f"\n{sum(r['pass'] for r in rows)}/{len(rows)} passed · median {statistics.median(r['ms'] for r in rows)} ms")
        await b.close()
asyncio.run(main())
