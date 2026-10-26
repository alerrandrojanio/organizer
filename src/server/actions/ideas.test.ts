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
  captureIdea,
  convertIdeaToTask,
  setIdeaArchived,
  setIdeaPinned,
  updateIdea,
} = await import("./ideas");

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
  // Quadro já criado (ensureBoard não cria colunas de novo).
  mocks.prisma.user.updateMany.mockResolvedValue({ count: 0 });
});

describe("captureIdea", () => {
  it("separa título, resumo e tags no servidor", async () => {
    mocks.prisma.idea.create.mockResolvedValue({ id: "i1" });

    await captureIdea({ text: "Podcast de finanças. Episódios curtos #audio" });

    expect(mocks.prisma.idea.create).toHaveBeenCalledWith({
      data: {
        userId: "user_a",
        title: "Podcast de finanças",
        summary: "Episódios curtos",
        tags: ["audio"],
      },
      select: { id: true },
    });
  });

  it("recusa texto vazio", async () => {
    const r = await captureIdea({ text: "   " });
    expect(r).toEqual({ ok: false, error: "Escreva ou dite a ideia." });
  });
});

describe("updateIdea", () => {
  it("limpa as tags e filtra por userId", async () => {
    mocks.prisma.idea.updateMany.mockResolvedValue({ count: 1 });

    await updateIdea({
      id: "i1",
      title: "App",
      summary: "",
      tags: ["#Produto", "produto", " IA "],
    });

    expect(mocks.prisma.idea.updateMany).toHaveBeenCalledWith({
      where: { id: "i1", userId: "user_a" },
      data: { title: "App", summary: null, tags: ["produto", "ia"] },
    });
  });
});

describe("convertIdeaToTask", () => {
  it("cria o card no fim da primeira coluna, ligado à ideia", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue({
      id: "i1",
      title: "App de receitas",
      summary: "Com IA",
      tasks: [],
    });
    mocks.prisma.column.findFirst.mockResolvedValue({
      id: "todo",
      title: "Não iniciado",
    });
    mocks.prisma.task.aggregate.mockResolvedValue({ _max: { position: null } });
    mocks.prisma.task.create.mockResolvedValue({ id: "t1" });

    const r = await convertIdeaToTask({ ideaId: "i1" });

    expect(r).toEqual({
      ok: true,
      data: { taskId: "t1", columnTitle: "Não iniciado" },
    });
    expect(mocks.prisma.column.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user_a" } }),
    );
    expect(mocks.prisma.task.create).toHaveBeenCalledWith({
      data: {
        userId: "user_a",
        columnId: "todo",
        title: "App de receitas",
        description: "Com IA",
        ideaId: "i1",
        position: 0,
      },
      select: { id: true },
    });
  });

  it("ideia que já virou tarefa não é convertida de novo", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue({
      id: "i1",
      title: "App de receitas",
      summary: null,
      tasks: [{ id: "t1" }],
    });
    const r = await convertIdeaToTask({ ideaId: "i1" });
    expect(r).toEqual({
      ok: false,
      error: "Esta ideia já virou tarefa. Abra a tarefa pelo card da ideia.",
    });
    expect(mocks.prisma.task.create).not.toHaveBeenCalled();
  });

  it("ideia de outra conta não é convertida", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue(null);
    const r = await convertIdeaToTask({ ideaId: "i_de_b" });
    expect(r).toEqual({ ok: false, error: "Ideia não encontrada." });
    expect(mocks.prisma.task.create).not.toHaveBeenCalled();
  });
});

describe("fixar e arquivar", () => {
  it("fixa, solta e arquiva (arquivar também solta) filtrando por userId", async () => {
    mocks.prisma.idea.updateMany.mockResolvedValue({ count: 1 });
    await setIdeaPinned({ id: "i1", value: true });
    await setIdeaPinned({ id: "i1", value: false });
    await setIdeaArchived({ id: "i1", value: true });
    const [fixar, soltar, arquivar] =
      mocks.prisma.idea.updateMany.mock.calls.map((c) => c[0]);
    expect(fixar.where).toEqual({ id: "i1", userId: "user_a" });
    expect(fixar.data.pinnedAt).toBeInstanceOf(Date);
    expect(soltar.data).toEqual({ pinnedAt: null });
    expect(arquivar.data.archivedAt).toBeInstanceOf(Date);
    expect(arquivar.data.pinnedAt).toBeNull();
  });

  it("ideia de outra conta não é alterada", async () => {
    mocks.prisma.idea.updateMany.mockResolvedValue({ count: 0 });
    expect(await setIdeaArchived({ id: "i_de_b", value: true })).toEqual({
      ok: false,
      error: "Ideia não encontrada.",
    });
  });
});
