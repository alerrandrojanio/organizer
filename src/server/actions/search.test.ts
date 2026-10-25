import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPrismaMock } from "./test-utils";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: undefined as unknown as ReturnType<typeof createPrismaMock>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => mocks.prisma }));

const { searchEverything } = await import("./search");
const { setTimeZone } = await import("./settings");

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
  mocks.prisma.event.findMany.mockResolvedValue([]);
  mocks.prisma.task.findMany.mockResolvedValue([]);
  mocks.prisma.idea.findMany.mockResolvedValue([]);
});

describe("searchEverything", () => {
  it("busca nas três tabelas sempre filtrando pela conta", async () => {
    const r = await searchEverything({ query: "proposta" });
    expect(r.ok).toBe(true);
    for (const modelo of ["event", "task", "idea"] as const) {
      const where = mocks.prisma[modelo].findMany.mock.calls[0][0].where;
      expect(where.userId).toBe("user_a");
    }
    // Tarefas e ideias arquivadas não aparecem.
    expect(
      mocks.prisma.task.findMany.mock.calls[0][0].where.archivedAt,
    ).toBeNull();
    expect(
      mocks.prisma.idea.findMany.mock.calls[0][0].where.archivedAt,
    ).toBeNull();
  });

  it("pede pelo menos 2 letras", async () => {
    expect(await searchEverything({ query: "a" })).toEqual({
      ok: false,
      error: "Digite pelo menos 2 letras.",
    });
  });
});

describe("setTimeZone", () => {
  it("aceita fuso válido e recusa inválido", async () => {
    mocks.prisma.user.updateMany.mockResolvedValue({ count: 1 });
    expect((await setTimeZone({ timeZone: "America/Manaus" })).ok).toBe(true);
    expect(mocks.prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user_a" },
      data: { timeZone: "America/Manaus" },
    });
    expect(await setTimeZone({ timeZone: "Marte/Olympus" })).toEqual({
      ok: false,
      error: "Fuso horário inválido.",
    });
  });
});
