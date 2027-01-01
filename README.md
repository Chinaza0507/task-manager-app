# Task Pilot

Task Pilot is a task manager for students. You sign up with a Pan-Atlantic University
(`@pau.edu.ng`) email, then create, organise and complete tasks, and see them on a
calendar. Each night a scheduler builds "Daily" and "Weekly" lists from upcoming deadlines.

It was built as a group project for a COS course at Pan-Atlantic University. See the
[contributors](https://github.com/Chinaza0507/task-manager-app/graphs/contributors) page.

## Tech stack

| Part | Stack |
| --- | --- |
| `frontend/` | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| `backend/` | Node.js, Express 5, TypeScript (run with `tsx`), Prisma 7 ORM |
| Database | PostgreSQL |
| Auth | bcrypt password hashing, JWT (Bearer token, 1 hour) |
| Scheduling | node-cron (midnight every day) |

## Project structure

```
backend/
  server.ts               Express app: CORS, JSON, routes, starts the scheduler
  db.ts                   Prisma client (pg adapter) using DATABASE_URL
  middleware/authenticate.ts   Checks the JWT and sets req.user
  routes/registration.ts  POST /auth/register
  routes/login.ts         /auth/login, /auth/me, /auth/password
  routes/tasks.ts         /tasks (CRUD, search, today/upcoming/overdue)
  routes/groups.ts        /groups (tasks grouped by tag and urgency)
  routes/index.ts         /tasklists (task lists / folders)
  routes/scheduler.ts     POST /scheduler/run
  scheduler.ts            Daily/weekly list generation and cleanup
  prisma/schema.prisma    Database schema
  prisma/migrations/      SQL migrations
frontend/
  app/                    Pages: landing, signup, login, dashboard, tasklist, calendar, timer, settings
  lib/api.ts              HTTP client: API URL, token storage, auth calls
  lib/tasks-api.ts        Task API calls
  components/RequireAuth.tsx   Sends logged-out visitors to /login
```

## Running it locally

You need Node.js 20 or later and a PostgreSQL database.

### 1. Database

Pick one option:

- **Local, with Homebrew (macOS):**
  ```bash
  brew install postgresql@17
  ```
  ```bash
  brew services start postgresql@17
  ```
  ```bash
  /opt/homebrew/opt/postgresql@17/bin/createdb taskpilot
  ```
  Your `DATABASE_URL` is then `postgresql://<your-mac-username>@localhost:5432/taskpilot`.
- **Hosted, free tier:** create a Postgres project on [Neon](https://neon.tech) or
  [Supabase](https://supabase.com) (or Railway) and copy its connection string.

### 2. Backend (API on http://localhost:3001)

```bash
cd backend
```
```bash
cp .env.example .env
```

Edit `backend/.env` and set `DATABASE_URL` and `JWT_SECRET` (for example the output of
`openssl rand -hex 32`). Then install, create the tables and start the server:

```bash
npm install
```
```bash
npm run db:migrate
```
```bash
npm run dev
```

You should see `Server running on port 3001`. Check it at http://localhost:3001/health.

### 3. Frontend (web app on http://localhost:3000)

In a second terminal:

```bash
cd frontend
```
```bash
cp .env.example .env.local
```
```bash
npm install
```
```bash
npm run dev
```

Open http://localhost:3000, sign up with an `@pau.edu.ng` address and a password of at
least 8 characters, and you are logged in.

## Environment variables

`backend/.env` (template: `backend/.env.example`; never commit the real file):

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `JWT_SECRET` | yes | Secret used to sign login tokens; the server refuses to start without it |
| `FRONTEND_URL` | no | Allowed CORS origin(s), comma-separated; any origin if empty |
| `PORT` | no | API port, default `3001` |
| `SCHEDULER_ENABLED` | no | `false` turns off the nightly scheduler |
| `SCHEDULER_CRON` | no | Cron expression for the scheduler, default `0 0 * * *` |

`frontend/.env.local` (template: `frontend/.env.example`):

| Variable | Required | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | no | URL of the backend, default `http://localhost:3001` |

## API overview

Every route except `/health`, `/auth/register` and `/auth/login` needs an
`Authorization: Bearer <token>` header. A user only ever sees and changes their own data.

| Method and path | What it does |
| --- | --- |
| `POST /auth/register` | Create an account (`email` must end in `@pau.edu.ng`, `password` ≥ 8 chars) |
| `POST /auth/login` | Returns `{ token, user }` |
| `GET /auth/me` | The logged-in user |
| `PATCH /auth/me` | Change your name (`{ name }`) |
| `PATCH /auth/password` | Change password (`{ current_password, new_password }`) |
| `DELETE /auth/me` | Delete your account and all its tasks and lists |
| `GET /tasks?completed=true\|false` | List your tasks |
| `POST /tasks` | Create a task (`title`, optional `description`, `deadline`, `start_time`, `end_time`, `priority`, `category`, `task_list_id`) |
| `GET /tasks/today`, `/upcoming`, `/overdue`, `/search?q=` | Filtered views |
| `PATCH /tasks/:id/status` | `{ completed: true\|false }` |
| `PATCH /tasks/:id/complete`, `/reschedule`, `/restore`, `/list_type` | Other task updates |
| `DELETE /tasks/:id` (soft) and `/tasks/:id/permanent` | Delete a task |
| `GET /groups/tags`, `/groups/urgency`, `/groups/all` | Tasks grouped by tag and/or urgency |
| `GET, POST /tasklists`; `PATCH /tasklists/:id` (title, description, pinned); `GET /tasklists/:id/tasks`, `/:id/progress`; `DELETE /tasklists/:id` | Task lists (shown as Folders) |
| `POST /scheduler/run` | Build your daily/weekly lists now |

## Deploying (Vercel + Neon)

The app deploys as **two Vercel projects** from this one repo, with a hosted
PostgreSQL database (for example Neon).

1. **Database.** Create a Neon project, copy its connection string, and run the
   migrations once from your machine: put it in `backend/.env` as
   `DATABASE_URL`, then `cd backend && npm run db:migrate`.
2. **Backend project.** In Vercel: *Add New → Project*, import this repo, set
   **Root Directory** to `backend`, and add these environment variables:
   `DATABASE_URL`, `JWT_SECRET` (`openssl rand -hex 32`), `CRON_SECRET`
   (`openssl rand -hex 32`), and `FRONTEND_URL` (the frontend's URL, e.g.
   `https://your-app.vercel.app`). Vercel runs the Express app as a function;
   `vercel.json` schedules the nightly list generator (`GET /scheduler/cron`).
3. **Frontend project.** Root Directory `frontend`, environment variable
   `NEXT_PUBLIC_API_BASE_URL` = the backend's URL (no trailing slash). Redeploy
   after changing it, since `NEXT_PUBLIC_*` values are built into the app.
4. Open `<backend URL>/health`; it should return `{"status":"ok"}`.

Any other Node host (Render, Railway, a VM) works too: run `npm install` and
`npm start` in `backend/` with the same variables; there the scheduler runs
in-process with node-cron.

## Useful scripts

| Where | Command | What it does |
| --- | --- | --- |
| backend | `npm run dev` | Start the API with reload on save |
| backend | `npm run db:migrate` | Apply database migrations |
| backend | `npm run typecheck` | TypeScript check |
| frontend | `npm run dev` | Start the web app |
| frontend | `npm run build` | Production build |
