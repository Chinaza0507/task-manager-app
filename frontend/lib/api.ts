// Shared HTTP client for the Task Pilot backend (Express, see ../backend).
// The base URL comes from NEXT_PUBLIC_API_BASE_URL (frontend/.env.local).

const TOKEN_KEY = "taskpilot.token";
const USER_KEY = "taskpilot.user";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

export type AuthUser = { user_id: number; email: string; name?: string | null };

// Name to show in the UI: the sign-up name, else the part of the email before "@"
// ("ada.obi@pau.edu.ng" -> "Ada Obi").
export function displayName(user: AuthUser | null): string {
  if (!user) return "";
  if (user.name && user.name.trim()) return user.name.trim();
  return user.email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Logs a failed background load, except when the login expired (the page
// is about to send the user to /login anyway).
export function isAuthError(err: unknown) {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

export function reportLoadError(what: string, err: unknown) {
  if (isAuthError(err)) return;
  console.warn(`Could not load ${what}:`, err instanceof Error ? err.message : err);
}

// ---- token storage (localStorage; only available in the browser) ----

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  try {
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

const SESSION_EVENT = "taskpilot:session";

function saveSession(token: string, user: AuthUser) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

// Lets React components re-render when the user logs in or out
// (in this tab or another one). Use with useSyncExternalStore.
export function subscribeToSession(onChange: () => void) {
  window.addEventListener(SESSION_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SESSION_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// Raw stored user JSON, or null when logged out. Stable string for React.
export function getSessionSnapshot(): string | null {
  return getToken() ? window.localStorage.getItem(USER_KEY) : null;
}

// ---- requests ----

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      `Cannot reach the Task Pilot API at ${API_BASE_URL}. Is the backend running?`,
      0,
    );
  }

  const body = await parseBody(response);

  if (!response.ok) {
    // An expired or invalid token: forget it so the user is sent to log in.
    if (token && (response.status === 401 || response.status === 403)) {
      clearSession();
    }

    const message =
      (typeof body === "object" &&
        body !== null &&
        typeof (body as { error?: unknown }).error === "string" &&
        (body as { error: string }).error) ||
      (typeof body === "string" && body) ||
      `Request failed: ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return body as T;
}

// ---- auth ----

export async function register(email: string, password: string, name?: string) {
  return apiRequest<{ message: string; user: AuthUser }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, name }),
  });
}

export async function login(email: string, password: string) {
  const data = await apiRequest<{ token: string; user: AuthUser }>(
    "/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) },
  );
  saveSession(data.token, data.user);
  return data.user;
}

export function logout() {
  clearSession();
}

export function getMe() {
  return apiRequest<AuthUser>("/auth/me");
}

// Saves a new display name and updates the stored session.
export async function updateProfile(name: string) {
  const user = await apiRequest<AuthUser>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
  const token = getToken();
  if (token) saveSession(token, { user_id: user.user_id, email: user.email, name: user.name });
  return user;
}

export function changePassword(current_password: string, new_password: string) {
  return apiRequest<{ message: string }>("/auth/password", {
    method: "PATCH",
    body: JSON.stringify({ current_password, new_password }),
  });
}

export async function deleteAccount() {
  await apiRequest<{ message: string }>("/auth/me", { method: "DELETE" });
  clearSession();
}
