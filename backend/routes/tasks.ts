import express, { Request, Response } from "express";
import prisma from "../db.js";
import {
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/authenticate.js";

const router = express.Router();

// Every task route needs a valid JWT; tasks are always scoped to that user.
router.use(authenticateToken);

const PRIORITIES = ["High", "Medium", "Low"];

function parseId(param: string) {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function currentUserId(req: Request) {
  return (req as AuthenticatedRequest).user!.user_id;
}

// Returns the task only if it belongs to the logged-in user.
async function findOwnedTask(id: number, user_id: number) {
  return prisma.task.findFirst({ where: { id, user_id } });
}

// GET /tasks?completed=true|false
router.get("/", async (req: Request, res: Response) => {
  try {
    const user_id = currentUserId(req);
    const completedParam = req.query.completed as string | undefined;

    const where = {
      user_id,
      deleted_at: null,
      ...(completedParam === "true" && { completed: true }),
      ...(completedParam === "false" && { completed: false }),
    };

    const tasks = await prisma.task.findMany({
      where,
      orderBy: { created_at: "desc" },
      include: { task_list: { select: { id: true, title: true } } },
    });

    return res.json(tasks);
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return res.status(500).json({ error: "Failed to fetch tasks" });
  }
});

// POST /tasks - create task
router.post("/", async (req: Request, res: Response) => {
  const user_id = currentUserId(req);
  const {
    title,
    description,
    deadline,
    start_time,
    end_time,
    task_list_id,
    priority,
    category,
  } = (req.body ?? {}) as {
      title?: string;
      description?: string;
      priority?: string;
      category?: string;
      deadline?: string | null;
      start_time?: string | null;
      end_time?: string | null;
      task_list_id?: number | null;
    };

  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }

  if (priority !== undefined && !PRIORITIES.includes(priority)) {
    return res
      .status(400)
      .json({ error: "priority must be 'High', 'Medium' or 'Low'" });
  }

  for (const [name, value] of Object.entries({ deadline, start_time, end_time })) {
    if (value && Number.isNaN(new Date(value).getTime())) {
      return res.status(400).json({ error: `${name} is not a valid date` });
    }
  }

  try {
    if (task_list_id) {
      const list = await prisma.taskList.findFirst({
        where: { id: task_list_id, user_id, deleted_at: null },
      });
      if (!list) return res.status(404).json({ error: "Task list not found" });
    }

    if (start_time && end_time) {
      if (new Date(start_time) >= new Date(end_time)) {
        return res
          .status(400)
          .json({ error: "Start time must be before end time" });
      }

      if (task_list_id) {
        const conflictQuery = await prisma.task.findFirst({
          where: {
            task_list_id,
            deleted_at: null,
            start_time: { lt: new Date(end_time) },
            end_time: { gt: new Date(start_time) },
          },
        });

        if (conflictQuery) {
          return res.status(409).json({
            error: "Task time conflicts with an existing task in the same list",
            conflictQuery,
          });
        }
      }
    }

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        description,
        deadline: deadline ? new Date(deadline) : null,
        start_time: start_time ? new Date(start_time) : null,
        end_time: end_time ? new Date(end_time) : null,
        task_list_id: task_list_id ?? null,
        user_id,
        priority: priority ?? "Medium",
        category: category?.trim() || null,
        status: "pending",
      },
    });
    return res.status(201).json(task);
  } catch (error) {
    console.error("Error creating task:", error);
    return res.status(500).json({ error: "Failed to create task" });
  }
});

// GET /tasks/today
router.get("/today", async (req: Request, res: Response) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const tasks = await prisma.task.findMany({
      where: {
        user_id: currentUserId(req),
        deleted_at: null,
        start_time: { gte: todayStart, lte: todayEnd },
      },
    });
    return res.json(tasks);
  } catch (error) {
    console.error("Error fetching today's tasks:", error);
    return res.status(500).json({ error: "Failed to fetch today's tasks" });
  }
});

// GET /tasks/upcoming
router.get("/upcoming", async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const tasks = await prisma.task.findMany({
      where: {
        user_id: currentUserId(req),
        deleted_at: null,
        start_time: { gte: now, lte: in7Days },
      },
    });
    return res.json(tasks);
  } catch (error) {
    console.error("Error fetching upcoming tasks:", error);
    return res.status(500).json({ error: "Failed to fetch upcoming tasks" });
  }
});

// GET /tasks/overdue
router.get("/overdue", async (req: Request, res: Response) => {
  try {
    const tasks = await prisma.task.findMany({
      where: {
        user_id: currentUserId(req),
        deleted_at: null,
        completed: false,
        deadline: { lt: new Date() },
      },
    });
    return res.json(tasks);
  } catch (error) {
    console.error("Error fetching overdue tasks:", error);
    return res.status(500).json({ error: "Failed to fetch overdue tasks" });
  }
});

// GET /tasks/search?q=study
router.get("/search", async (req: Request, res: Response) => {
  const { q } = req.query as { q?: string };
  if (!q) return res.status(400).json({ error: "Search query is required" });

  try {
    const tasks = await prisma.task.findMany({
      where: {
        user_id: currentUserId(req),
        deleted_at: null,
        title: { contains: q, mode: "insensitive" },
      },
    });
    return res.json(tasks);
  } catch (error) {
    console.error("Error searching tasks:", error);
    return res.status(500).json({ error: "Failed to search tasks" });
  }
});

// PATCH /tasks/:id/complete
router.patch("/:id/complete", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    const task = await prisma.task.update({
      where: { id },
      data: { completed: true, status: "done" },
    });
    return res.json(task);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to mark task as completed" });
  }
});

// PATCH /tasks/:id/status (toggle)
router.patch("/:id/status", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  const { completed } = (req.body ?? {}) as { completed?: boolean };
  if (typeof completed !== "boolean") {
    return res.status(400).json({ error: "completed must be boolean" });
  }

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    const task = await prisma.task.update({
      where: { id },
      data: { completed, status: completed ? "done" : "pending" },
    });
    return res.json(task);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to update task status" });
  }
});

// PATCH /tasks/:id/reschedule
router.patch("/:id/reschedule", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  const { start_time, end_time, deadline } = (req.body ?? {}) as {
    start_time?: string;
    end_time?: string;
    deadline?: string;
  };

  if (start_time && end_time && new Date(start_time) >= new Date(end_time)) {
    return res
      .status(400)
      .json({ error: "Start time must be before end time" });
  }

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    const task = await prisma.task.update({
      where: { id },
      data: {
        ...(start_time && { start_time: new Date(start_time) }),
        ...(end_time && { end_time: new Date(end_time) }),
        ...(deadline && { deadline: new Date(deadline) }),
        status: "pending",
      },
    });
    return res.json(task);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to reschedule task" });
  }
});

// DELETE /tasks/:id (soft delete)
router.delete("/:id", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    await prisma.task.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return res.json({ message: "Task deleted successfully" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to delete task" });
  }
});

// DELETE /tasks/:id/permanent
router.delete("/:id/permanent", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    await prisma.task.delete({ where: { id } });
    return res.json({ message: "Task permanently deleted" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to permanently delete task" });
  }
});

// PATCH /tasks/:id/restore
router.patch("/:id/restore", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    const task = await prisma.task.update({
      where: { id },
      data: { deleted_at: null, status: "pending" },
    });
    return res.json({ message: "Task restored", task });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to restore task" });
  }
});

// PATCH /tasks/:id/list_type
router.patch("/:id/list_type", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task id" });

  const { list_type } = (req.body ?? {}) as {
    list_type?: "daily" | "weekly" | null;
  };
  const valid = ["daily", "weekly", null];

  if (!valid.includes(list_type ?? null)) {
    return res
      .status(400)
      .json({ error: "list_type must be 'daily', 'weekly', or null" });
  }

  try {
    if (!(await findOwnedTask(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task not found" });
    }
    const task = await prisma.task.update({
      where: { id },
      data: { list_type: list_type ?? null },
    });
    return res.json(task);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to update list type" });
  }
});

export default router;
