import type { Task } from "../domain/task.js";

const TTL_MS = 120_000;
const MAX_ENTRIES = 2000;

/** Ответы по ключу идемпотентности (повтор того же POST). */
const completed = new Map<string, { exp: number; task: Task }>();

/** Параллельные запросы с тем же ключом ждут один INSERT. */
const inflight = new Map<string, Promise<Task>>();

function prune(): void {
  const now = Date.now();
  for (const [k, v] of completed) {
    if (v.exp <= now) completed.delete(k);
  }
  while (completed.size > MAX_ENTRIES) {
    const first = completed.keys().next().value;
    if (first) completed.delete(first);
    else break;
  }
}

export function getCompletedIdempotent(key: string): Task | undefined {
  prune();
  const e = completed.get(key);
  if (!e || e.exp <= Date.now()) {
    if (e) completed.delete(key);
    return undefined;
  }
  return e.task;
}

export function setCompletedIdempotent(key: string, task: Task): void {
  prune();
  completed.set(key, { exp: Date.now() + TTL_MS, task });
}

export function getInflightCreate(key: string): Promise<Task> | undefined {
  return inflight.get(key);
}

export function setInflightCreate(key: string, p: Promise<Task>): void {
  inflight.set(key, p);
}

export function deleteInflightCreate(key: string): void {
  inflight.delete(key);
}

export function isValidIdempotencyKey(key: string): boolean {
  return key.length >= 8 && key.length <= 128;
}
