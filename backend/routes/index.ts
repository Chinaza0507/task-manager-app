import express, { Request, Response } from "express";
import prisma from "../db.js";
import {
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/authenticate.js";

// Task lists ("folders") belonging to the logged-in user.
const router = express.Router();
router.use(authenticateToken);

function currentUserId(req: Request) {
  return (req as AuthenticatedRequest).user!.user_id;
}

function parseId(param: string) {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Returns the list only if it belongs to the user and isn't deleted.
function findOwnedList(id: number, user_id: number) {
  return prisma.taskList.findFirst({ where: { id, user_id, deleted_at: null } });
}

// GET /tasklists
router.get("/", async (req: Request, res: Response) => {
  try {
    const lists = await prisma.taskList.findMany({
      where: { user_id: currentUserId(req), deleted_at: null },
      orderBy: [{ pinned: "desc" }, { created_at: "desc" }],
      include: {
        _count: { select: { tasks: { where: { deleted_at: null } } } },
      },
    });
    return res.json(lists);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to retrieve task lists" });
  }
});

// POST /tasklists
router.post("/", async (req: Request, res: Response) => {
  const { title, description } = (req.body ?? {}) as {
    title?: string;
    description?: string;
  };
  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }

  try {
    const taskList = await prisma.taskList.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        user_id: currentUserId(req),
      },
    });
    return res.status(201).json(taskList);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Tasks list creation failed" });
  }
});

// PATCH /tasklists/:id (rename, describe, pin)
router.patch("/:id", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task list id" });

  const { title, description, pinned } = (req.body ?? {}) as {
    title?: string;
    description?: string | null;
    pinned?: boolean;
  };
  if (title !== undefined && !title.trim()) {
    return res.status(400).json({ error: "Title cannot be empty" });
  }
  if (pinned !== undefined && typeof pinned !== "boolean") {
    return res.status(400).json({ error: "pinned must be boolean" });
  }

  try {
    if (!(await findOwnedList(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task list not found" });
    }
    const list = await prisma.taskList.update({
      where: { id },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(description !== undefined && {
          description: description?.trim() || null,
        }),
        ...(pinned !== undefined && { pinned }),
      },
    });
    return res.json(list);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to update task list" });
  }
});

// GET /tasklists/:id/tasks
router.get("/:id/tasks", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task list id" });

  try {
    if (!(await findOwnedList(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task list not found" });
    }
    const tasks = await prisma.task.findMany({
      where: { task_list_id: id, deleted_at: null },
      include: { task_tags: { include: { tag: true } } },
    });
    return res.json(tasks);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to retrieve tasks" });
  }
});

// GET /tasklists/:id/progress
router.get("/:id/progress", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task list id" });

  try {
    if (!(await findOwnedList(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task list not found" });
    }
    const total = await prisma.task.count({
      where: { task_list_id: id, deleted_at: null },
    });
    const completed = await prisma.task.count({
      where: { task_list_id: id, completed: true, deleted_at: null },
    });

    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
    return res.json({ total, completed, progress: `${progress}%` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Progress fetch failed" });
  }
});

// DELETE /tasklists/:id (soft delete; its tasks stay, detached from the list)
router.delete("/:id", async (req: Request, res: Response) => {
  const id = parseId(req.params.id as string);
  if (!id) return res.status(400).json({ error: "Invalid task list id" });

  try {
    if (!(await findOwnedList(id, currentUserId(req)))) {
      return res.status(404).json({ error: "Task list not found" });
    }
    await prisma.$transaction([
      prisma.task.updateMany({
        where: { task_list_id: id },
        data: { task_list_id: null },
      }),
      prisma.taskList.update({
        where: { id },
        data: { deleted_at: new Date() },
      }),
    ]);
    return res.json({ message: "Task list deleted successfully" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to delete task list" });
  }
});

export default router;
