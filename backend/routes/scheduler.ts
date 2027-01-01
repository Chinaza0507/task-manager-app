import express, { Request, Response } from "express";
import {
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/authenticate.js";
import { generateDailyList, generateWeeklyList, runScheduler } from "../scheduler.js";

// Lets a logged-in user build their daily/weekly lists on demand
// (the same thing the midnight cron job does for every user).
const router = express.Router();

// GET /scheduler/cron — the nightly job for every user, for hosts without a
// long-running process (Vercel Cron sends "Authorization: Bearer $CRON_SECRET").
// Disabled unless CRON_SECRET is set.
router.get("/cron", async (req: Request, res: Response) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    await runScheduler();
    return res.json({ ok: true });
  } catch (error) {
    console.error("Scheduler cron failed:", error);
    return res.status(500).json({ error: "Scheduler failed" });
  }
});

router.use(authenticateToken);

// POST /scheduler/run
router.post("/run", async (req: Request, res: Response) => {
  try {
    const user_id = (req as AuthenticatedRequest).user!.user_id;
    const daily = await generateDailyList(user_id);
    const weekly = await generateWeeklyList(user_id);
    return res.json({ daily, weekly });
  } catch (error) {
    console.error("Error running scheduler:", error);
    return res.status(500).json({ error: "Failed to generate lists" });
  }
});

export default router;
