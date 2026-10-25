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

const { createEvent, deleteEvent, moveEvent, resizeEvent, updateEvent } =
  await import("./events");

const evento = {
  title: "Planejamento semanal",
  date: "2026-10-26",
  startMinute: 540,
  endMinute: 630,
};

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
});

describe("createEvent", () => {
  it("salva o dia ao meio-dia UTC e com o userId da sessão", async () => {
    mocks.prisma.event.create.mockImplementation(({ data }) => ({
      id: "e1",
      description: null,
      color: "NEUTRAL",
      ideaId: null,
      ...data,
    }));

    const r = await createEvent(evento);

    expect(r.ok).toBe(true);
    const { data } = mocks.prisma.event.create.mock.calls[0][0];
    expect(data.userId).toBe("user_a");
    expect(data.date.toISOString()).toBe("2026-10-26T12:00:00.000Z");
    expect(mocks.prisma.user.createMany).toHaveBeenCalledWith({
      data: [{ id: "user_a" }],
      skipDuplicates: true,
    });
  });

  it("valida com mensagem em pt-BR", async () => {
    const r = await createEvent({ ...evento, endMinute: 500 });
    expect(r).toEqual({
      ok: false,
      error: "O término deve ser depois do início.",
    });
    expect(mocks.prisma.event.create).not.toHaveBeenCalled();
  });

  it("não aceita ideia de outra conta", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue(null);
    const r = await createEvent({ ...evento, ideaId: "idea_de_b" });
    expect(r).toEqual({ ok: false, error: "Ideia não encontrada." });
    expect(mocks.prisma.idea.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "idea_de_b", userId: "user_a" } }),
    );
  });

  it("sem sessão, não toca no banco", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    await expect(createEvent(evento)).rejects.toThrow("Sessão expirada");
    expect(mocks.prisma.event.create).not.toHaveBeenCalled();
  });
});

describe("moveEvent (drag and drop)", () => {
  it("recalcula o término no servidor a partir da duração salva", async () => {
    mocks.prisma.event.findFirst.mockResolvedValue({
      startMinute: 540,
      endMinute: 630,
    });

    const r = await moveEvent({
      id: "e1",
      date: "2026-10-28",
      startMinute: 720,
    });

    expect(r.ok).toBe(true);
    expect(mocks.prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: "e1", userId: "user_a" },
      data: {
        date: new Date("2026-10-28T12:00:00.000Z"),
        startMinute: 720,
        endMinute: 810,
      },
    });
  });

  it("recusa mover para um horário que passaria da meia-noite", async () => {
    mocks.prisma.event.findFirst.mockResolvedValue({
      startMinute: 540,
      endMinute: 660,
    });
    const r = await moveEvent({
      id: "e1",
      date: "2026-10-28",
      startMinute: 1380,
    });
    expect(r.ok).toBe(false);
    expect(mocks.prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it("evento de outra conta é tratado como inexistente", async () => {
    mocks.prisma.event.findFirst.mockResolvedValue(null);
    const r = await moveEvent({
      id: "e_de_b",
      date: "2026-10-28",
      startMinute: 600,
    });
    expect(r).toEqual({ ok: false, error: "Evento não encontrado." });
    expect(mocks.prisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "e_de_b", userId: "user_a" } }),
    );
  });
});

describe("updateEvent / deleteEvent", () => {
  it("filtram por id e userId", async () => {
    mocks.prisma.event.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.event.deleteMany.mockResolvedValue({ count: 0 });

    expect(await updateEvent("e_de_b", evento)).toEqual({
      ok: false,
      error: "Evento não encontrado.",
    });
    expect(await deleteEvent({ id: "e_de_b" })).toEqual({
      ok: false,
      error: "Evento não encontrado.",
    });
    expect(mocks.prisma.event.updateMany.mock.calls[0][0].where).toEqual({
      id: "e_de_b",
      userId: "user_a",
    });
    expect(mocks.prisma.event.deleteMany.mock.calls[0][0].where).toEqual({
      id: "e_de_b",
      userId: "user_a",
    });
  });
});

describe("séries, redimensionar e bloco de foco", () => {
  const serie = {
    id: "s1",
    userId: "user_a",
    title: "Planejamento semanal",
    description: null,
    color: "NEUTRAL",
    ideaId: null,
    taskId: null,
    date: new Date("2026-10-26T12:00:00Z"),
    startMinute: 540,
    endMinute: 630,
    recurrence: "WEEKLY",
  };

  it("mover uma ocorrência tira só ela da série e cria um evento avulso", async () => {
    mocks.prisma.event.findFirst.mockResolvedValue(serie);

    const r = await moveEvent({
      id: "s1",
      date: "2026-11-03",
      startMinute: 600,
      occurrenceDate: "2026-11-02",
    });

    expect(r.ok).toBe(true);
    expect(mocks.prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: "s1", userId: "user_a" },
      data: {
        excludedDates: { push: new Date("2026-11-02T12:00:00.000Z") },
      },
    });
    const { data } = mocks.prisma.event.create.mock.calls[0][0];
    expect(data).toMatchObject({
      userId: "user_a",
      title: "Planejamento semanal",
      startMinute: 600,
      endMinute: 690,
    });
    expect(data.recurrence).toBeUndefined();
  });

  it("excluir só um dia da série adiciona a exclusão; a série continua", async () => {
    mocks.prisma.event.updateMany.mockResolvedValue({ count: 1 });
    const r = await deleteEvent({
      id: "s1",
      scope: "occurrence",
      occurrenceDate: "2026-11-02",
    });
    expect(r.ok).toBe(true);
    expect(mocks.prisma.event.deleteMany).not.toHaveBeenCalled();
    expect(mocks.prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: "s1", userId: "user_a", recurrence: { not: null } },
      data: {
        excludedDates: { push: new Date("2026-11-02T12:00:00.000Z") },
      },
    });
  });

  it("redimensionar valida contra o início salvo no banco", async () => {
    mocks.prisma.event.findFirst.mockResolvedValue({ startMinute: 540 });
    expect(await resizeEvent({ id: "e1", endMinute: 540 })).toEqual({
      ok: false,
      error: "O término deve ser depois do início.",
    });
    expect(mocks.prisma.event.updateMany).not.toHaveBeenCalled();

    expect((await resizeEvent({ id: "e1", endMinute: 660 })).ok).toBe(true);
    expect(mocks.prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: "e1", userId: "user_a" },
      data: { endMinute: 660 },
    });
  });

  it("série precisa terminar depois do primeiro dia", async () => {
    const r = await createEvent({
      ...evento,
      recurrence: "WEEKLY",
      recurrenceUntil: "2026-10-01",
    });
    expect(r).toEqual({
      ok: false,
      error: "A repetição precisa terminar depois do primeiro dia.",
    });
  });

  it("bloco de foco não aceita tarefa de outra conta", async () => {
    mocks.prisma.task.findFirst.mockResolvedValue(null);
    const r = await createEvent({ ...evento, taskId: "t_de_b" });
    expect(r).toEqual({ ok: false, error: "Tarefa não encontrada." });
    expect(mocks.prisma.task.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t_de_b", userId: "user_a" } }),
    );
    expect(mocks.prisma.event.create).not.toHaveBeenCalled();
  });
});
