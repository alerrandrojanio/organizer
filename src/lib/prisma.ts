import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * Singleton do Prisma Client, criado na primeira consulta (e não no import,
 * para o build não depender do DATABASE_URL).
 *
 * Em dev o HMR reavalia módulos; guardamos a instância em `globalThis` para
 * não abrir um pool de conexões novo a cada edição. Se o `prisma generate`
 * mudou os models (tabela nova), a instância guardada é a antiga e não teria
 * os models novos: a impressão digital dos models detecta isso e recria o
 * client, sem precisar reiniciar o servidor de dev.
 */
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaModels?: string;
};

const MODELS = Object.keys(Prisma.ModelName).join(",");

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma || globalForPrisma.prismaModels !== MODELS) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL não configurada. Veja o .env.example.");
    }
    void globalForPrisma.prisma?.$disconnect().catch(() => {});
    globalForPrisma.prismaModels = MODELS;
    globalForPrisma.prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }
  return globalForPrisma.prisma;
}
