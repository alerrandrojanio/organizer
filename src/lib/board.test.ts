import { describe, expect, it } from "vitest";
import {
  applySubtaskToggle,
  archiveCutoff,
  type BoardColumn,
  checklistProgress,
  dueDateStatus,
  getNextColumnId,
  isChecklistComplete,
  isDateRangeValid,
  isSameIdSet,
  lastColumnId,
  matchesBoardFilter,
  moveTask,
  reorderColumns,
  reorderSubtasks,
  shouldAutoAdvance,
} from "./board";

function quadro(): BoardColumn[] {
  const tarefa = (id: string, columnId: string, position: number) => ({
    id,
    columnId,
    title: id,
    description: null,
    position,
    priority: false,
    startDate: null,
    dueDate: null,
    labels: [],
    ideaId: null,
    subtasks: [],
  });
  return [
    {
      id: "todo",
      title: "Não iniciado",
      position: 0,
      tasks: [tarefa("a", "todo", 0), tarefa("b", "todo", 1)],
    },
    {
      id: "doing",
      title: "Fazendo",
      position: 1,
      tasks: [
        {
          ...tarefa("c", "doing", 0),
          subtasks: [
            { id: "s1", title: "Rascunho", done: true, position: 0 },
            { id: "s2", title: "Revisão", done: false, position: 1 },
          ],
        },
      ],
    },
    {
      id: "done",
      title: "Feito",
      position: 2,
      tasks: [tarefa("d", "done", 0)],
    },
  ];
}

const ids = (colunas: BoardColumn[]) =>
  Object.fromEntries(
    colunas.map((c) => [c.id, c.tasks.map((t) => `${t.id}@${t.position}`)]),
  );

describe("checklist", () => {
  it("calcula o progresso", () => {
    expect(checklistProgress([{ done: true }, { done: false }])).toEqual({
      done: 1,
      total: 2,
      percent: 50,
    });
    expect(checklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it("checklist vazia não está concluída", () => {
    expect(isChecklistComplete([])).toBe(false);
    expect(isChecklistComplete([{ done: true }])).toBe(true);
  });

  it("só avança na transição para 100%", () => {
    expect(shouldAutoAdvance([{ done: false }], [{ done: true }])).toBe(true);
    expect(shouldAutoAdvance([{ done: true }], [{ done: true }])).toBe(false);
    expect(
      shouldAutoAdvance(
        [{ done: false }, { done: false }],
        [{ done: true }, { done: false }],
      ),
    ).toBe(false);
  });
});

describe("colunas", () => {
  it("acha a próxima coluna pela posição, não pela ordem do array", () => {
    const colunas = [
      { id: "z", position: 2 },
      { id: "x", position: 0 },
      { id: "y", position: 1 },
    ];
    expect(getNextColumnId(colunas, "x")).toBe("y");
    expect(getNextColumnId(colunas, "y")).toBe("z");
    expect(getNextColumnId(colunas, "z")).toBeNull();
    expect(getNextColumnId(colunas, "inexistente")).toBeNull();
  });

  it("reordena e renumera", () => {
    const r = reorderColumns(quadro(), ["done", "todo", "doing"]);
    expect(r.map((c) => `${c.id}@${c.position}`)).toEqual([
      "done@0",
      "todo@1",
      "doing@2",
    ]);
  });

  it("valida o conjunto de ids de uma reordenação", () => {
    expect(isSameIdSet(["a", "b"], ["b", "a"])).toBe(true);
    expect(isSameIdSet(["a", "b"], ["a", "c"])).toBe(false);
    expect(isSameIdSet(["a", "a"], ["a", "a"])).toBe(false);
    expect(isSameIdSet(["a"], ["a", "b"])).toBe(false);
  });
});

describe("moveTask", () => {
  it("move entre colunas e renumera origem e destino", () => {
    const r = moveTask(quadro(), "a", "doing", 1);
    expect(ids(r)).toEqual({
      todo: ["b@0"],
      doing: ["c@0", "a@1"],
      done: ["d@0"],
    });
    expect(r[1].tasks[1].columnId).toBe("doing");
  });

  it("reordena dentro da mesma coluna", () => {
    expect(ids(moveTask(quadro(), "a", "todo", 1)).todo).toEqual([
      "b@0",
      "a@1",
    ]);
  });

  it("limita o índice ao tamanho da coluna", () => {
    expect(ids(moveTask(quadro(), "a", "done", 99)).done).toEqual([
      "d@0",
      "a@1",
    ]);
  });

  it("ignora tarefa ou coluna inexistente", () => {
    const q = quadro();
    expect(moveTask(q, "x", "done", 0)).toBe(q);
    expect(moveTask(q, "a", "x", 0)).toBe(q);
  });
});

describe("applySubtaskToggle — regra de avanço automático", () => {
  it("ao marcar a última subtarefa, o card vai para o fim da próxima coluna", () => {
    const r = applySubtaskToggle(quadro(), "c", "s2", true);
    expect(r.advancedTo).toBe("done");
    expect(ids(r.columns)).toEqual({
      todo: ["a@0", "b@1"],
      doing: [],
      done: ["d@0", "c@1"],
    });
    expect(r.columns[2].tasks[1].subtasks.every((s) => s.done)).toBe(true);
  });

  it("sem 100%, o card fica onde está", () => {
    const r = applySubtaskToggle(quadro(), "c", "s1", false);
    expect(r.advancedTo).toBeNull();
    expect(ids(r.columns).doing).toEqual(["c@0"]);
  });

  it("na última coluna não há para onde avançar", () => {
    const q = quadro();
    q[2].tasks[0].subtasks = [
      { id: "s9", title: "x", done: false, position: 0 },
    ];
    const r = applySubtaskToggle(q, "d", "s9", true);
    expect(r.advancedTo).toBeNull();
    expect(ids(r.columns).done).toEqual(["d@0"]);
  });
});

describe("prazo", () => {
  const hoje = "2026-10-25";

  it("classifica o prazo em relação a hoje", () => {
    expect(dueDateStatus("2026-10-24", hoje)).toBe("overdue");
    expect(dueDateStatus("2026-10-25", hoje)).toBe("today");
    expect(dueDateStatus("2026-10-26", hoje)).toBe("soon");
    expect(dueDateStatus("2026-10-27", hoje)).toBe("soon");
    expect(dueDateStatus("2026-10-28", hoje)).toBe("later");
  });

  it("vira de mês sem erro", () => {
    expect(dueDateStatus("2026-11-01", "2026-10-31")).toBe("soon");
  });

  it("tarefa concluída nunca fica atrasada", () => {
    expect(dueDateStatus("2026-10-01", hoje, true)).toBe("later");
  });

  it("acha a última coluna pela posição", () => {
    expect(lastColumnId(quadro())).toBe("done");
    expect(lastColumnId([])).toBeNull();
  });
});

describe("filtros do quadro", () => {
  const hoje = "2026-10-25";
  const tarefa = (
    t: Partial<{ priority: boolean; dueDate: string | null; labels: string[] }>,
  ) => ({
    priority: false,
    dueDate: null,
    labels: [],
    ...t,
  });

  it("prioritárias, atrasadas, desta semana e por etiqueta", () => {
    expect(
      matchesBoardFilter(
        tarefa({ priority: true }),
        { kind: "priority" },
        hoje,
        false,
      ),
    ).toBe(true);
    expect(
      matchesBoardFilter(
        tarefa({ dueDate: "2026-10-20" }),
        { kind: "overdue" },
        hoje,
        false,
      ),
    ).toBe(true);
    expect(
      matchesBoardFilter(
        tarefa({ dueDate: "2026-10-20" }),
        { kind: "overdue" },
        hoje,
        true,
      ),
    ).toBe(false);
    expect(
      matchesBoardFilter(
        tarefa({ dueDate: "2026-10-31" }),
        { kind: "week" },
        hoje,
        false,
      ),
    ).toBe(true);
    expect(
      matchesBoardFilter(
        tarefa({ dueDate: "2026-11-01" }),
        { kind: "week" },
        hoje,
        false,
      ),
    ).toBe(false);
    expect(
      matchesBoardFilter(
        tarefa({ labels: ["cliente x"] }),
        { kind: "label", label: "cliente x" },
        hoje,
        false,
      ),
    ).toBe(true);
    expect(matchesBoardFilter(tarefa({}), { kind: "all" }, hoje, false)).toBe(
      true,
    );
  });

  it("arquiva concluídas há mais de 14 dias", () => {
    expect(archiveCutoff(new Date("2026-10-25T12:00:00Z")).toISOString()).toBe(
      "2026-10-11T12:00:00.000Z",
    );
  });
});

describe("isDateRangeValid", () => {
  it("aceita datas vazias, o mesmo dia e início antes do prazo", () => {
    expect(isDateRangeValid(null, null)).toBe(true);
    expect(isDateRangeValid("2026-10-20", null)).toBe(true);
    expect(isDateRangeValid(null, "2026-10-20")).toBe(true);
    expect(isDateRangeValid("2026-10-20", "2026-10-20")).toBe(true);
    expect(isDateRangeValid("2026-10-20", "2026-10-30")).toBe(true);
  });

  it("recusa início depois do prazo", () => {
    expect(isDateRangeValid("2026-10-31", "2026-10-30")).toBe(false);
  });
});

describe("reorderSubtasks", () => {
  it("reordena só a checklist da tarefa pedida e renumera as posições", () => {
    const novo = reorderSubtasks(quadro(), "c", ["s2", "s1"]);
    const c = novo.flatMap((col) => col.tasks).find((t) => t.id === "c");
    expect(c?.subtasks.map((s) => [s.id, s.position])).toEqual([
      ["s2", 0],
      ["s1", 1],
    ]);
    // As outras tarefas ficam como estavam.
    expect(novo[0].tasks).toEqual(quadro()[0].tasks);
  });
});
