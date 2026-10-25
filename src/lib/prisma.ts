import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Singleton do Prisma Client, criado na primeira consulta (e não no import,
 * para o build não depender do DATABASE_URL).
 *
 * Em dev o HMR reavalia módulos; guardamos a instância em `globalThis` para
 * não abrir um pool de conexões novo a cada edição.
 */
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL não configurada. Veja o .env.example.");
    }
    globalForPrisma.prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }
  return globalForPrisma.prisma;
}
