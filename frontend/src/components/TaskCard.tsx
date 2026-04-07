import { useRef, useState } from "react";
import type { Task, TaskPriority } from "../types";
import { priorityLabel, statusLabel } from "../labels";
import * as api from "../api";

interface Props {
  task: Task;
  llmEnabled: boolean;
  onChanged: () => void;
  onEdit: (t: Task) => void;
  onAskDelete: (t: Task) => void;
}

export function TaskCard({
  task,
  llmEnabled,
  onChanged,
  onEdit,
  onAskDelete,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [catSuggest, setCatSuggest] = useState<string | null>(null);
  const [showCat, setShowCat] = useState(false);

  const [subtasks, setSubtasks] = useState<
    Array<{ title: string; description: string; priority: TaskPriority }>
  >([]);
  const [showSub, setShowSub] = useState(false);

  const [prioSuggest, setPrioSuggest] = useState<{
    priority: TaskPriority;
    reason: string;
  } | null>(null);
  const [showPrio, setShowPrio] = useState(false);

  const opLock = useRef(false);

  async function run(name: string, fn: () => Promise<void>) {
    if (opLock.current) return;
    opLock.current = true;
    setErr(null);
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusy(null);
      opLock.current = false;
    }
  }

  return (
    <article className="task-card">
      {err ? <div className="error-banner">{err}</div> : null}
      <div className="task-top">
        <div>
          <h3 className="task-title">{task.title}</h3>
          {task.description ? (
            <p className="task-desc">{task.description}</p>
          ) : null}
        </div>
        <div className="badges">
          <span className={`badge badge-p-${task.priority}`}>
            {priorityLabel[task.priority]}
          </span>
          <span className={`badge badge-s-${task.status}`}>
            {statusLabel[task.status]}
          </span>
          {task.category ? (
            <span className="badge">{task.category}</span>
          ) : null}
        </div>
      </div>
      <div className="muted">
        Срок: {task.dueDate ?? "—"} · Создано:{" "}
        {new Date(task.createdAt).toLocaleString("ru-RU")}
      </div>
      <div className="divider" />
      <div className="task-actions">
        <button type="button" className="btn btn-ghost" onClick={() => onEdit(task)}>
          Изменить
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => onAskDelete(task)}
        >
          Удалить
        </button>
        {llmEnabled ? (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={() =>
                run("cat", async () => {
                  const r = await api.suggestCategory(task.id);
                  setCatSuggest(r.category);
                  setShowCat(true);
                })
              }
            >
              {busy === "cat" ? <span className="spinner" /> : null}
              ИИ: категория
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={() =>
                run("dec", async () => {
                  const r = await api.decomposeTask(task.id);
                  setSubtasks(
                    r.subtasks.map((s) => ({
                      title: s.title,
                      description: s.description ?? "",
                      priority: task.priority,
                    }))
                  );
                  setShowSub(true);
                })
              }
            >
              {busy === "dec" ? <span className="spinner" /> : null}
              ИИ: подзадачи
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={() =>
                run("prio", async () => {
                  const r = await api.suggestPriority(task.id);
                  setPrioSuggest(r);
                  setShowPrio(true);
                })
              }
            >
              {busy === "prio" ? <span className="spinner" /> : null}
              ИИ: приоритет
            </button>
          </>
        ) : null}
      </div>

      {showCat && catSuggest ? (
        <div className="llm-block">
          <strong>Предложение категории:</strong> {catSuggest}
          <div className="task-actions" style={{ marginTop: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                run("acc-cat", async () => {
                  await api.acceptCategory(task.id, catSuggest);
                  setShowCat(false);
                  onChanged();
                })
              }
            >
              Принять
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowCat(false)}
            >
              Отклонить
            </button>
          </div>
        </div>
      ) : null}

      {showPrio && prioSuggest ? (
        <div className="llm-block">
          <strong>Приоритет:</strong> {priorityLabel[prioSuggest.priority]}
          <div className="muted" style={{ marginTop: "0.35rem" }}>
            {prioSuggest.reason}
          </div>
          <div className="task-actions" style={{ marginTop: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                run("acc-prio", async () => {
                  await api.acceptPriority(task.id, {
                    apply: true,
                    priority: prioSuggest.priority,
                  });
                  setShowPrio(false);
                  onChanged();
                })
              }
            >
              Применить
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowPrio(false)}
            >
              Закрыть
            </button>
          </div>
        </div>
      ) : null}

      {showSub ? (
        <div className="llm-block">
          <strong>Подзадачи (можно отредактировать перед созданием):</strong>
          <div className="form-grid" style={{ marginTop: "0.65rem" }}>
            {subtasks.map((s, i) => (
              <div key={i} className="subtask-card-inner">
                <input
                  className="field-input-inline"
                  style={{ width: "100%", marginBottom: 6 }}
                  value={s.title}
                  onChange={(e) => {
                    const next = [...subtasks];
                    next[i] = { ...next[i]!, title: e.target.value };
                    setSubtasks(next);
                  }}
                />
                <textarea
                  className="textarea-input"
                  style={{ width: "100%" }}
                  rows={3}
                  placeholder="Описание подзадачи (необязательно)"
                  value={s.description}
                  onChange={(e) => {
                    const next = [...subtasks];
                    next[i] = { ...next[i]!, description: e.target.value };
                    setSubtasks(next);
                  }}
                />
                <select
                  value={s.priority}
                  onChange={(e) => {
                    const next = [...subtasks];
                    next[i] = {
                      ...next[i]!,
                      priority: e.target.value as TaskPriority,
                    };
                    setSubtasks(next);
                  }}
                >
                  {(Object.keys(priorityLabel) as TaskPriority[]).map((k) => (
                    <option key={k} value={k}>
                      {priorityLabel[k]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="task-actions" style={{ marginTop: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                run("acc-sub", async () => {
                  await api.acceptSubtasks(task.id, {
                    apply: true,
                    subtasks: subtasks.map((s) => ({
                      title: s.title.trim(),
                      description: s.description.trim() || null,
                      priority: s.priority,
                    })),
                  });
                  setShowSub(false);
                  onChanged();
                })
              }
            >
              Создать подзадачи
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowSub(false)}
            >
              Отмена
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
