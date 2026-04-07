import type { Request, Response, NextFunction } from "express";
import { TaskRepository } from "../repositories/taskRepository.js";
import {
  taskCreateSchema,
  taskListQuerySchema,
  taskUpdateSchema,
} from "../validation/taskSchemas.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  deleteInflightCreate,
  getCompletedIdempotent,
  getInflightCreate,
  isValidIdempotencyKey,
  setCompletedIdempotent,
  setInflightCreate,
} from "../services/createIdempotency.js";

export function createTaskController(repo: TaskRepository) {
  return {
    list: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const q = taskListQuerySchema.parse(req.query);
        const tasks = await repo.findMany(q);
        res.json({ data: tasks });
      } catch (e) {
        next(e);
      }
    },

    getById: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const task = await repo.findById(req.params.id!);
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        res.json({ data: task });
      } catch (e) {
        next(e);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = taskCreateSchema.parse(req.body);
        const rawKey = req.get("idempotency-key")?.trim() ?? "";
        const idem =
          rawKey && isValidIdempotencyKey(rawKey) ? rawKey : "";

        if (idem) {
          const done = getCompletedIdempotent(idem);
          if (done) {
            res.status(201).json({ data: done });
            return;
          }
          let p = getInflightCreate(idem);
          if (p) {
            const task = await p;
            res.status(201).json({ data: task });
            return;
          }
          p = repo.create(body);
          setInflightCreate(idem, p);
          p.finally(() => {
            deleteInflightCreate(idem);
          });
          try {
            const task = await p;
            setCompletedIdempotent(idem, task);
            res.status(201).json({ data: task });
          } catch (e) {
            next(e);
          }
          return;
        }

        const task = await repo.create(body);
        res.status(201).json({ data: task });
      } catch (e) {
        next(e);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = taskUpdateSchema.parse(req.body);
        const task = await repo.update(req.params.id!, body);
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        res.json({ data: task });
      } catch (e) {
        next(e);
      }
    },

    remove: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const ok = await repo.delete(req.params.id!);
        if (!ok) throw new AppError(404, "Task not found", "NOT_FOUND");
        res.status(204).send();
      } catch (e) {
        next(e);
      }
    },

    removeAll: async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const deleted = await repo.deleteAll();
        res.json({ data: { deleted } });
      } catch (e) {
        next(e);
      }
    },
  };
}
