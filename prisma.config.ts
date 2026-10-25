import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Lido do .env. `prisma generate` funciona sem ele; migrate/studio não.
    url: process.env.DATABASE_URL ?? "",
  },
});
