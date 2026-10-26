import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Teste de integração contra um Postgres de verdade (opcional).
 *
 *   TEST_DATABASE_URL="postgres://..." npm test
 *
 * Use um banco descartável (ex.: `npx prisma dev`) com as migrações aplicadas.
 * Cria duas contas fictícias, confere que uma não enxerga nem altera nada da
 * outra, e apaga tudo no final (cascata a partir de User).
 */
const URL_TESTE = process.env.TEST_DATABASE_URL;

const mocks = vi.hoisted(() => ({ userId: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: mocks.userId }),
}));

const A = `user_teste_a_${Date.now()}`;
const B = `user_teste_b_${Date.now()}`;
const como = (userId: string) => {
  mocks.userId = userId;
};

process.env.IMAGE_URL_SECRET ??= "segredo-de-teste";

describe.skipIf(!URL_TESTE)("isolamento entre contas (Postgres real)", () => {
  let mod: {
    events: typeof import("./events");
    tasks: typeof import("./tasks");
    subtasks: typeof import("./subtasks");
    ideas: typeof import("./ideas");
    columns: typeof import("./columns");
    search: typeof import("./search");
    work: typeof import("@/server/data/work-data");
    calendar: typeof import("@/server/data/calendar-data");
    ideasData: typeof import("@/server/data/ideas-data");
    prisma: typeof import("@/lib/prisma");
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_TESTE;
    mod = {
      events: await import("./events"),
      tasks: await import("./tasks"),
      subtasks: await import("./subtasks"),
      ideas: await import("./ideas"),
      columns: await import("./columns"),
      search: await import("./search"),
      work: await import("@/server/data/work-data"),
      calendar: await import("@/server/data/calendar-data"),
      ideasData: await import("@/server/data/ideas-data"),
      prisma: await import("@/lib/prisma"),
    };
  });

  afterAll(async () => {
    if (!mod) return;
    await mod.prisma
      .getPrisma()
      .user.deleteMany({ where: { id: { in: [A, B] } } });
    await mod.prisma.getPrisma().$disconnect();
  });

  it("agenda: B não vê nem move o evento de A", async () => {
    como(A);
    const criado = await mod.events.createEvent({
      title: "Planejamento semanal",
      date: "2026-10-26",
      startMinute: 540,
      endMinute: 630,
    });
    expect(criado.ok).toBe(true);
    if (!criado.ok) return;

    como(B);
    expect(
      await mod.calendar.getRangeEvents("2026-10-26", "2026-11-01"),
    ).toEqual([]);
    expect(
      await mod.events.moveEvent({
        id: criado.data.id,
        date: "2026-10-27",
        startMinute: 600,
      }),
    ).toEqual({ ok: false, error: "Evento não encontrado." });
    expect(await mod.events.deleteEvent({ id: criado.data.id })).toEqual({
      ok: false,
      error: "Evento não encontrado.",
    });

    como(A);
    expect(
      (
        await mod.events.moveEvent({
          id: criado.data.id,
          date: "2026-10-28",
          startMinute: 720,
        })
      ).ok,
    ).toBe(true);
    const [movido] = await mod.calendar.getRangeEvents(
      "2026-10-26",
      "2026-11-01",
    );
    expect(movido).toMatchObject({
      date: "2026-10-28",
      startMinute: 720,
      endMinute: 810,
    });
  });

  it("kanban: colunas padrão criadas uma única vez", async () => {
    como(A);
    // Sequencial de propósito: o `prisma dev` (PGlite) atende uma conexão por
    // vez. A garantia contra acessos simultâneos é o updateMany condicional
    // em `ensureBoard`, atômico num Postgres de verdade.
    await mod.work.getBoard();
    await mod.work.ensureBoard(A);
    const quadro = await mod.work.getBoard();
    expect(quadro.map((c) => c.title)).toEqual([
      "Não iniciado",
      "Fazendo",
      "Feito",
    ]);
  });

  it("kanban: checklist 100% avança o card; B não mexe no card de A", async () => {
    como(A);
    const [todo, doing] = await mod.work.getBoard();
    const tarefa = await mod.tasks.createTask({
      columnId: todo.id,
      title: "Redigir proposta",
    });
    expect(tarefa.ok).toBe(true);
    if (!tarefa.ok) return;
    const s1 = await mod.subtasks.createSubtask({
      taskId: tarefa.data.id,
      title: "Rascunho",
    });
    const s2 = await mod.subtasks.createSubtask({
      taskId: tarefa.data.id,
      title: "Revisão",
    });
    if (!s1.ok || !s2.ok) throw new Error("subtarefas não criadas");

    como(B);
    expect(
      await mod.subtasks.toggleSubtask({ id: s1.data.id, done: true }),
    ).toEqual({
      ok: false,
      error: "Subtarefa não encontrada.",
    });
    expect(
      await mod.tasks.moveTask({
        taskId: tarefa.data.id,
        toColumnId: doing.id,
        toIndex: 0,
      }),
    ).toEqual({ ok: false, error: "Tarefa não encontrada." });
    // B tem o próprio quadro e não enxerga as colunas de A.
    const quadroB = await mod.work.getBoard();
    expect(quadroB.flatMap((c) => c.tasks)).toEqual([]);
    expect(
      await mod.tasks.createTask({ columnId: todo.id, title: "Intrusa" }),
    ).toEqual({ ok: false, error: "Coluna não encontrada." });

    como(A);
    expect(
      await mod.subtasks.toggleSubtask({ id: s1.data.id, done: true }),
    ).toEqual({
      ok: true,
      data: { advancedTo: null },
    });
    expect(
      await mod.subtasks.toggleSubtask({ id: s2.data.id, done: true }),
    ).toEqual({
      ok: true,
      data: { advancedTo: { id: doing.id, title: "Fazendo" } },
    });
    const depois = await mod.work.getBoard();
    expect(depois[1].tasks.map((t) => t.title)).toEqual(["Redigir proposta"]);
    expect(depois[0].tasks).toEqual([]);
  });

  it("ideias: captura, busca de dados e conversão em tarefa ficam na conta certa", async () => {
    como(A);
    const ideia = await mod.ideas.captureIdea({
      text: "App de receitas. Sugere pratos com o que tem na geladeira #produto",
    });
    expect(ideia.ok).toBe(true);
    if (!ideia.ok) return;

    como(B);
    expect(await mod.ideasData.getIdeas()).toEqual([]);
    expect(
      await mod.ideas.convertIdeaToTask({ ideaId: ideia.data.id }),
    ).toEqual({
      ok: false,
      error: "Ideia não encontrada.",
    });

    como(A);
    const conv = await mod.ideas.convertIdeaToTask({ ideaId: ideia.data.id });
    expect(conv).toMatchObject({
      ok: true,
      data: { columnTitle: "Não iniciado" },
    });
    const [lista] = await mod.ideasData.getIdeas();
    expect(lista).toMatchObject({
      title: "App de receitas",
      summary: "Sugere pratos com o que tem na geladeira",
      tags: ["produto"],
      taskCount: 1,
    });
  });

  it("colunas: B não reordena nem exclui colunas de A", async () => {
    como(A);
    const quadroA = await mod.work.getBoard();
    como(B);
    expect(
      (
        await mod.columns.reorderColumns({
          orderedIds: quadroA.map((c) => c.id),
        })
      ).ok,
    ).toBe(false);
    expect(await mod.columns.deleteColumn({ id: quadroA[0].id })).toEqual({
      ok: false,
      error: "Coluna não encontrada.",
    });
    como(A);
    expect((await mod.work.getBoard()).length).toBe(3);
  });
  it("série semanal: expande, move só uma ocorrência e B não vê nada", async () => {
    como(A);
    const s = await mod.events.createEvent({
      title: "Planejamento semanal",
      date: "2026-10-26",
      startMinute: 540,
      endMinute: 630,
      recurrence: "WEEKLY",
    });
    expect(s.ok).toBe(true);
    if (!s.ok) return;

    const tres = await mod.calendar.getRangeEvents("2026-10-26", "2026-11-15");
    expect(tres.filter((e) => e.id === s.data.id).map((e) => e.date)).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
    ]);

    // Move só a de 02/11 para terça 10h.
    expect(
      (
        await mod.events.moveEvent({
          id: s.data.id,
          date: "2026-11-03",
          startMinute: 600,
          occurrenceDate: "2026-11-02",
        })
      ).ok,
    ).toBe(true);
    const semana = await mod.calendar.getRangeEvents(
      "2026-11-02",
      "2026-11-08",
    );
    expect(
      semana
        .filter((e) => e.title === "Planejamento semanal")
        .map((e) => `${e.date} ${e.startMinute} ${e.recurrence ?? "único"}`),
    ).toEqual(["2026-11-03 600 único"]);

    como(B);
    expect(
      await mod.calendar.getRangeEvents("2026-10-26", "2026-11-15"),
    ).toEqual([]);
    expect(
      await mod.events.deleteEvent({
        id: s.data.id,
        scope: "occurrence",
        occurrenceDate: "2026-11-09",
      }),
    ).toEqual({ ok: false, error: "Evento não encontrado." });
  });

  it("busca global e arquivamento respeitam a conta", async () => {
    como(B);
    const busca = await mod.search.searchEverything({ query: "proposta" });
    expect(busca).toEqual({
      ok: true,
      data: { events: [], tasks: [], ideas: [] },
    });

    como(A);
    const deA = await mod.search.searchEverything({ query: "proposta" });
    expect(deA.ok && deA.data.tasks.map((t) => t.title)).toEqual([
      "Redigir proposta",
    ]);
    const id = deA.ok ? deA.data.tasks[0].id : "";

    como(B);
    expect(await mod.tasks.setTaskArchived({ id, value: true })).toEqual({
      ok: false,
      error: "Tarefa não encontrada.",
    });

    como(A);
    expect((await mod.tasks.setTaskArchived({ id, value: true })).ok).toBe(
      true,
    );
    expect(
      (await mod.work.getBoard()).flatMap((c) => c.tasks).map((t) => t.id),
    ).not.toContain(id);
    expect((await mod.work.getArchivedTasks()).map((t) => t.id)).toContain(id);
  });
  it("imagem de ideia: grava os bytes e só o dono consegue ler", async () => {
    const { GET } = await import("@/app/api/ideas/images/[id]/route");
    const webp = Buffer.from(
      "UklGRkYAAABXRUJQVlA4IDoAAAAwAwCdASolABUAPm02l0ikIyIhJWgAgA2JZwB2AABX74bgAP7guX//sWctgXj//+Zo+832W9DgAAAA",
      "base64",
    );
    const fd = new FormData();
    fd.append("text", "Print do layout");
    fd.append("images", new File([webp], "print.webp", { type: "image/webp" }));

    como(A);
    const criada = await mod.ideas.captureIdeaWithImages(fd);
    expect(criada.ok).toBe(true);
    const ideia = (await mod.ideasData.getIdeas()).find(
      (i) => i.title === "Print do layout",
    );
    expect(ideia?.images).toHaveLength(1);
    const imagemId = ideia?.images[0].id ?? "";
    expect(ideia?.images[0]).toMatchObject({ width: 37, height: 21 });

    // A listagem do dono traz a URL assinada; é ela que o <img> usa.
    const src = ideia?.images[0].src ?? "";
    const pedir = (caminho: string) =>
      GET(new Request(`http://x${caminho}`), {
        params: Promise.resolve({ id: imagemId }),
      });
    const doDono = await pedir(src);
    expect(doDono.status).toBe(200);
    expect(Buffer.from(await doDono.arrayBuffer()).equals(webp)).toBe(true);

    como(B);
    // B não lista a imagem de A e não consegue montar uma URL válida para ela.
    expect((await mod.ideasData.getIdeas()).flatMap((i) => i.images)).toEqual(
      [],
    );
    expect((await pedir(`/api/ideas/images/${imagemId}`)).status).toBe(403);
    expect(await mod.ideas.deleteIdeaImage({ id: imagemId })).toEqual({
      ok: false,
      error: "Imagem não encontrada.",
    });
  });
});
