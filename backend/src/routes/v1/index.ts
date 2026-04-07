import { Router } from "express";
import { config } from "../../config/env.js";
import type { TaskRepository } from "../../repositories/taskRepository.js";
import { tasksRouter } from "./tasks.js";
import { createLlmController } from "../../controllers/llmController.js";
import { isLlmConfigured } from "../../services/llmService.js";

export function apiV1Router(repo: TaskRepository): Router {
  const r = Router();
  const lc = createLlmController(repo);

  r.get("/meta", (_req, res) => {
    res.json({
      data: {
        llm: isLlmConfigured(),
        apiVersion: "v1",
        model: config.openaiModel,
        llmCacheEnabled: config.llmCacheEnabled,
      },
    });
  });

  r.use("/tasks", tasksRouter(repo));
  r.post("/llm/workload-summary", lc.guardLlm, lc.workload);

  return r;
}
