import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  // the main entry for your schema
  schema: "prisma/schema.prisma",
  // where migrations are stored
  migrations: {
    path: "prisma/migrations",
  },
  // The database URL comes from backend/.env (never hard-code it here).
  // Not needed for `prisma generate`, so a fresh `npm install` works without it.
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
