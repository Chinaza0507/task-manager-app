"use client";

import { isAuthError } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import FilterChip from "./_components/FilterChip";
import TaskListCard from "./_components/TaskListCard";
import ProgressTaskCard from "./_components/ProgressTaskCard";
import CompletedTaskCard from "./_components/CompletedTaskCard";
import UpcomingCard, { UpcomingItem } from "./_components/UpcomingCard";
import {
  deleteTaskById,
  getTasks,
  setTaskCompletion,
  StoredTask,
} from "@/lib/tasks-api";

type Task = {
  id: string;
  title: string;
  description?: string;
  category: string;
  priority: "High" | "Medium" | "Low";
  dueLabel: string;
  dueSoon?: boolean;
  progressLabel?: string;
  progressValue?: number;
  completed?: boolean;
  dueAt?: number; // deadline in ms, for sorting
};

type SortKey = "Deadline" | "Priority" | "Course";
const PRIORITY_RANK: Record<Task["priority"], number> = { High: 0, Medium: 1, Low: 2 };

const STATIC_FILTERS = ["All Tasks", "High Priority", "Next 48h"];

const CATEGORY_STYLE_POOL = [
  "bg-[#E9D5FF] text-[#6D28D9]",
  "bg-[#FBD4B7] text-[#EA580C]",
  "bg-[#BBF7D0] text-[#15803D]",
  "bg-[#BAE6FD] text-[#0369A1]",
  "bg-[#FDE68A] text-[#B45309]",
  "bg-[#FECDD3] text-[#BE123C]",
];

const PRIORITY_STYLES: Record<Task["priority"], string> = {
  High: "bg-[#FCA5A5] text-[#B91C1C]",
  Medium: "bg-[#FED7AA] text-[#C2410C]",
  Low: "bg-[#BFDBFE] text-[#2563EB]",
};

function storedTaskToTask(s: StoredTask): Task {
  if (!s.dueDate) {
    return {
      id: s.id,
      title: s.title,
      description: s.description,
      category: s.category,
      priority: s.priority,
      dueLabel: s.completed ? "Completed" : "No due date",
      completed: s.completed ?? false,
    };
  }
  const due = new Date(s.dueDate);
  const now = new Date();
  const diffHours = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
  const dueSoon = diffHours >= 0 && diffHours <= 48;
  const overdue = diffHours < 0;

  const dueLabel = s.completed
    ? "Completed"
    : overdue
      ? "Overdue"
      : dueSoon
        ? "Due Soon"
        : `Due ${due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

  return {
    id: s.id,
    title: s.title,
    description: s.description,
    category: s.category,
    priority: s.priority,
    dueLabel,
    dueSoon,
    completed: s.completed ?? false,
    dueAt: due.getTime(),
  };
}

export default function TaskListPage() {
  const [activeFilter, setActiveFilter] = useState("All Tasks");
  const [sortBy, setSortBy] = useState<SortKey>("Deadline");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTasks()
      .then((stored) => {
        setTasks(stored.map(storedTaskToTask));
        setNow(Date.now());
        setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
      })
      .catch((err: Error) => {
        if (!isAuthError(err)) setError(err.message);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const categoryStyleMap = useMemo(() => {
    const map: Record<string, string> = {};
    const allCategories = [...new Set(tasks.map((t) => t.category))];
    allCategories.forEach((cat, i) => {
      map[cat] = CATEGORY_STYLE_POOL[i % CATEGORY_STYLE_POOL.length];
    });
    return map;
  }, [tasks]);

  const dynamicCategoryFilters = useMemo(() => {
    return [...new Set(tasks.map((t) => t.category))];
  }, [tasks]);

  const allFilters = [
    ...STATIC_FILTERS.slice(0, 1),
    ...dynamicCategoryFilters,
    ...STATIC_FILTERS.slice(1),
  ];

  const filteredTasks = useMemo(() => {
    const q = query.toLowerCase();
    const matching = q
      ? tasks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            (t.description ?? "").toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q),
        )
      : tasks;
    if (activeFilter === "All Tasks") return matching;
    if (activeFilter === "High Priority")
      return matching.filter((t) => t.priority === "High");
    if (activeFilter === "Next 48h") return matching.filter((t) => t.dueSoon);
    return matching.filter((t) => t.category === activeFilter);
  }, [activeFilter, tasks, query]);

  const sortedTasks = useMemo(() => {
    const byDeadline = (a: Task, b: Task) =>
      (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity);
    return [...filteredTasks].sort((a, b) => {
      if (sortBy === "Priority") {
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || byDeadline(a, b);
      }
      if (sortBy === "Course") {
        return a.category.localeCompare(b.category) || byDeadline(a, b);
      }
      return byDeadline(a, b);
    });
  }, [filteredTasks, sortBy]);

  const upcomingItems: UpcomingItem[] = useMemo(() => {
    return tasks
      .filter((t) => !t.completed && t.dueAt !== undefined && t.dueAt >= now)
      .sort((a, b) => a.dueAt! - b.dueAt!)
      .slice(0, 3)
      .map((t) => ({ id: t.id, title: t.title, subtitle: t.category, due: new Date(t.dueAt!) }));
  }, [tasks, now]);

  const openTasks = sortedTasks.filter((t) => !t.completed);
  const completedTasks = sortedTasks.filter((t) => t.completed);

  const toggleTask = async (id: string) => {
    const current = tasks.find((task) => task.id === id);
    if (!current) return;

    setError(null);
    try {
      const updated = await setTaskCompletion(id, !current.completed);
      setTasks((prev) =>
        prev.map((task) => (task.id === id ? storedTaskToTask(updated) : task)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update task.");
    }
  };

  const deleteTask = async (id: string) => {
    setError(null);
    try {
      await deleteTaskById(id);
      setTasks((prev) => prev.filter((task) => task.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete task.");
    }
  };

  return (
    <section className="py-10">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-[28px] font-bold text-[#151C27]">Task List</h1>
          <p className="text-[#6B7280] mt-2">
            Manage your academic journey with calm and focus
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/tasklist/add"
            className="inline-flex items-center justify-center rounded-full bg-[#7C3AED] text-white text-[13px] font-semibold px-5 py-2 hover:opacity-90"
          >
            + Add Task
          </a>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#E7E1F2] shadow-sm text-[13px] font-semibold text-[#151C27]">
          <SlidersHorizontal size={14} className="text-[#6B7280]" />
          Filter by:
        </div>

        {allFilters.map((filter) => (
          <FilterChip
            key={filter}
            label={filter}
            active={activeFilter === filter}
            onClick={() => setActiveFilter(filter)}
          />
        ))}

        <div className="ml-auto flex items-center gap-3">
          <span className="text-[#6B7280] text-[13px] font-semibold">
            Sort by:
          </span>
          <select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-11 rounded-xl border border-[#E7E1F2] bg-white px-4 text-[13px] font-semibold text-[#111827] shadow-sm outline-none">
            <option>Deadline</option>
            <option>Priority</option>
            <option>Course</option>
          </select>
        </div>
      </div>
      {query && (
        <div className="mt-4 flex items-center gap-3 text-[14px] text-[#6B7280]">
          Showing tasks matching <span className="font-semibold text-[#151C27]">“{query}”</span>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              window.history.replaceState(null, "", "/tasklist");
            }}
            className="font-semibold text-[#7C3AED] hover:underline"
          >
            Clear search
          </button>
        </div>
      )}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-8">
        <div className="space-y-6">
          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-[#FEE2E2] px-4 py-3 text-[14px] text-[#B91C1C]"
            >
              {error}
            </p>
          )}
          {isLoading && (
            <p className="text-[#6B7280] text-[14px]">Loading your tasks…</p>
          )}
          {!isLoading && !error && tasks.length === 0 && (
            <p className="rounded-2xl bg-white px-6 py-8 text-center text-[#6B7280] text-[14px] border border-[#E7E1F2]">
              No tasks yet. Use <span className="font-semibold">+ Add Task</span> to create your first one.
            </p>
          )}
          {openTasks.map((task) =>
            task.progressValue !== undefined ? (
              <ProgressTaskCard
                key={task.id}
                checked={false}
                onToggle={() => toggleTask(task.id)}
                onDelete={() => deleteTask(task.id)}
                category={task.category}
                priority={task.priority}
                dueLabel={task.dueLabel}
                title={task.title}
                progressLabel={task.progressLabel ?? ""}
                progressValue={task.progressValue}
                categoryClassName={categoryStyleMap[task.category]}
                priorityClassName={PRIORITY_STYLES[task.priority]}
              />
            ) : (
              <TaskListCard
                key={task.id}
                checked={false}
                onToggle={() => toggleTask(task.id)}
                onDelete={() => deleteTask(task.id)}
                category={task.category}
                priority={task.priority}
                dueLabel={task.dueLabel}
                title={task.title}
                description={task.description ?? ""}
                categoryClassName={categoryStyleMap[task.category]}
                priorityClassName={PRIORITY_STYLES[task.priority]}
                dueClassName={
                  task.dueSoon ? "text-[#DC2626]" : "text-[#6B7280]"
                }
              />
            ),
          )}

          {completedTasks.map((task) => (
            <CompletedTaskCard
              key={task.id}
              checked
              onToggle={() => toggleTask(task.id)}
              onDelete={() => deleteTask(task.id)}
              category={task.category}
              priority={task.priority}
              status={task.dueLabel}
              title={task.title}
            />
          ))}
        </div>

        <div className="space-y-6">
          <UpcomingCard items={upcomingItems} />
        </div>
      </div>
    </section>
  );
}
