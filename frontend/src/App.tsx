import { useCallback, useEffect, useRef, useState } from "react";
import type { Task, TaskPriority, TaskStatus } from "./types";
import * as api from "./api";
import { TaskFormModal } from "./components/TaskFormModal";
import { TaskCard } from "./components/TaskCard";

export function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [llm, setLlm] = useState(false);

  const [status, setStatus] = useState<TaskStatus | "">("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [dueBefore, setDueBefore] = useState("");
  const [dueAfter, setDueAfter] = useState("");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);

  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const [workload, setWorkload] = useState<string | null>(null);
  const [workloadLoading, setWorkloadLoading] = useState(false);

  /** Защита от повторного вызова сохранения до завершения предыдущего. */
  const saveLock = useRef(false);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await api.fetchTasks({
          status: status || undefined,
          priority: priority || undefined,
          dueBefore: dueBefore || undefined,
          dueAfter: dueAfter || undefined,
          search: search || undefined,
        });
        setTasks(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Ошибка загрузки");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [status, priority, dueBefore, dueAfter, search]
  );

  useEffect(() => {
    void api
      .fetchMeta()
      .then((m) => setLlm(m.llm))
      .catch(() => setLlm(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleWorkload() {
    setWorkloadLoading(true);
    setError(null);
    try {
      const r = await api.workloadSummary();
      setWorkload(r.summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сводки");
    } finally {
      setWorkloadLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="app-title">Интеллектуальный менеджер задач</h1>
          <p className="app-sub">
            CRUD, фильтры и поиск на сервере. Функции ИИ доступны при настройке{" "}
            <code>OPENAI_API_KEY</code> на бэкенде.
          </p>
        </div>
        <div className="toolbar">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditTask(null);
              setFormOpen(true);
            }}
          >
            + Новая задача
          </button>
          {llm ? (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={workloadLoading}
              onClick={() => void handleWorkload()}
            >
              {workloadLoading ? <span className="spinner" /> : null}
              Сводка нагрузки (ИИ)
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-danger"
            disabled={loading}
            onClick={() => setConfirmDeleteAll(true)}
            title="Удалить все задачи в базе, включая подзадачи из ИИ"
          >
            Удалить все
          </button>
        </div>
      </header>

      {error ? <div className="error-banner">{error}</div> : null}

      <section className="filters" aria-label="Фильтры">
        <div className="field">
          <label htmlFor="f-search">Поиск</label>
          <input
            id="f-search"
            placeholder="Название или описание"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="f-st">Статус</label>
          <select
            id="f-st"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus | "")}
          >
            <option value="">Все</option>
            <option value="pending">Ожидает</option>
            <option value="in_progress">В работе</option>
            <option value="done">Готово</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-pr">Приоритет</label>
          <select
            id="f-pr"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority | "")}
          >
            <option value="">Все</option>
            <option value="low">Низкий</option>
            <option value="medium">Средний</option>
            <option value="high">Высокий</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-d1">Срок до</label>
          <input
            id="f-d1"
            type="date"
            value={dueBefore}
            onChange={(e) => setDueBefore(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="f-d2">Срок от</label>
          <input
            id="f-d2"
            type="date"
            value={dueAfter}
            onChange={(e) => setDueAfter(e.target.value)}
          />
        </div>
      </section>

      {workload ? (
        <div className="workload-panel">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong>Сводка нагрузки</strong>
            <button type="button" className="btn btn-ghost" onClick={() => setWorkload(null)}>
              Скрыть
            </button>
          </div>
          <pre>{workload}</pre>
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Загрузка…</p>
      ) : tasks.length === 0 ? (
        <p className="muted">Задач не найдено. Создайте первую или ослабьте фильтры.</p>
      ) : (
        <div className="task-grid">
          {tasks.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              llmEnabled={llm}
              onChanged={() => void load({ silent: true })}
              onEdit={(x) => {
                setEditTask(x);
                setFormOpen(true);
              }}
              onAskDelete={(x) => setDeleteTask(x)}
            />
          ))}
        </div>
      )}

      <TaskFormModal
        key={editTask ? editTask.id : "new"}
        open={formOpen}
        initial={editTask}
        onClose={() => {
          setFormOpen(false);
          setEditTask(null);
        }}
        onSubmit={async (values, meta) => {
          if (saveLock.current) return;
          saveLock.current = true;
          try {
            if (editTask) {
              await api.updateTask(editTask.id, values);
            } else {
              await api.createTask(
                values,
                meta?.idempotencyKey
                  ? { idempotencyKey: meta.idempotencyKey }
                  : undefined
              );
            }
            await load({ silent: true });
          } finally {
            saveLock.current = false;
          }
        }}
      />

      {confirmDeleteAll ? (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteAll(false)} role="presentation">
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog">
            <h2>Удалить все задачи?</h2>
            <p className="muted">
              Будут удалены <strong>все</strong> задачи в базе, включая подзадачи, созданные через ИИ.
              Текущие фильтры на список не влияют — очищается вся таблица.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDeleteAll(false)}>
                Отмена
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  try {
                    await api.deleteAllTasks();
                    setConfirmDeleteAll(false);
                    setWorkload(null);
                    await load({ silent: true });
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Ошибка удаления");
                    setConfirmDeleteAll(false);
                  }
                }}
              >
                Удалить всё
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTask ? (
        <div className="modal-backdrop" onClick={() => setDeleteTask(null)} role="presentation">
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog">
            <h2>Удалить задачу?</h2>
            <p className="muted">{deleteTask.title}</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteTask(null)}>
                Отмена
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  try {
                    await api.deleteTask(deleteTask.id);
                    setDeleteTask(null);
                    await load({ silent: true });
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Ошибка удаления");
                    setDeleteTask(null);
                  }
                }}
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
