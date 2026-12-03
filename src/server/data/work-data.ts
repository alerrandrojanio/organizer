import "server-only";
import { ensureUser, getUserIdOrRedirect } from "@/lib/auth";
import {
  archiveCutoff,
  type BoardColumn,
  DEFAULT_COLUMNS,
  lastColumnId,
} from "@/lib/board";
import { parseISODate, startOfWeekISO, toISODate } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import type { ArchivedTask } from "@/lib/types";

/**
 * Cria as colunas padrão ("Não iniciado", "Fazendo", "Feito") uma única vez
 * por conta. O `updateMany` com `boardSeededAt: null` é atômico: se duas
 * requisições chegarem juntas, só uma consegue marcar e criar as colunas.
 */
export async function ensureBoard(userId: string): Promise<void> {
  const prisma = getPrisma();
  await ensureUser(userId);
  await prisma.$transaction(async (tx) => {
    const marcado = await tx.user.updateMany({
      where: { id: userId, boardSeededAt: null },
      data: { boardSeededAt: new Date() },
    });
    if (marcado.count === 0) return;
    await tx.column.createMany({
      data: DEFAULT_COLUMNS.map((title, position) => ({
        userId,
        title,
        position,
      })),
    });
  });
}

/** Quadro completo do usuário logado, já ordenado. */
export async function getBoard(): Promise<BoardColumn[]> {
  const userId = await getUserIdOrRedirect();
  const prisma = getPrisma();

  const seeded = await prisma.user.findUnique({
    where: { id: userId },
    select: { boardSeededAt: true },
  });
  if (!seeded?.boardSeededAt) await ensureBoard(userId);
  await archiveOldCompleted(userId);

  const colunas = await prisma.column.findMany({
    where: { userId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: {
      tasks: {
        where: { userId, archivedAt: null },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        include: {
          subtasks: {
            where: { userId },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          },
        },
      },
    },
  });

  return colunas.map((c) => ({
    id: c.id,
    title: c.title,
    position: c.position,
    tasks: c.tasks.map((t) => ({
      id: t.id,
      columnId: t.columnId,
      title: t.title,
      description: t.description,
      position: t.position,
      priority: t.priority,
      startDate: t.startDate ? toISODate(t.startDate) : null,
      dueDate: t.dueDate ? toISODate(t.dueDate) : null,
      labels: t.labels,
      ideaId: t.ideaId,
      subtasks: t.subtasks.map((s) => ({
        id: s.id,
        title: s.title,
        done: s.done,
        position: s.position,
      })),
    })),
  }));
}

/**
 * Concluídas (na última coluna) há mais de ARCHIVE_AFTER_DAYS dias saem do
 * quadro sozinhas: a coluna "Feito" não cresce para sempre.
 */
async function archiveOldCompleted(userId: string): Promise<void> {
  const prisma = getPrisma();
  const colunas = await prisma.column.findMany({
    where: { userId },
    select: { id: true, position: true },
  });
  const ultima = lastColumnId(colunas);
  if (!ultima) return;
  await prisma.task.updateMany({
    where: {
      userId,
      columnId: ultima,
      archivedAt: null,
      completedAt: { lt: archiveCutoff(new Date()) },
    },
    data: { archivedAt: new Date() },
  });
}

/** Tarefas arquivadas, mais recentes primeiro. */
export async function getArchivedTasks(): Promise<ArchivedTask[]> {
  const userId = await getUserIdOrRedirect();
  const tarefas = await getPrisma().task.findMany({
    where: { userId, archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      archivedAt: true,
      column: { select: { title: true } },
    },
  });
  return tarefas.map((t) => ({
    id: t.id,
    title: t.title,
    columnTitle: t.column.title,
    archivedAt: (t.archivedAt as Date).toISOString(),
  }));
}

/** Quantas tarefas chegaram à última coluna nesta semana (seg a hoje). */
export async function countCompletedThisWeek(
  userId: string,
  hoje: string,
): Promise<number> {
  // Meio-dia UTC do domingo menos 12h: começo do dia, aproximado para o fuso.
  const inicio = new Date(
    parseISODate(startOfWeekISO(hoje)).getTime() - 12 * 3_600_000,
  );
  return getPrisma().task.count({
    where: { userId, completedAt: { gte: inicio } },
  });
}
