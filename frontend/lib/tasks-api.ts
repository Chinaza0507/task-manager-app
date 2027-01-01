// Task endpoints of the Task Pilot backend. All of them need a logged-in user
// (the JWT is attached by apiRequest).
import { apiRequest } from "./api";

export type TaskPriority = "High" | "Medium" | "Low";

export type StoredTask = {
  id: string;
  title: string;
  description?: string;
  category: string;
  priority: TaskPriority;
  dueDate: string | null;
  completed?: boolean;
};

export type CreateTaskInput = {
  title: string;
  description?: string;
  category?: string;
  priority?: TaskPriority;
  dueDate: string; // YYYY-MM-DD
  taskListId?: number; // optional folder
};

// Shape returned by the backend (Prisma Task model)
type BackendTask = {
  id: number;
  title: string;
  description: string | null;
  completed: boolean;
  status: string;
  priority: string;
  category: string | null;
  deadline: string | null;
  task_list?: { id: number; title: string } | null;
};

function normalizePriority(value: unknown): TaskPriority {
  return value === "High" || value === "Low" ? value : "Medium";
}

function normalizeTask(task: BackendTask): StoredTask {
  return {
    id: String(task.id),
    title: task.title,
    description: task.description ?? "",
    category: task.category ?? task.task_list?.title ?? "General",
    priority: normalizePriority(task.priority),
    dueDate: task.deadline,
    completed: task.completed,
  };
}

export async function getTasks(): Promise<StoredTask[]> {
  const tasks = await apiRequest<BackendTask[]>("/tasks", { cache: "no-store" });
  return tasks.map(normalizeTask);
}

export async function createTask(input: CreateTaskInput): Promise<StoredTask> {
  // A date-only due date means "by the end of that day" in the user's timezone.
  const deadline = new Date(`${input.dueDate}T23:59:00`).toISOString();

  const task = await apiRequest<BackendTask>("/tasks", {
    method: "POST",
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority ?? "Medium",
      deadline,
      task_list_id: input.taskListId,
    }),
  });
  return normalizeTask(task);
}

export async function setTaskCompletion(
  id: string,
  completed: boolean,
): Promise<StoredTask> {
  const task = await apiRequest<BackendTask>(`/tasks/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
  return normalizeTask(task);
}

export async function deleteTaskById(id: string): Promise<void> {
  await apiRequest<unknown>(`/tasks/${id}`, { method: "DELETE" });
}
