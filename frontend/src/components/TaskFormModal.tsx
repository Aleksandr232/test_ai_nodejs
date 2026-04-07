import { useEffect, useRef, useState } from "react";
import type { Task, TaskPriority, TaskStatus } from "../types";
import { priorityLabel, statusLabel } from "../labels";

interface Props {
  open: boolean;
  initial: Task | null;
  onClose: () => void;
  onSubmit: (
    values: {
      title: string;
      description: string | null;
      priority: TaskPriority;
      status: TaskStatus;
      dueDate: string | null;
      category: string | null;
    },
    meta?: { idempotencyKey?: string }
  ) => Promise<void>;
}

const empty = {
  title: "",
  description: "",
  priority: "medium" as TaskPriority,
  status: "pending" as TaskStatus,
  dueDate: "",
  category: "",
};

export function TaskFormModal({ open, initial, onClose, onSubmit }: Props) {
  const [v, setV] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** Синхронная защита от двойного submit (двойной клик, повтор Enter до ре-рендера). */
  const submitLock = useRef(false);
  const prevOpen = useRef(false);
  /** Один ключ на открытие «Новая задача» — сервер не создаст дубликаты при повторных POST. */
  const createIdempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (open && !prevOpen.current) {
      submitLock.current = false;
    }
    prevOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!initial) {
      createIdempotencyKeyRef.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    } else {
      createIdempotencyKeyRef.current = null;
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (initial) {
      setV({
        title: initial.title,
        description: initial.description ?? "",
        priority: initial.priority,
        status: initial.status,
        dueDate: initial.dueDate ?? "",
        category: initial.category ?? "",
      });
    } else {
      setV(empty);
    }
  }, [open, initial]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (submitLock.current) return;
    setErr(null);
    if (!v.title.trim()) {
      setErr("Укажите название");
      return;
    }
    submitLock.current = true;
    setSaving(true);
    try {
      const values = {
        title: v.title.trim(),
        description: v.description.trim() ? v.description.trim() : null,
        priority: v.priority,
        status: v.status,
        dueDate: v.dueDate ? v.dueDate : null,
        category: v.category.trim() ? v.category.trim() : null,
      };
      await onSubmit(
        values,
        !initial && createIdempotencyKeyRef.current
          ? { idempotencyKey: createIdempotencyKeyRef.current }
          : undefined
      );
      onClose();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Ошибка сохранения");
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>{initial ? "Редактировать задачу" : "Новая задача"}</h2>
        {err ? <div className="error-banner">{err}</div> : null}
        <form
          onSubmit={handleSubmit}
          className="form-grid"
          autoComplete="off"
          style={{ pointerEvents: saving ? "none" : undefined }}
        >
          <div className="field">
            <label htmlFor="tf-title">Название</label>
            <input
              id="tf-title"
              value={v.title}
              onChange={(e) => setV({ ...v, title: e.target.value })}
              required
              maxLength={500}
            />
          </div>
          <div className="field">
            <label htmlFor="tf-desc">Описание</label>
            <textarea
              id="tf-desc"
              className="textarea-input"
              rows={6}
              placeholder="Подробности, контекст, ссылки…"
              value={v.description}
              onChange={(e) => setV({ ...v, description: e.target.value })}
              spellCheck
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
            <div className="field">
              <label htmlFor="tf-p">Приоритет</label>
              <select
                id="tf-p"
                value={v.priority}
                onChange={(e) =>
                  setV({ ...v, priority: e.target.value as TaskPriority })
                }
              >
                {(Object.keys(priorityLabel) as TaskPriority[]).map((k) => (
                  <option key={k} value={k}>
                    {priorityLabel[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tf-s">Статус</label>
              <select
                id="tf-s"
                value={v.status}
                onChange={(e) =>
                  setV({ ...v, status: e.target.value as TaskStatus })
                }
              >
                {(Object.keys(statusLabel) as TaskStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {statusLabel[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
            <div className="field">
              <label htmlFor="tf-d">Срок (дата)</label>
              <input
                id="tf-d"
                type="date"
                value={v.dueDate}
                onChange={(e) => setV({ ...v, dueDate: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tf-cat">Категория</label>
              <input
                id="tf-cat"
                value={v.category}
                onChange={(e) => setV({ ...v, category: e.target.value })}
                maxLength={200}
                placeholder="вручную или через ИИ"
              />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : null}
              Сохранить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
