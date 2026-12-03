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

const {
  createTask,
  moveTask,
  setTaskArchived,
  setTaskDueDate,
  setTaskLabels,
  setTaskPriority,
  setTaskStartDate,
} = await import("./tasks");
const { reorderColumns } = await import("./columns");

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
  // Quadro padrão: "done" é a última coluna (a de concluído).
  mocks.prisma.column.findMany.mockResolvedValue([
    { id: "todo", position: 0 },
    { id: "doing", position: 1 },
    { id: "done", position: 2 },
  ]);
});

describe("moveTask (drag and drop)", () => {
  it("renumera a coluna de destino a partir do banco, inserindo no índice pedido", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({ id: "t9" });
    mocks.prisma.column.findFirst.mockResolvedValue({ id: "doing" });
    mocks.prisma.task.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);

    const r = await moveTask({ taskId: "t9", toColumnId: "doing", toIndex: 1 });

    expect(r.ok).toBe(true);
    const chamadas = mocks.prisma.task.updateMany.mock.calls.map((c) => c[0]);
    expect(chamadas).toEqual([
      { where: { id: "a", userId: "user_a" }, data: { position: 0 } },
      {
        where: { id: "t9", userId: "user_a" },
        data: { position: 1, columnId: "doing", completedAt: null },
      },
      { where: { id: "b", userId: "user_a" }, data: { position: 2 } },
    ]);
  });

  it("índice além do fim vai para o fim", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({ id: "t9" });
    mocks.prisma.column.findFirst.mockResolvedValue({ id: "doing" });
    mocks.prisma.task.findMany.mockResolvedValue([{ id: "a" }]);

    await moveTask({ taskId: "t9", toColumnId: "doing", toIndex: 50 });

    const ultima = mocks.prisma.task.updateMany.mock.calls.at(-1)?.[0];
    expect(ultima).toEqual({
      where: { id: "t9", userId: "user_a" },
      data: { position: 1, columnId: "doing", completedAt: null },
    });
  });

  it("não move para coluna de outra conta", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({ id: "t9" });
    mocks.prisma.column.findFirst.mockResolvedValue(null);

    const r = await moveTask({
      taskId: "t9",
      toColumnId: "col_de_b",
      toIndex: 0,
    });

    expect(r).toEqual({ ok: false, error: "Coluna não encontrada." });
    expect(mocks.prisma.column.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "col_de_b", userId: "user_a" } }),
    );
    expect(mocks.prisma.task.updateMany).not.toHaveBeenCalled();
  });
});

describe("createTask", () => {
  it("cria no fim da coluna do próprio usuário", async () => {
    mocks.prisma.column.findFirst.mockResolvedValue({ id: "todo" });
    mocks.prisma.task.aggregate.mockResolvedValue({ _max: { position: 2 } });
    mocks.prisma.task.create.mockResolvedValue({ id: "t1" });

    const r = await createTask({
      columnId: "todo",
      title: "  Escrever proposta ",
    });

    expect(r).toEqual({ ok: true, data: { id: "t1" } });
    expect(mocks.prisma.task.create).toHaveBeenCalledWith({
      data: {
        userId: "user_a",
        columnId: "todo",
        title: "Escrever proposta",
        description: null,
        position: 3,
        completedAt: null,
      },
      select: { id: true },
    });
  });
});

describe("reorderColumns", () => {
  it("recusa uma ordem com coluna de outra conta", async () => {
    mocks.prisma.column.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);

    const r = await reorderColumns({ orderedIds: ["b", "col_de_b"] });

    expect(r.ok).toBe(false);
    expect(mocks.prisma.column.updateMany).not.toHaveBeenCalled();
  });

  it("grava a nova posição de cada coluna", async () => {
    mocks.prisma.column.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);

    const r = await reorderColumns({ orderedIds: ["b", "a"] });

    expect(r.ok).toBe(true);
    expect(mocks.prisma.column.updateMany.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: "b", userId: "user_a" }, data: { position: 0 } },
      { where: { id: "a", userId: "user_a" }, data: { position: 1 } },
    ]);
  });
});

describe("prioridade e prazo", () => {
  it("prioritária sobe para o topo da coluna, filtrando por userId", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({ columnId: "todo" });
    mocks.prisma.task.aggregate.mockResolvedValue({ _min: { position: 0 } });
    const r = await setTaskPriority({ id: "t1", priority: true });
    expect(r.ok).toBe(true);
    expect(mocks.prisma.task.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t1", userId: "user_a" } }),
    );
    expect(mocks.prisma.task.updateMany).toHaveBeenCalledWith({
      where: { id: "t1", userId: "user_a" },
      data: { priority: true, position: -1 },
    });
  });

  it("tirar a prioridade não mexe na posição", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({ columnId: "todo" });
    await setTaskPriority({ id: "t1", priority: false });
    expect(mocks.prisma.task.updateMany).toHaveBeenCalledWith({
      where: { id: "t1", userId: "user_a" },
      data: { priority: false },
    });
  });

  it("mover para a última coluna marca a conclusão; sair dela desmarca", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue({
      id: "t9",
      completedAt: null,
    });
    mocks.prisma.column.findFirst.mockResolvedValue({ id: "done" });
    mocks.prisma.task.findMany.mockResolvedValue([]);
    await moveTask({ taskId: "t9", toColumnId: "done", toIndex: 0 });
    const concluida = mocks.prisma.task.updateMany.mock.calls[0][0].data;
    expect(concluida.completedAt).toBeInstanceOf(Date);

    mocks.prisma.task.updateMany.mockClear();
    mocks.prisma.task.findFirst.mockResolvedValue({
      id: "t9",
      completedAt: new Date(),
    });
    mocks.prisma.column.findFirst.mockResolvedValue({ id: "doing" });
    await moveTask({ taskId: "t9", toColumnId: "doing", toIndex: 0 });
    expect(mocks.prisma.task.updateMany.mock.calls[0][0].data).toEqual({
      position: 0,
      columnId: "doing",
      completedAt: null,
    });
  });

  it("etiquetas são limpas e arquivar/restaurar filtra por userId", async () => {
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 1 });
    await setTaskLabels({
      id: "t1",
      labels: ["#Cliente X", "cliente x", " Site "],
    });
    await setTaskArchived({ id: "t1", value: true });
    await setTaskArchived({ id: "t1", value: false });
    const [etiquetas, arquivar, restaurar] =
      mocks.prisma.task.updateMany.mock.calls.map((c) => c[0]);
    expect(etiquetas).toEqual({
      where: { id: "t1", userId: "user_a" },
      data: { labels: ["cliente x", "site"] },
    });
    expect(arquivar.data.archivedAt).toBeInstanceOf(Date);
    expect(restaurar.data).toEqual({ archivedAt: null });
  });

  it("salva o prazo ao meio-dia UTC e remove com null", async () => {
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 1 });
    await setTaskDueDate({ id: "t1", dueDate: "2026-10-30" });
    await setTaskDueDate({ id: "t1", dueDate: null });
    const [definir, remover] = mocks.prisma.task.updateMany.mock.calls.map(
      (c) => c[0].data,
    );
    expect(definir.dueDate.toISOString()).toBe("2026-10-30T12:00:00.000Z");
    expect(remover).toEqual({ dueDate: null });
  });

  it("salva o início ao meio-dia UTC, exigindo prazo vazio ou no mesmo dia/depois", async () => {
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 1 });
    await setTaskStartDate({ id: "t1", startDate: "2026-10-20" });
    await setTaskStartDate({ id: "t1", startDate: null });
    const [definir, remover] = mocks.prisma.task.updateMany.mock.calls.map(
      (c) => c[0],
    );
    expect(definir.data.startDate.toISOString()).toBe(
      "2026-10-20T12:00:00.000Z",
    );
    expect(definir.where.userId).toBe("user_a");
    expect(definir.where.OR).toEqual([
      { dueDate: null },
      { dueDate: { gte: definir.data.startDate } },
    ]);
    expect(remover.data).toEqual({ startDate: null });
    expect(remover.where.OR).toBeUndefined();
  });

  it("recusa início depois do prazo (e prazo antes do início)", async () => {
    // A consulta condicional não casou, mas a tarefa existe: é a regra das datas.
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.task.findFirst.mockResolvedValue({ id: "t1" });
    expect(
      await setTaskStartDate({ id: "t1", startDate: "2026-11-30" }),
    ).toEqual({ ok: false, error: "O início não pode ser depois do prazo." });
    expect(await setTaskDueDate({ id: "t1", dueDate: "2026-10-01" })).toEqual({
      ok: false,
      error: "O início não pode ser depois do prazo.",
    });
  });

  it("início de tarefa de outra conta: não encontrada", async () => {
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.task.findFirst.mockResolvedValue(null);
    expect(
      await setTaskStartDate({ id: "t_de_b", startDate: "2026-10-20" }),
    ).toEqual({ ok: false, error: "Tarefa não encontrada." });
    expect(mocks.prisma.task.findFirst.mock.calls[0][0].where).toEqual({
      id: "t_de_b",
      userId: "user_a",
    });
  });

  it("recusa data inválida e tarefa de outra conta", async () => {
    expect((await setTaskDueDate({ id: "t1", dueDate: "2026-02-31" })).ok).toBe(
      false,
    );
    mocks.prisma.task.updateMany.mockResolvedValue({ count: 0 });
    expect(await setTaskPriority({ id: "t_de_b", priority: true })).toEqual({
      ok: false,
      error: "Tarefa não encontrada.",
    });
  });
});
