import type { RowDataPacket } from "mysql2";
import { v4 as uuidv4 } from "uuid";
import type { Pool } from "mysql2/promise";
import type {
  Task,
  TaskCreateInput,
  TaskListQuery,
  TaskUpdateInput,
} from "../domain/task.js";

interface TaskRow extends RowDataPacket {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: Date | string | null;
  category: string | null;
  created_at: Date;
}

function mapRow(r: TaskRow): Task {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    priority: r.priority as Task["priority"],
    status: r.status as Task["status"],
    dueDate: r.due_date
      ? typeof r.due_date === "string"
        ? r.due_date.slice(0, 10)
        : r.due_date.toISOString().slice(0, 10)
      : null,
    category: r.category,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export class TaskRepository {
  constructor(private readonly pool: Pool) {}

  async findMany(q: TaskListQuery): Promise<Task[]> {
    const conditions: string[] = ["1=1"];
    const params: Record<string, string | undefined> = {};

    if (q.status) {
      conditions.push("status = :status");
      params.status = q.status;
    }
    if (q.priority) {
      conditions.push("priority = :priority");
      params.priority = q.priority;
    }
    if (q.dueBefore) {
      conditions.push("(due_date IS NOT NULL AND due_date <= :dueBefore)");
      params.dueBefore = q.dueBefore;
    }
    if (q.dueAfter) {
      conditions.push("(due_date IS NOT NULL AND due_date >= :dueAfter)");
      params.dueAfter = q.dueAfter;
    }
    if (q.search && q.search.trim()) {
      conditions.push(
        "(title LIKE :searchLike OR description LIKE :searchLike)"
      );
      params.searchLike = `%${q.search.trim()}%`;
    }

    const sql = `
      SELECT id, title, description, priority, status, due_date, category, created_at
      FROM tasks
      WHERE ${conditions.join(" AND ")}
      ORDER BY created_at DESC
    `;
    const [rows] = await this.pool.query<TaskRow[]>(sql, params);
    return rows.map(mapRow);
  }

  async findById(id: string): Promise<Task | null> {
    const sql = `
      SELECT id, title, description, priority, status, due_date, category, created_at
      FROM tasks WHERE id = :id
    `;
    const [rows] = await this.pool.query<TaskRow[]>(sql, { id });
    const r = rows[0];
    return r ? mapRow(r) : null;
  }

  async create(input: TaskCreateInput): Promise<Task> {
    const id = uuidv4();
    const sql = `
      INSERT INTO tasks (id, title, description, priority, status, due_date, category)
      VALUES (:id, :title, :description, :priority, :status, :dueDate, :category)
    `;
    await this.pool.query(sql, {
      id,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      status: input.status,
      dueDate: input.dueDate ?? null,
      category: input.category ?? null,
    });
    const created = await this.findById(id);
    if (!created) throw new Error("Failed to load created task");
    return created;
  }

  async update(id: string, input: TaskUpdateInput): Promise<Task | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const next = {
      title: input.title ?? existing.title,
      description:
        input.description !== undefined ? input.description : existing.description,
      priority: input.priority ?? existing.priority,
      status: input.status ?? existing.status,
      dueDate:
        input.dueDate !== undefined ? input.dueDate : existing.dueDate,
      category:
        input.category !== undefined ? input.category : existing.category,
    };

    const sql = `
      UPDATE tasks SET
        title = :title,
        description = :description,
        priority = :priority,
        status = :status,
        due_date = :dueDate,
        category = :category
      WHERE id = :id
    `;
    await this.pool.query(sql, {
      id,
      title: next.title,
      description: next.description,
      priority: next.priority,
      status: next.status,
      dueDate: next.dueDate,
      category: next.category,
    });
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const [res] = await this.pool.query(
      "DELETE FROM tasks WHERE id = :id",
      { id }
    );
    const affected = (res as { affectedRows: number }).affectedRows;
    return affected > 0;
  }

  /** Удаляет все задачи (в т.ч. «подзадачи» — отдельные строки без связи parent в БД). */
  async deleteAll(): Promise<number> {
    const [res] = await this.pool.query("DELETE FROM tasks");
    return (res as { affectedRows: number }).affectedRows;
  }

  async createMany(inputs: TaskCreateInput[]): Promise<Task[]> {
    const out: Task[] = [];
    for (const input of inputs) {
      out.push(await this.create(input));
    }
    return out;
  }
}
