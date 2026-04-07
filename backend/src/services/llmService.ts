import OpenAI from "openai";
import { config } from "../config/env.js";
import type { Task, TaskPriority } from "../domain/task.js";
import { stableTasksFingerprint, withLlmCache } from "./llmCache.js";

function getClient(): OpenAI | null {
  if (!config.openaiApiKey) return null;
  return new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl || undefined,
  });
}

export function isLlmConfigured(): boolean {
  return Boolean(config.openaiApiKey);
}

function extractJsonObject(text: string): string {
  const t = text.trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON object in response");
  return t.slice(start, end + 1);
}

async function chatJson(system: string, user: string): Promise<unknown> {
  const client = getClient();
  if (!client) throw new Error("LLM not configured");

  const completion = await client.chat.completions.create({
    model: config.openaiModel,
    temperature: 0.2,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const raw = completion.choices[0]?.message?.content ?? "";
  const jsonStr = extractJsonObject(raw);
  return JSON.parse(jsonStr) as unknown;
}

const systemCategorize = `You are a task assistant. Given a task title and description, suggest ONE short category or tag (2-40 characters, Russian or English).
Respond ONLY with valid JSON: {"category": "..."} — no markdown, no extra text.`;

const systemDecompose = `You are a task assistant. Break a complex task into 3-8 small actionable subtasks.
Respond ONLY with valid JSON: {"subtasks": [{"title": "...", "description": "optional"}]} — titles required, descriptions optional.`;

const systemPriority = `You are a task assistant. Suggest priority for a task: low, medium, or high — based on title, description, and due date if any.
Respond ONLY with valid JSON: {"priority": "low"|"medium"|"high", "reason": "short explanation in Russian"}`;

const systemWorkload = `You are a task assistant. You receive a JSON snapshot of all user tasks. Write a concise natural-language summary in Russian:
overdue tasks, upcoming deadlines, workload distribution, 1-2 practical tips.
Respond with plain text (not JSON), max ~400 words.`;

export async function suggestCategory(title: string, description: string | null): Promise<{ category: string }> {
  const user = JSON.stringify({ title, description: description ?? "" });
  return withLlmCache("categorize", user, async () => {
    const data = await chatJson(systemCategorize, user);
    const obj = data as { category?: unknown };
    const cat = typeof obj.category === "string" ? obj.category.trim() : "";
    if (!cat || cat.length > 200) throw new Error("Invalid category from LLM");
    return { category: cat };
  });
}

export async function decomposeTask(
  title: string,
  description: string | null
): Promise<{ subtasks: Array<{ title: string; description?: string | null }> }> {
  const user = JSON.stringify({ title, description: description ?? "" });
  return withLlmCache("decompose", user, async () => {
    const data = await chatJson(systemDecompose, user);
    const obj = data as { subtasks?: unknown };
    if (!Array.isArray(obj.subtasks)) throw new Error("Invalid subtasks from LLM");
    const subtasks = obj.subtasks
      .map((s) => {
        const o = s as { title?: unknown; description?: unknown };
        const t = typeof o.title === "string" ? o.title.trim() : "";
        if (!t) return null;
        const d =
          o.description === undefined || o.description === null
            ? null
            : String(o.description);
        return { title: t.slice(0, 500), description: d ? d.slice(0, 2000) : null };
      })
      .filter(Boolean) as Array<{ title: string; description: string | null }>;
    if (subtasks.length === 0) throw new Error("Empty subtasks from LLM");
    return { subtasks };
  });
}

export async function suggestPriority(
  title: string,
  description: string | null,
  dueDate: string | null
): Promise<{ priority: TaskPriority; reason: string }> {
  const user = JSON.stringify({
    title,
    description: description ?? "",
    dueDate: dueDate ?? null,
  });
  return withLlmCache("priority", user, async () => {
    const data = await chatJson(systemPriority, user);
    const obj = data as { priority?: unknown; reason?: unknown };
    const p = obj.priority;
    if (p !== "low" && p !== "medium" && p !== "high") {
      throw new Error("Invalid priority from LLM");
    }
    const reason =
      typeof obj.reason === "string" ? obj.reason.trim() : "Без пояснения";
    return { priority: p, reason: reason.slice(0, 500) };
  });
}

export async function workloadSummary(tasks: Task[]): Promise<{ summary: string }> {
  const client = getClient();
  if (!client) throw new Error("LLM not configured");

  const sorted = [...tasks].sort((a, b) => a.id.localeCompare(b.id));
  const snapshot = sorted.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate,
    category: t.category,
    createdAt: t.createdAt,
  }));

  const fingerprint = stableTasksFingerprint(snapshot);

  return withLlmCache("workload", fingerprint, async () => {
    const user = `Tasks JSON:\n${JSON.stringify(snapshot, null, 0)}`;

    const completion = await client.chat.completions.create({
      model: config.openaiModel,
      temperature: 0.3,
      messages: [
        { role: "system", content: systemWorkload },
        { role: "user", content: user },
      ],
    });
    const summary = (completion.choices[0]?.message?.content ?? "").trim();
    if (!summary) throw new Error("Empty summary from LLM");
    return { summary: summary.slice(0, 8000) };
  });
}
