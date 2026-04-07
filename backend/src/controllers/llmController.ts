import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { TaskRepository } from "../repositories/taskRepository.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  decomposeTask,
  isLlmConfigured,
  suggestCategory,
  suggestPriority,
  workloadSummary,
} from "../services/llmService.js";
import { taskCreateSchema } from "../validation/taskSchemas.js";

const acceptCategorySchema = z.object({
  category: z.string().min(1).max(200),
});

const acceptSubtasksSchema = z.object({
  apply: z.boolean(),
  subtasks: z
    .array(
      z.object({
        title: z.string().min(1).max(500),
        description: z.string().max(2000).nullable().optional(),
        priority: z.enum(["low", "medium", "high"]).optional(),
      })
    )
    .optional(),
});

const acceptPrioritySchema = z.object({
  apply: z.boolean(),
  priority: z.enum(["low", "medium", "high"]).optional(),
});

export function createLlmController(repo: TaskRepository) {
  function guardLlm(_req: Request, _res: Response, next: NextFunction) {
    if (!isLlmConfigured()) {
      next(new AppError(503, "LLM is not configured (set OPENAI_API_KEY)", "LLM_DISABLED"));
    } else {
      next();
    }
  }

  return {
    guardLlm,

    suggestCategory: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const task = await repo.findById(req.params.id!);
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        const result = await suggestCategory(task.title, task.description);
        res.json({ data: result });
      } catch (e) {
        next(e);
      }
    },

    acceptCategory: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = acceptCategorySchema.parse(req.body);
        const task = await repo.update(req.params.id!, {
          category: body.category,
        });
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        res.json({ data: task });
      } catch (e) {
        next(e);
      }
    },

    decompose: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const task = await repo.findById(req.params.id!);
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        const result = await decomposeTask(task.title, task.description);
        res.json({ data: result });
      } catch (e) {
        next(e);
      }
    },

    acceptSubtasks: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = acceptSubtasksSchema.parse(req.body);
        if (!body.apply) {
          return res.json({ data: { applied: false } });
        }
        const parent = await repo.findById(req.params.id!);
        if (!parent) throw new AppError(404, "Task not found", "NOT_FOUND");
        const list = body.subtasks;
        if (!list?.length) {
          throw new AppError(400, "subtasks required when apply is true", "VALIDATION_ERROR");
        }
        const created = await repo.createMany(
          list.map((s) =>
            taskCreateSchema.parse({
              title: s.title,
              description: s.description ?? null,
              priority: s.priority ?? parent.priority,
              status: "pending",
              dueDate: parent.dueDate ?? null,
              category: parent.category,
            })
          )
        );
        res.status(201).json({ data: { applied: true, tasks: created } });
      } catch (e) {
        next(e);
      }
    },

    suggestPriority: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const task = await repo.findById(req.params.id!);
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        const result = await suggestPriority(
          task.title,
          task.description,
          task.dueDate
        );
        res.json({ data: result });
      } catch (e) {
        next(e);
      }
    },

    acceptPriority: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = acceptPrioritySchema.parse(req.body);
        if (!body.apply) {
          return res.json({ data: { applied: false } });
        }
        const p = body.priority;
        if (!p) {
          throw new AppError(400, "priority required when apply is true", "VALIDATION_ERROR");
        }
        const task = await repo.update(req.params.id!, { priority: p });
        if (!task) throw new AppError(404, "Task not found", "NOT_FOUND");
        res.json({ data: { applied: true, task } });
      } catch (e) {
        next(e);
      }
    },

    workload: async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const tasks = await repo.findMany({});
        const result = await workloadSummary(tasks);
        res.json({ data: result });
      } catch (e) {
        next(e);
      }
    },
  };
}
