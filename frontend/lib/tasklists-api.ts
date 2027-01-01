// Task lists ("folders") of the logged-in user.
import { apiRequest } from "./api";

export type TaskList = {
  id: number;
  title: string;
  description: string | null;
  pinned: boolean;
  created_at: string;
  list_type: string | null;
  _count?: { tasks: number };
};

export function getTaskLists() {
  return apiRequest<TaskList[]>("/tasklists", { cache: "no-store" });
}

export function createTaskList(title: string, description?: string) {
  return apiRequest<TaskList>("/tasklists", {
    method: "POST",
    body: JSON.stringify({ title, description }),
  });
}

export function updateTaskList(
  id: number,
  changes: { title?: string; description?: string | null; pinned?: boolean },
) {
  return apiRequest<TaskList>(`/tasklists/${id}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export async function deleteTaskList(id: number) {
  await apiRequest<unknown>(`/tasklists/${id}`, { method: "DELETE" });
}
