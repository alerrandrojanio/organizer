import { vi } from "vitest";

/**
 * Prisma falso para testes de action: cada método é um vi.fn() e
 * `$transaction` roda o callback com o próprio mock (ou resolve a lista).
 */
export function createPrismaMock() {
  const modelo = () => ({
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
    aggregate: vi.fn(),
  });
  const prisma = {
    user: modelo(),
    event: modelo(),
    column: modelo(),
    task: modelo(),
    subtask: modelo(),
    idea: modelo(),
    ideaImage: modelo(),
    snippet: modelo(),
    snippetFile: modelo(),
    snippetShare: modelo(),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((arg: unknown) =>
    typeof arg === "function" ? arg(prisma) : Promise.all(arg as unknown[]),
  );
  return prisma;
}

export type PrismaMock = ReturnType<typeof createPrismaMock>;
