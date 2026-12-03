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

const { reorderSubtasks, toggleSubtask } = await import("./subtasks");

const colunas = [
  { id: "feito", title: "Feito", position: 2 },
  { id: "todo", title: "Não iniciado", position: 0 },
  { id: "doing", title: "Fazendo", position: 1 },
];

function cardEm(columnId: string, subtasks: { id: string; done: boolean }[]) {
  mocks.prisma.subtask.findFirst.mockResolvedValue({ taskId: "t1" });
  mocks.prisma.task.findFirst.mockResolvedValue({
    id: "t1",
    columnId,
    subtasks,
  });
  mocks.prisma.column.findMany.mockResolvedValue(colunas);
  mocks.prisma.task.aggregate.mockResolvedValue({ _max: { position: 4 } });
}

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
});

describe("toggleSubtask — avanço automático", () => {
  it("ao completar 100%, move o card para o fim da próxima coluna", async () => {
    cardEm("doing", [
      { id: "s1", done: true },
      { id: "s2", done: false },
    ]);

    const r = await toggleSubtask({ id: "s2", done: true });

    expect(r).toEqual({
      ok: true,
      data: { advancedTo: { id: "feito", title: "Feito" } },
    });
    expect(mocks.prisma.subtask.updateMany).toHaveBeenCalledWith({
      where: { id: "s2", userId: "user_a" },
      data: { done: true },
    });
    expect(mocks.prisma.task.updateMany).toHaveBeenCalledWith({
      where: { id: "t1", userId: "user_a" },
      data: { columnId: "feito", position: 5, completedAt: expect.any(Date) },
    });
  });

  it("sem 100%, só marca a subtarefa", async () => {
    cardEm("todo", [
      { id: "s1", done: false },
      { id: "s2", done: false },
    ]);

    const r = await toggleSubtask({ id: "s1", done: true });

    expect(r).toEqual({ ok: true, data: { advancedTo: null } });
    expect(mocks.prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("na última coluna não há para onde ir", async () => {
    cardEm("feito", [{ id: "s1", done: false }]);
    const r = await toggleSubtask({ id: "s1", done: true });
    expect(r).toEqual({ ok: true, data: { advancedTo: null } });
    expect(mocks.prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("desmarcar nunca move o card", async () => {
    cardEm("todo", [{ id: "s1", done: true }]);
    await toggleSubtask({ id: "s1", done: false });
    expect(mocks.prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("subtarefa de outra conta é tratada como inexistente", async () => {
    mocks.prisma.subtask.findFirst.mockResolvedValue(null);
    const r = await toggleSubtask({ id: "s_de_b", done: true });
    expect(r).toEqual({ ok: false, error: "Subtarefa não encontrada." });
    expect(mocks.prisma.subtask.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "s_de_b", userId: "user_a" } }),
    );
    expect(mocks.prisma.subtask.updateMany).not.toHaveBeenCalled();
  });
});

describe("reorderSubtasks", () => {
  it("grava a nova ordem só dos itens da tarefa e da conta", async () => {
    mocks.prisma.subtask.findMany.mockResolvedValue([
      { id: "s1" },
      { id: "s2" },
    ]);
    mocks.prisma.subtask.updateMany.mockResolvedValue({ count: 1 });
    const r = await reorderSubtasks({ taskId: "t1", orderedIds: ["s2", "s1"] });
    expect(r).toEqual({ ok: true, data: undefined });
    expect(mocks.prisma.subtask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { taskId: "t1", userId: "user_a" } }),
    );
    expect(mocks.prisma.subtask.updateMany.mock.calls.map((c) => c[0])).toEqual(
      [
        {
          where: { id: "s2", taskId: "t1", userId: "user_a" },
          data: { position: 0 },
        },
        {
          where: { id: "s1", taskId: "t1", userId: "user_a" },
          data: { position: 1 },
        },
      ],
    );
  });

  it("recusa lista que não bate com a checklist (item de outra conta ou faltando)", async () => {
    mocks.prisma.subtask.findMany.mockResolvedValue([
      { id: "s1" },
      { id: "s2" },
    ]);
    const r = await reorderSubtasks({
      taskId: "t1",
      orderedIds: ["s1", "s_de_b"],
    });
    expect(r.ok).toBe(false);
    expect(mocks.prisma.subtask.updateMany).not.toHaveBeenCalled();
  });
});
