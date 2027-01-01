import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";

import loginRouter from "./routes/login.js";
import registrationRouter from "./routes/registration.js";
import tasksRouter from "./routes/tasks.js";
import groupsRouter from "./routes/groups.js";
import tasklistsRouter from "./routes/index.js";
import schedulerRouter from "./routes/scheduler.js";
import { startScheduler } from "./scheduler.js";

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is not set. Add it to backend/.env (see .env.example).");
  process.exit(1);
}

const app = express();

app.use(express.json());

// FRONTEND_URL may be a comma-separated list of allowed origins; if it is not
// set, any origin is allowed. Auth uses a Bearer token, not cookies.
const allowedOrigins = process.env.FRONTEND_URL?.split(",").map((o) => o.trim());
app.use(cors({ origin: allowedOrigins?.length ? allowedOrigins : "*" }));

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Routes
app.use("/", registrationRouter); // POST /auth/register
app.use("/", loginRouter); // POST /auth/login, GET /auth/me
app.use("/tasks", tasksRouter);
app.use("/groups", groupsRouter);
app.use("/tasklists", tasklistsRouter);
app.use("/scheduler", schedulerRouter);

// Unknown routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Errors thrown by middleware (e.g. malformed JSON bodies)
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }
  console.error(err);
  return res.status(err.status ?? 500).json({ error: "Server Error" });
});

const PORT = process.env.PORT ?? 3001;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  startScheduler();
}

export default app;
