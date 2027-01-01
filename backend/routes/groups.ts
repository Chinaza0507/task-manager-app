import express, { Request, Response } from "express";
import prisma from "../db.js";
import {
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/authenticate.js";

// Groups the logged-in user's tasks by tag, by urgency, or by both.
// Restored from the original groups.js (which had its tag-grouping logic
// stranded outside the route handler) and scoped to the JWT user.

const router = express.Router();
router.use(authenticateToken);

type Urgency = "overdue" | "critical" | "high" | "mild" | "low";
const URGENCY_ORDER: Urgency[] = ["overdue", "critical", "high", "mild", "low"];

//   overdue   — deadline already passed and not completed
//   critical  — deadline within 24hrs
//   high      — deadline within 3 days
//   mild      — deadline within 7 days
//   low       — deadline beyond 7 days or no deadline
function getUrgency(deadline: Date | null, now = new Date()): Urgency {
  if (!deadline) return "low";
  const hoursLeft = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
  if (hoursLeft < 0) return "overdue";
  if (hoursLeft <= 24) return "critical";
  if (hoursLeft <= 72) return "high";
  if (hoursLeft <= 168) return "mild";
  return "low";
}

function currentUserId(req: Request) {
  return (req as AuthenticatedRequest).user!.user_id;
}

// GET /groups/tags
// Returns all tasks grouped by their tags. Tasks with no tags appear under "Untagged".
router.get("/tags", async (req: Request, res: Response) => {
  try {
    const tasks = await prisma.task.findMany({
      where: { deleted_at: null, user_id: currentUserId(req) },
      include: { task_tags: { include: { tag: true } } },
    });

    const groups: Record<string, typeof tasks> = {};
    for (const task of tasks) {
      const tagNames =
        task.task_tags.length > 0
          ? task.task_tags.map((tt) => tt.tag.name)
          : ["Untagged"];
      for (const tag of tagNames) {
        (groups[tag] ??= []).push(task);
      }
    }

    const result = Object.entries(groups).map(([tag, tasks]) => ({
      tag,
      count: tasks.length,
      tasks,
    }));
    return res.json(result);
  } catch (error) {
    console.error("Error grouping by tags:", error);
    return res.status(500).json({ error: "Failed to group tasks by tags" });
  }
});

// GET /groups/urgency
// Returns incomplete tasks grouped by urgency level.
router.get("/urgency", async (req: Request, res: Response) => {
  try {
    const tasks = await prisma.task.findMany({
      where: { deleted_at: null, completed: false, user_id: currentUserId(req) },
    });

    const now = new Date();
    const groups = Object.fromEntries(
      URGENCY_ORDER.map((u) => [u, [] as typeof tasks]),
    ) as Record<Urgency, typeof tasks>;

    for (const task of tasks) {
      groups[getUrgency(task.deadline, now)].push(task);
    }

    const result = URGENCY_ORDER.map((urgency) => ({
      urgency,
      count: groups[urgency].length,
      tasks: groups[urgency],
    }));
    return res.json(result);
  } catch (error) {
    console.error("Error grouping by urgency:", error);
    return res.status(500).json({ error: "Failed to group tasks by urgency" });
  }
});

// GET /groups/all
// Returns incomplete tasks grouped by tag, and within each tag by urgency.
router.get("/all", async (req: Request, res: Response) => {
  try {
    const tasks = await prisma.task.findMany({
      where: { deleted_at: null, completed: false, user_id: currentUserId(req) },
      include: { task_tags: { include: { tag: true } } },
    });

    const now = new Date();
    const groups: Record<string, Record<Urgency, typeof tasks>> = {};

    for (const task of tasks) {
      const urgency = getUrgency(task.deadline, now);
      const tagNames =
        task.task_tags.length > 0
          ? task.task_tags.map((tt) => tt.tag.name)
          : ["Untagged"];
      for (const tag of tagNames) {
        groups[tag] ??= Object.fromEntries(
          URGENCY_ORDER.map((u) => [u, [] as typeof tasks]),
        ) as Record<Urgency, typeof tasks>;
        groups[tag][urgency].push(task);
      }
    }

    const result = Object.entries(groups).map(([tag, urgencies]) => ({
      tag,
      urgencies: URGENCY_ORDER.map((urgency) => ({
        urgency,
        count: urgencies[urgency].length,
        tasks: urgencies[urgency],
      })),
    }));
    return res.json(result);
  } catch (error) {
    console.error("Error grouping tasks:", error);
    return res.status(500).json({ error: "Failed to group tasks" });
  }
});

export default router;
