import express from "express";
import cors from "cors";
import { config } from "./config/env.js";
import { pool } from "./db/pool.js";
import { TaskRepository } from "./repositories/taskRepository.js";
import { apiV1Router } from "./routes/v1/index.js";
import { errorHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();
  app.use(
    cors({
      origin: config.corsOrigin === "*" ? true : config.corsOrigin,
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const repo = new TaskRepository(pool);

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1", apiV1Router(repo));

  app.use(errorHandler);
  return app;
}
