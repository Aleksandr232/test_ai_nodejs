import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Корень репозитория при запуске из `backend/` (`src/config` → `../../..`). */
const repoEnv = path.join(__dirname, "../../../.env");
const backendEnv = path.join(__dirname, "../../.env");

if (fs.existsSync(repoEnv)) {
  dotenv.config({ path: repoEnv });
} else if (fs.existsSync(backendEnv)) {
  dotenv.config({ path: backendEnv });
} else {
  dotenv.config();
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? "development",
  db: {
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "todo",
    password: process.env.DB_PASSWORD ?? "todo",
    database: process.env.DB_NAME ?? "todo",
  },
  /** Ключ OpenAI или JWT из панели Timeweb Cloud (AI-агенты → ключи доступа). */
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  /**
   * Базовый URL OpenAI-совместимого API (без завершающего слэша).
   * Пример Timeweb: https://agent.timeweb.cloud/api/v1/cloud-ai/agents/{agent_id}/v1
   * Если пусто — используется api.openai.com.
   */
  openaiBaseUrl: (process.env.OPENAI_BASE_URL ?? "").trim().replace(/\/+$/, ""),
  /** Имя модели (Timeweb / OpenAI-совместимый API). */
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-5.4",
  /** Кеш ответов LLM в памяти процесса (снижает расход токенов). Выключить: LLM_CACHE_ENABLED=0 */
  llmCacheEnabled: process.env.LLM_CACHE_ENABLED !== "0",
  /** TTL записей кеша, мс (по умолчанию 1 час). */
  llmCacheTtlMs: Number(process.env.LLM_CACHE_TTL_MS ?? 3_600_000),
  /** Максимум записей; при переполнении удаляется часть старых. */
  llmCacheMaxEntries: Math.max(10, Number(process.env.LLM_CACHE_MAX_ENTRIES ?? 500)),
  corsOrigin: process.env.CORS_ORIGIN ?? "*",
};

