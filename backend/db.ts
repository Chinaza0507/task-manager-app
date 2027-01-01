import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Add it to backend/.env (see .env.example).");
}

// Hosted Postgres (Neon, Railway) hands out URLs with sslmode=require. The pg
// driver already treats require/prefer/verify-ca as verify-full, but prints a
// security warning on every start because that meaning will change in pg v9.
// Ask for verify-full explicitly: same behaviour today, and it stays secure
// after the upgrade.
function withExplicitSslMode(url: string): string {
  try {
    const parsed = new URL(url);
    const mode = parsed.searchParams.get("sslmode");
    if (mode === "require" || mode === "prefer" || mode === "verify-ca") {
      parsed.searchParams.set("sslmode", "verify-full");
      return parsed.toString();
    }
  } catch {
    // Not a URL we can parse; let pg report it.
  }
  return url;
}

const pool = new Pool({
  connectionString: withExplicitSslMode(process.env.DATABASE_URL),
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
});

export default prisma;
