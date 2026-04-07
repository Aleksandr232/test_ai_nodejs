import type { ApiErrorBody, Task, TaskPriority, TaskStatus } from "./types";

const base = "/api/v1";

/** Параллельные POST с одинаковым телом сливаются в один запрос (двойной submit / гонки). */
const inflightCreates = new Map<string, Promise<Task>>();

async function parseError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as ApiErrorBody;
    return j.error?.message ?? res.statusText;
  } catch {
    return res.statusText;
  }
}

export async function fetchMeta(): Promise<{
  llm: boolean;
  apiVersion: string;
  model?: string;
  llmCacheEnabled?: boolean;
}> {
  const res = await fetch(`${base}/meta`);
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as {
    data: {
      llm: boolean;
      apiVersion: string;
      model?: string;
      llmCacheEnabled?: boolean;
    };
  };
  return j.data;
}

export interface TaskFilters {
  status?: TaskStatus | "";
  priority?: TaskPriority | "";
  dueBefore?: string;
  dueAfter?: string;
  search?: string;
}

export async function fetchTasks(f: TaskFilters): Promise<Task[]> {
  const p = new URLSearchParams();
  if (f.status) p.set("status", f.status);
  if (f.priority) p.set("priority", f.priority);
  if (f.dueBefore) p.set("dueBefore", f.dueBefore);
  if (f.dueAfter) p.set("dueAfter", f.dueAfter);
  if (f.search?.trim()) p.set("search", f.search.trim());
  const res = await fetch(`${base}/tasks?${p.toString()}`);
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: Task[] };
  return j.data;
}

function stableCreateBody(body: {
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  category?: string | null;
}): string {
  return JSON.stringify({
    title: body.title,
    description: body.description ?? null,
    priority: body.priority,
    status: body.status,
    dueDate: body.dueDate ?? null,
    category: body.category ?? null,
  });
}

export async function createTask(
  body: {
    title: string;
    description: string | null;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string | null;
    category?: string | null;
  },
  opts?: { idempotencyKey?: string }
): Promise<Task> {
  const idem = opts?.idempotencyKey?.trim();
  /** Один ключ на сессию модалки + серверная идемпотентность; иначе — дедуп по телу. */
  const mapKey = idem ? `idem:${idem}` : stableCreateBody(body);

  const existing = inflightCreates.get(mapKey);
  if (existing) return existing;

  const payload = stableCreateBody(body);

  const promise = (async (): Promise<Task> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (idem) {
      headers["Idempotency-Key"] = idem;
    }
    const res = await fetch(`${base}/tasks`, {
      method: "POST",
      headers,
      body: payload,
    });
    if (!res.ok) throw new Error(await parseError(res));
    const j = (await res.json()) as { data: Task };
    return j.data;
  })();

  inflightCreates.set(mapKey, promise);
  promise.finally(() => {
    inflightCreates.delete(mapKey);
  });

  return promise;
}

export async function updateTask(
  id: string,
  body: Partial<{
    title: string;
    description: string | null;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string | null;
    category: string | null;
  }>
): Promise<Task> {
  const res = await fetch(`${base}/tasks/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: Task };
  return j.data;
}

export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`${base}/tasks/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res));
}

/** Удаляет все задачи в базе (в т.ч. подзадачи из ИИ — отдельные записи). */
export async function deleteAllTasks(): Promise<{ deleted: number }> {
  const res = await fetch(`${base}/tasks`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { deleted: number } };
  return j.data;
}

export async function suggestCategory(id: string): Promise<{ category: string }> {
  const res = await fetch(`${base}/tasks/${id}/llm/suggest-category`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { category: string } };
  return j.data;
}

export async function acceptCategory(id: string, category: string): Promise<Task> {
  const res = await fetch(`${base}/tasks/${id}/llm/accept-category`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: Task };
  return j.data;
}

export async function decomposeTask(
  id: string
): Promise<{ subtasks: Array<{ title: string; description?: string | null }> }> {
  const res = await fetch(`${base}/tasks/${id}/llm/decompose`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as {
    data: { subtasks: Array<{ title: string; description?: string | null }> };
  };
  return j.data;
}

export async function acceptSubtasks(
  id: string,
  payload: { apply: boolean; subtasks?: Array<{ title: string; description?: string | null; priority?: TaskPriority }> }
): Promise<{ applied: boolean; tasks?: Task[] }> {
  const res = await fetch(`${base}/tasks/${id}/llm/accept-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { applied: boolean; tasks?: Task[] } };
  return j.data;
}

export async function suggestPriority(
  id: string
): Promise<{ priority: TaskPriority; reason: string }> {
  const res = await fetch(`${base}/tasks/${id}/llm/suggest-priority`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { priority: TaskPriority; reason: string } };
  return j.data;
}

export async function acceptPriority(
  id: string,
  payload: { apply: boolean; priority?: TaskPriority }
): Promise<{ applied: boolean; task?: Task }> {
  const res = await fetch(`${base}/tasks/${id}/llm/accept-priority`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { applied: boolean; task?: Task } };
  return j.data;
}

export async function workloadSummary(): Promise<{ summary: string }> {
  const res = await fetch(`${base}/llm/workload-summary`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { data: { summary: string } };
  return j.data;
}
