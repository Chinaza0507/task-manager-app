import cron from "node-cron";
import prisma from "./db.js";

// generateDailyList
export async function generateDailyList(user_id: number) {
  const now = new Date();
  const in24hrs = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const tasks = await prisma.task.findMany({
    where: {
      deleted_at: null,
      completed: false,
      user_id,
      OR: [
        // due within 24h, unless the user pinned the task to another list type
        { deadline: { lte: in24hrs, gte: now }, list_type: null },
        { list_type: "daily" },
      ],
    },
  });

  if (tasks.length === 0) {
    console.log(`User ${user_id}: no tasks due within 24 hours.`);
    return null;
  }

  const title = `Daily — ${now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  })}`;

  const list = await prisma.taskList.create({
    data: {
      user_id,
      title,
      list_type: "daily",
      generated_at: now,
      expires_at: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    },
  });

  await Promise.all(
    tasks.map((task: { id: number }) =>
      prisma.task.update({
        where: { id: task.id },
        data: { task_list_id: list.id },
      }),
    ),
  );

  return list;
}

// generateWeeklyList
export async function generateWeeklyList(user_id: number) {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const tasks = await prisma.task.findMany({
    where: {
      deleted_at: null,
      completed: false,
      user_id,
      OR: [
        // due in 1–7 days (tasks due within 24h go to the daily list)
        {
          deadline: { lte: in7Days, gt: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
          list_type: null,
        },
        { list_type: "weekly" },
      ],
    },
  });

  if (tasks.length === 0) {
    console.log(`User ${user_id}: no tasks due within 7 days.`);
    return null;
  }

  const startOfWeek = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  const endOfWeek = in7Days.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  const title = `Weekly — ${startOfWeek} to ${endOfWeek}`;

  const list = await prisma.taskList.create({
    data: {
      user_id,
      title,
      list_type: "weekly",
      generated_at: now,
      expires_at: in7Days,
    },
  });

  await Promise.all(
    tasks.map((task: { id: number }) =>
      prisma.task.update({
        where: { id: task.id },
        data: { task_list_id: list.id },
      }),
    ),
  );

  return list;
}

// cleanupExpiredLists
// Removes generated daily/weekly lists that have expired and whose tasks are
// all done (or that are empty because their tasks moved to a newer list).
// Tasks are never deleted: the foreign key sets their task_list_id to NULL.
export async function cleanupExpiredLists() {
  const deleted = await prisma.taskList.deleteMany({
    where: {
      list_type: { in: ["daily", "weekly"] },
      expires_at: { lt: new Date() },
      tasks: {
        every: { completed: true },
      },
    },
  });

  console.log(`Cleanup: removed ${deleted.count} expired task list(s).`);
}

// runScheduler
// Runs every day at midnight (see startScheduler) for every user.
export async function runScheduler() {
  console.log("Running scheduler...", new Date().toISOString());

  const users = await prisma.user.findMany({ select: { id: true } });
  for (const user of users) {
    await generateDailyList(user.id);
    await generateWeeklyList(user.id);
  }

  await cleanupExpiredLists();
  console.log("Scheduler finished.");
}

// startScheduler
// Schedules runScheduler with node-cron. SCHEDULER_CRON overrides the default
// (midnight every day); set SCHEDULER_ENABLED=false to turn it off.
export function startScheduler() {
  if (process.env.SCHEDULER_ENABLED === "false") {
    console.log("Scheduler disabled (SCHEDULER_ENABLED=false).");
    return;
  }
  const expression = process.env.SCHEDULER_CRON ?? "0 0 * * *";
  cron.schedule(expression, () => {
    runScheduler().catch((err) => console.error("Scheduler failed:", err));
  });
  console.log(`Scheduler scheduled with cron "${expression}".`);
}
