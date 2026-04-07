import type { TaskPriority, TaskStatus } from "./types";

export const priorityLabel: Record<TaskPriority, string> = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
};

export const statusLabel: Record<TaskStatus, string> = {
  pending: "Ожидает",
  in_progress: "В работе",
  done: "Готово",
};
