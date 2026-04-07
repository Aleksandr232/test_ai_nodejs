import { createApp } from "./app.js";
import { config } from "./config/env.js";

const app = createApp();
const host = process.env.HOST ?? "0.0.0.0";
app.listen(config.port, host, () => {
  console.log(`API listening on http://${host}:${config.port}`);
});
