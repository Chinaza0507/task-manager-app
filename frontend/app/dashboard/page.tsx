"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import getTimeGreeting from "./_components/getTimeGreeting";
import FocusSessionCard from "./_components/cards/FocusSessionCard";
import PerformanceCard from "./_components/cards/PerformanceCard";
import { useAuth } from "../context/AuthContext";
import { displayName, isAuthError } from "@/lib/api";
import { getTasks, setTaskCompletion, StoredTask } from "@/lib/tasks-api";

const PRIORITY_CHIP: Record<StoredTask["priority"], string> = {
  High: "bg-[#FECACA] text-[#991B1B]",
  Medium: "bg-[#FED7AA] text-[#9A3412]",
  Low: "bg-[#DBEAFE] text-[#1D4ED8]",
};

const CATEGORY_CHIPS = [
  "bg-[#EAD9FF] text-[#7C3AED]",
  "bg-[#BBF7D0] text-[#166534]",
  "bg-[#FDE68A] text-[#92400E]",
  "bg-[#BAE6FD] text-[#0369A1]",
];

const DAY_MS = 24 * 60 * 60 * 1000;

function endOfDay(now: number) {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d;
}

function daysLeftLabel(due: Date, now: number) {
  // Count calendar days, so anything due before midnight is "today".
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(due) - startOf(new Date(now))) / DAY_MS);
  if (days <= 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${days} days remaining`;
}

function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-[#EEE7FA] border border-[#DDD5EE] rounded-2xl shadow-sm">
      <div className="flex items-center justify-between px-6 py-5">
        <h2 className="text-[#151C27] font-bold text-[18px]">{title}</h2>
        {action}
      </div>
      <div className="px-6 pb-6">{children}</div>
    </div>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="bg-white border border-[#E7E1F2] rounded-2xl px-5 py-6 text-center text-[#6B7280] text-[14px]">
      {children}
    </p>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const firstName = displayName(user).split(" ")[0];

  const [tasks, setTasks] = useState<StoredTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Time the tasks were loaded; "due today" / "overdue" are judged against it.
  const [now, setNow] = useState(0);

  useEffect(() => {
    getTasks()
      .then((loaded) => {
        setTasks(loaded);
        setNow(Date.now());
      })
      .catch((err: Error) => {
        if (!isAuthError(err)) setError(err.message);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const stats = useMemo(() => {
    const todayEnd = endOfDay(now).getTime();
    const open = tasks.filter((t) => !t.completed);
    const dueTime = (t: StoredTask) =>
      t.dueDate ? new Date(t.dueDate).getTime() : Infinity;

    const dueToday = open.filter((t) => dueTime(t) <= todayEnd);
    const overdue = open.filter((t) => dueTime(t) < now);
    const byDeadline = [...open].sort((a, b) => dueTime(a) - dueTime(b));
    // Today's focus: what's due today (or late); otherwise the next few tasks.
    const focus = (dueToday.length > 0 ? dueToday : byDeadline).slice(0, 4);
    const upcoming = byDeadline
      .filter((t) => t.dueDate && dueTime(t) >= now)
      .slice(0, 3);

    const categoryCounts = new Map<string, number>();
    for (const t of open) {
      categoryCounts.set(t.category, (categoryCounts.get(t.category) ?? 0) + 1);
    }
    const categories = [...categoryCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const done = tasks.length - open.length;
    const percent =
      tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);

    return { open, dueToday, overdue, focus, upcoming, categories, done, percent };
  }, [tasks, now]);

  const completeTask = async (id: string) => {
    setError(null);
    try {
      const updated = await setTaskCompletion(id, true);
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update task.");
    }
  };

  const summary = isLoading
    ? "Loading your tasks…"
    : tasks.length === 0
      ? "You have no tasks yet. Add your first one to get started."
      : stats.dueToday.length === 0
        ? "Nothing is due today."
        : `You have ${stats.dueToday.length} ${stats.dueToday.length === 1 ? "task" : "tasks"} to focus on today.`;

  return (
    <section className="py-10">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-[40px] font-extrabold text-[#151C27]">
            {now ? getTimeGreeting(new Date(now)) : "Welcome"}
            {firstName ? `, ${firstName}` : ""}!
          </h1>
          <p className="text-[#6B7280] mt-2">{summary}</p>
        </div>
        <Link
          href="/tasklist/add"
          className="mt-2 inline-flex items-center justify-center rounded-full bg-[#7C3AED] text-white text-[13px] font-semibold px-5 py-2 hover:opacity-90"
        >
          + Add Task
        </Link>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-2xl bg-[#FEE2E2] px-4 py-3 text-[14px] text-[#B91C1C]"
        >
          {error}
        </p>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Today's Focus */}
        <div className="lg:col-span-2">
          <Card
            title="Today’s Focus"
            action={
              <Link
                className="text-[#7C3AED] text-[14px] font-semibold hover:underline"
                href="/tasklist"
              >
                View All
              </Link>
            }
          >
            <div className="space-y-4">
              {!isLoading && stats.focus.length === 0 && (
                <EmptyNote>
                  {tasks.length === 0
                    ? "No tasks yet."
                    : "All caught up — every task is done."}
                </EmptyNote>
              )}
              {stats.focus.map((t, i) => (
                <div
                  key={t.id}
                  className="bg-white border border-[#E7E1F2] rounded-2xl px-5 py-4 flex items-center gap-4 shadow-sm"
                >
                  <button
                    type="button"
                    aria-label={`Mark "${t.title}" as done`}
                    onClick={() => completeTask(t.id)}
                    className="w-7 h-7 shrink-0 rounded-lg border border-[#D6CEE7] bg-white hover:border-[#7C3AED]"
                  />
                  <div className="min-w-0">
                    <div className="text-[#151C27] font-semibold truncate">
                      {t.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span
                        className={`text-[12px] font-semibold px-2 py-1 rounded-full ${CATEGORY_CHIPS[i % CATEGORY_CHIPS.length]}`}
                      >
                        {t.category}
                      </span>
                      <span
                        className={`text-[12px] font-semibold px-2 py-1 rounded-full ${PRIORITY_CHIP[t.priority]}`}
                      >
                        {t.priority.toUpperCase()} PRIORITY
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Focus Session */}
        <FocusSessionCard name={firstName} />
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Deadlines */}
        <Card title="Deadlines">
          <div className="space-y-4">
            {!isLoading && stats.upcoming.length === 0 && (
              <EmptyNote>No upcoming deadlines.</EmptyNote>
            )}
            {stats.upcoming.map((t, i) => {
              const due = new Date(t.dueDate!);
              return (
                <div
                  key={t.id}
                  className="bg-white border border-[#E7E1F2] rounded-2xl p-4 flex items-center gap-4"
                >
                  <div
                    className={`w-14 h-14 shrink-0 rounded-2xl flex flex-col items-center justify-center font-bold ${
                      i === 0
                        ? "bg-[#FCA5A5] text-[#7F1D1D]"
                        : "bg-[#D8B4FE] text-[#3B0764]"
                    }`}
                  >
                    <div className="text-[12px]">
                      {due
                        .toLocaleString("en-US", { month: "short" })
                        .toUpperCase()}
                    </div>
                    <div className="text-[18px] leading-none">
                      {due.getDate()}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[#151C27] font-semibold truncate">
                      {t.title}
                    </div>
                    <div className="text-[#6B7280] text-[13px]">
                      {daysLeftLabel(due, now)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Categories */}
        <Card title="Categories">
          <div className="grid grid-cols-1 gap-4">
            {!isLoading && stats.categories.length === 0 && (
              <EmptyNote>The categories of your open tasks show up here.</EmptyNote>
            )}
            {stats.categories.map(([name, count], i) => (
              <div
                key={name}
                className="bg-white border border-[#E7E1F2] rounded-2xl p-4 flex items-center gap-4"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${CATEGORY_CHIPS[i % CATEGORY_CHIPS.length]}`}
                >
                  {name[0]?.toUpperCase()}
                </div>
                <div>
                  <div className="text-[#151C27] font-semibold">{name}</div>
                  <div className="text-[#6B7280] text-[13px]">
                    {count} open {count === 1 ? "task" : "tasks"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Performance */}
        <PerformanceCard
          percent={stats.percent}
          done={stats.done}
          open={stats.open.length}
          overdue={stats.overdue.length}
        />
      </div>

      <div className="mt-10 pb-10 text-center text-[#6B7280] text-[12px]">
        © TaskPilot. Designed for quiet and academic
        excellence
      </div>
    </section>
  );
}
