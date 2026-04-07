import { Router } from "express";
import type { TaskRepository } from "../../repositories/taskRepository.js";
import { createTaskController } from "../../controllers/taskController.js";
import { createLlmController } from "../../controllers/llmController.js";

export function tasksRouter(repo: TaskRepository): Router {
  const r = Router();
  const tc = createTaskController(repo);
  const lc = createLlmController(repo);

  r.get("/", tc.list);
  r.delete("/", tc.removeAll);
  r.get("/:id", tc.getById);
  r.post("/", tc.create);
  r.put("/:id", tc.update);
  r.delete("/:id", tc.remove);

  r.post("/:id/llm/suggest-category", lc.guardLlm, lc.suggestCategory);
  r.post("/:id/llm/accept-category", lc.acceptCategory);
  r.post("/:id/llm/decompose", lc.guardLlm, lc.decompose);
  r.post("/:id/llm/accept-subtasks", lc.acceptSubtasks);
  r.post("/:id/llm/suggest-priority", lc.guardLlm, lc.suggestPriority);
  r.post("/:id/llm/accept-priority", lc.acceptPriority);

  return r;
}
