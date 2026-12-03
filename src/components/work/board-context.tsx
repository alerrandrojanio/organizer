"use client";

import { createContext, use } from "react";
import type { BoardColumn, BoardFilter } from "@/lib/board";

/** Operações do quadro, disponíveis para colunas, cards e o modal da tarefa. */
export type BoardActions = {
  columns: BoardColumn[];
  /** Hoje ("yyyy-MM-dd"), vindo do servidor: o card sai igual no HTML e no navegador. */
  today: string;
  setPriority: (taskId: string, priority: boolean) => void;
  setStartDate: (taskId: string, startDate: string | null) => void;
  setDueDate: (taskId: string, dueDate: string | null) => void;
  setLabels: (taskId: string, labels: string[]) => void;
  archiveTask: (taskId: string) => void;
  /** Filtro ativo: cards fora dele ficam esmaecidos. */
  filter: BoardFilter;
  openTask: (taskId: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string, done: boolean) => void;
  addSubtask: (taskId: string, title: string) => Promise<boolean>;
  removeSubtask: (taskId: string, subtaskId: string) => void;
  /** Nova ordem completa da checklist (ids). */
  reorderSubtasks: (taskId: string, orderedIds: string[]) => void;
  addTask: (columnId: string, title: string) => Promise<boolean>;
  moveTaskTo: (taskId: string, columnId: string) => void;
  renameColumn: (columnId: string, title: string) => void;
  requestDeleteColumn: (columnId: string) => void;
};

export const BoardContext = createContext<BoardActions | null>(null);

export function useBoard(): BoardActions {
  const ctx = use(BoardContext);
  if (!ctx) throw new Error("useBoard precisa estar dentro do KanbanBoard.");
  return ctx;
}

/** Ids provisórios de itens criados na tela e ainda não confirmados pelo banco. */
export const TEMP_PREFIX = "tmp-";
export const isTempId = (id: string) => id.startsWith(TEMP_PREFIX);
export const tempId = () => `${TEMP_PREFIX}${crypto.randomUUID()}`;
