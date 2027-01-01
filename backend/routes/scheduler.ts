import express, { Request, Response } from "express";
import {
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/authenticate.js";
import { generateDailyList, generateWeeklyList } from "../scheduler.js";

// Lets a logged-in user build their daily/weekly lists on demand
// (the same thing the midnight cron job does for every user).
const router = express.Router();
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
