import { diffDaysISO } from "./dates";

/**
 * Regras do quadro Kanban, sem banco: usadas na tela (atualização otimista) e
 * no servidor (que recalcula tudo e nunca confia na posição vinda do cliente).
 */

export const DEFAULT_COLUMNS = ["Não iniciado", "Fazendo", "Feito"] as const;

export type BoardSubtask = {
  id: string;
  title: string;
  done: boolean;
  position: number;
};

export type BoardTask = {
  id: string;
  columnId: string;
  title: string;
  description: string | null;
  position: number;
  /** Card prioritário (destacado no quadro). */
  priority: boolean;
  /** Início (opcional), "yyyy-MM-dd". Nunca depois do prazo. */
  startDate: string | null;
  /** Prazo (fim) para estar pronta, "yyyy-MM-dd". Aparece na agenda. */
  dueDate: string | null;
  /** Etiquetas em minúsculas. */
  labels: string[];
  ideaId: string | null;
  subtasks: BoardSubtask[];
};

export type BoardColumn = {
  id: string;
  title: string;
  position: number;
  tasks: BoardTask[];
};

export type ChecklistProgress = {
  done: number;
  total: number;
  percent: number;
};

export function checklistProgress(
  subtasks: Pick<BoardSubtask, "done">[],
): ChecklistProgress {
  const total = subtasks.length;
  const done = subtasks.filter((s) => s.done).length;
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

/** Checklist 100% marcada. Uma checklist vazia não conta como concluída. */
export function isChecklistComplete(
  subtasks: Pick<BoardSubtask, "done">[],
): boolean {
  return subtasks.length > 0 && subtasks.every((s) => s.done);
}

/**
 * O card só avança na transição para 100% (estava incompleta e ficou
 * completa). Assim, desmarcar e marcar de novo avança outra vez, mas mexer
 * num card que já chegou completo à coluna não o empurra adiante sozinho.
 */
export function shouldAutoAdvance(
  antes: Pick<BoardSubtask, "done">[],
  depois: Pick<BoardSubtask, "done">[],
): boolean {
  return !isChecklistComplete(antes) && isChecklistComplete(depois);
}

/** Coluna imediatamente à direita, ou null se já for a última. */
export function getNextColumnId(
  colunas: Pick<BoardColumn, "id" | "position">[],
  columnId: string,
): string | null {
  const ordenadas = [...colunas].sort((a, b) => a.position - b.position);
  const i = ordenadas.findIndex((c) => c.id === columnId);
  if (i === -1 || i === ordenadas.length - 1) return null;
  return ordenadas[i + 1].id;
}

/** Move um item de `de` para `para` (como o arrayMove do dnd-kit). */
export function arrayMove<T>(lista: T[], de: number, para: number): T[] {
  const copia = [...lista];
  const [item] = copia.splice(de, 1);
  copia.splice(para, 0, item);
  return copia;
}

/** Renumera posições 0..n-1 na ordem atual. */
function renumber<T extends { position: number }>(itens: T[]): T[] {
  return itens.map((item, position) =>
    item.position === position ? item : { ...item, position },
  );
}

/**
 * Tira a tarefa de onde estiver e a coloca na coluna `paraColuna`, no índice
 * `paraIndice` (limitado ao tamanho da coluna). Devolve um quadro novo.
 */
export function moveTask(
  colunas: BoardColumn[],
  taskId: string,
  paraColuna: string,
  paraIndice: number,
): BoardColumn[] {
  const origem = colunas.find((c) => c.tasks.some((t) => t.id === taskId));
  const destino = colunas.find((c) => c.id === paraColuna);
  if (!origem || !destino) return colunas;

  const tarefa = origem.tasks.find((t) => t.id === taskId) as BoardTask;

  return colunas.map((coluna) => {
    let tarefas = coluna.tasks.filter((t) => t.id !== taskId);
    if (coluna.id === paraColuna) {
      const indice = Math.min(Math.max(paraIndice, 0), tarefas.length);
      tarefas = [
        ...tarefas.slice(0, indice),
        { ...tarefa, columnId: paraColuna },
        ...tarefas.slice(indice),
      ];
    }
    if (coluna.id !== origem.id && coluna.id !== paraColuna) return coluna;
    return { ...coluna, tasks: renumber(tarefas) };
  });
}

/** Reordena as colunas pela lista de ids e renumera as posições. */
export function reorderColumns(
  colunas: BoardColumn[],
  idsOrdenados: string[],
): BoardColumn[] {
  const porId = new Map(colunas.map((c) => [c.id, c]));
  const ordenadas = idsOrdenados.flatMap((id) => {
    const c = porId.get(id);
    return c ? [c] : [];
  });
  return renumber(ordenadas);
}

/** Reordena a checklist de uma tarefa pela lista de ids e renumera as posições. */
export function reorderSubtasks(
  colunas: BoardColumn[],
  taskId: string,
  idsOrdenados: string[],
): BoardColumn[] {
  return colunas.map((c) => ({
    ...c,
    tasks: c.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const porId = new Map(t.subtasks.map((s) => [s.id, s]));
      const ordenadas = idsOrdenados.flatMap((id) => {
        const s = porId.get(id);
        return s ? [s] : [];
      });
      return { ...t, subtasks: renumber(ordenadas) };
    }),
  }));
}

/** Mesmo conjunto de ids, sem repetição (para validar uma reordenação). */
export function isSameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const conjunto = new Set(a);
  return conjunto.size === a.length && b.every((id) => conjunto.has(id));
}

export type SubtaskToggleResult = {
  columns: BoardColumn[];
  /** Coluna para onde o card avançou sozinho, se avançou. */
  advancedTo: string | null;
};

/**
 * Marca/desmarca uma subtarefa e aplica a regra de negócio: quando a
 * checklist chega a 100%, o card vai para o fim da próxima coluna à direita.
 */
export function applySubtaskToggle(
  colunas: BoardColumn[],
  taskId: string,
  subtaskId: string,
  done: boolean,
): SubtaskToggleResult {
  const coluna = colunas.find((c) => c.tasks.some((t) => t.id === taskId));
  const tarefa = coluna?.tasks.find((t) => t.id === taskId);
  if (!coluna || !tarefa) return { columns: colunas, advancedTo: null };

  const subtarefas = tarefa.subtasks.map((s) =>
    s.id === subtaskId ? { ...s, done } : s,
  );
  let novas = colunas.map((c) =>
    c.id !== coluna.id
      ? c
      : {
          ...c,
          tasks: c.tasks.map((t) =>
            t.id === taskId ? { ...t, subtasks: subtarefas } : t,
          ),
        },
  );

  const proxima = shouldAutoAdvance(tarefa.subtasks, subtarefas)
    ? getNextColumnId(colunas, coluna.id)
    : null;
  if (proxima) {
    const tamanho = novas.find((c) => c.id === proxima)?.tasks.length ?? 0;
    novas = moveTask(novas, taskId, proxima, tamanho);
  }
  return { columns: novas, advancedTo: proxima };
}

/** Mensagem quando o início cai depois do fim. */
export const DATE_RANGE_ERROR = "O início não pode ser depois do prazo.";

/** Início e prazo são opcionais; havendo os dois, o início vem antes (ou no mesmo dia). */
export function isDateRangeValid(
  inicio: string | null,
  prazo: string | null,
): boolean {
  return !inicio || !prazo || inicio <= prazo;
}

export type DueDateStatus = "overdue" | "today" | "soon" | "later";

/** Até quantos dias antes do prazo o card avisa que está chegando. */
export const DUE_SOON_DAYS = 2;

/**
 * Situação do prazo em relação a hoje. Tarefa concluída (na última coluna)
 * nunca fica "atrasada": o prazo vira só informação.
 */
export function dueDateStatus(
  prazo: string,
  hoje: string,
  concluida = false,
): DueDateStatus {
  const dias = diffDaysISO(hoje, prazo);
  if (concluida) return "later";
  if (dias < 0) return "overdue";
  if (dias === 0) return "today";
  if (dias <= DUE_SOON_DAYS) return "soon";
  return "later";
}

/** Id da última coluna (a de "concluído"), ou null se não houver colunas. */
export function lastColumnId(
  colunas: Pick<BoardColumn, "id" | "position">[],
): string | null {
  if (colunas.length === 0) return null;
  return [...colunas].sort((a, b) => b.position - a.position)[0].id;
}

/** Concluídas há mais que isso (na última coluna) são arquivadas sozinhas. */
export const ARCHIVE_AFTER_DAYS = 14;

/** Data a partir da qual uma tarefa concluída é arquivada automaticamente. */
export function archiveCutoff(agora: Date, dias = ARCHIVE_AFTER_DAYS): Date {
  return new Date(agora.getTime() - dias * 86_400_000);
}

export type BoardFilter =
  | { kind: "all" }
  | { kind: "priority" }
  | { kind: "overdue" }
  | { kind: "week" }
  | { kind: "label"; label: string };

/**
 * O card entra no filtro? Os que não entram ficam esmaecidos (não somem),
 * para o arrastar continuar coerente com a ordem real da coluna.
 */
export function matchesBoardFilter(
  tarefa: Pick<BoardTask, "priority" | "dueDate" | "labels">,
  filtro: BoardFilter,
  hoje: string,
  concluida: boolean,
): boolean {
  switch (filtro.kind) {
    case "all":
      return true;
    case "priority":
      return tarefa.priority;
    case "overdue":
      return (
        !!tarefa.dueDate &&
        dueDateStatus(tarefa.dueDate, hoje, concluida) === "overdue"
      );
    case "week": {
      if (!tarefa.dueDate || concluida) return false;
      const dias = diffDaysISO(hoje, tarefa.dueDate);
      return dias >= 0 && dias <= 6;
    }
    case "label":
      return tarefa.labels.includes(filtro.label);
  }
}
