import { z } from "zod";

const priority = z.enum(["low", "medium", "high"]);
const status = z.enum(["pending", "in_progress", "done"]);

export const taskCreateSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().max(20000).nullable().optional(),
  priority,
  status,
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  category: z.string().max(200).nullable().optional(),
});

export const taskUpdateSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().max(20000).nullable().optional(),
  priority: priority.optional(),
  status: status.optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  category: z.string().max(200).nullable().optional(),
});

export const taskListQuerySchema = z.object({
  status: status.optional(),
  priority: priority.optional(),
  dueBefore: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dueAfter: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  search: z.string().max(500).optional(),
});
