import { Redis } from "@upstash/redis";
import type { CaseRecord, LedgerEntry } from "./types";

/**
 * Storage: Upstash Redis when configured (production), in-memory otherwise (local dev).
 * The ledger is append-only: entries are pushed, never edited or deleted.
 */

// Vercel's storage integrations name these with a configurable prefix; accept any of them.
const envEnding = (suffix: string) => Object.entries(process.env).find(([k, v]) => k.endsWith(suffix) && v)?.[1];
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || envEnding("_REST_API_URL");
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || envEnding("_REST_API_TOKEN");
const redis = url && token ? new Redis({ url, token }) : null;
// Every key is namespaced so the database can be shared with other projects safely.
const K = (k: string) => `sahkah:${k}`;

export const persistent = !!redis;

type Mem = { cases: Map<string, CaseRecord>; index: string[]; ledger: LedgerEntry[]; hits: Map<string, number[]> };
const g = globalThis as unknown as { __sahkah?: Mem };
const mem: Mem = (g.__sahkah ??= { cases: new Map(), index: [], ledger: [], hits: new Map() });

export async function saveCase(c: CaseRecord, isNew: boolean) {
  if (redis) {
    await redis.set(K(`case:${c.id}`), c);
    if (isNew) await redis.lpush(K("cases"), c.id);
  } else {
    mem.cases.set(c.id, structuredClone(c));
    if (isNew) mem.index.unshift(c.id);
  }
}

export async function getCase(id: string): Promise<CaseRecord | null> {
  if (redis) return (await redis.get<CaseRecord>(K(`case:${id}`))) ?? null;
  const c = mem.cases.get(id);
  return c ? structuredClone(c) : null;
}

export async function listCases(limit = 100): Promise<CaseRecord[]> {
  const ids = redis ? await redis.lrange<string>(K("cases"), 0, limit - 1) : mem.index.slice(0, limit);
  const out = await Promise.all(ids.map((id) => getCase(id)));
  return out.filter(Boolean) as CaseRecord[];
}

export async function appendLedger(e: LedgerEntry) {
  if (redis) await redis.rpush(K("ledger"), e);
  else mem.ledger.push(e);
}

export async function readLedger(): Promise<LedgerEntry[]> {
  if (redis) return await redis.lrange<LedgerEntry>(K("ledger"), 0, -1);
  return [...mem.ledger];
}

/** Sliding-window rate limit per key. Returns true if allowed. */
export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  if (redis) {
    const k = K(`rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`);
    const n = await redis.incr(k);
    if (n === 1) await redis.expire(k, windowSec);
    return n <= max;
  }
  const now = Date.now();
  const arr = (mem.hits.get(key) || []).filter((t) => now - t < windowSec * 1000);
  arr.push(now);
  mem.hits.set(key, arr);
  return arr.length <= max;
}

export function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
