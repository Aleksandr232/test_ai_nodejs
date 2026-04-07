import { createHash } from "node:crypto";
import { config } from "../config/env.js";

/** Версия схемы кеша — при смене промптов увеличьте, чтобы не отдавать старые ответы. */
const CACHE_SCHEMA = "v1";

interface Entry {
  exp: number;
  json: string;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

function hash(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function makeKey(namespace: string, fingerprint: string): string {
  return hash(`${CACHE_SCHEMA}:${namespace}:${fingerprint}`);
}

function evictIfNeeded(): void {
  const max = config.llmCacheMaxEntries;
  if (store.size < max) return;
  const drop = Math.max(1, Math.ceil(max * 0.15));
  let n = 0;
  for (const k of store.keys()) {
    store.delete(k);
    if (++n >= drop) break;
  }
}

function get<T>(key: string): T | null {
  const e = store.get(key);
  if (!e) return null;
  if (Date.now() > e.exp) {
    store.delete(key);
    return null;
  }
  try {
    return JSON.parse(e.json) as T;
  } catch {
    store.delete(key);
    return null;
  }
}

function set(key: string, value: unknown): void {
  evictIfNeeded();
  store.set(key, {
    exp: Date.now() + config.llmCacheTtlMs,
    json: JSON.stringify(value),
  });
}

/**
 * Кеширует результат LLM по ключу (namespace + fingerprint).
 * Одинаковые параллельные запросы сливаются в один вызов API (дедупликация).
 */
export async function withLlmCache<T>(
  namespace: string,
  fingerprint: string,
  compute: () => Promise<T>
): Promise<T> {
  const key = makeKey(namespace, fingerprint);

  if (config.llmCacheEnabled) {
    const hit = get<T>(key);
    if (hit !== null) return hit;
  }

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = (async () => {
    const v = await compute();
    if (config.llmCacheEnabled) {
      set(key, v);
    }
    return v;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, p);
  return p as Promise<T>;
}

export function stableTasksFingerprint(tasks: unknown): string {
  return hash(JSON.stringify(tasks));
}
