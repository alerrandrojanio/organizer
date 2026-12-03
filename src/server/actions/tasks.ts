"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { getUserIdOrThrow } from "@/lib/auth";
import { DATE_RANGE_ERROR, lastColumnId } from "@/lib/board";
import { parseISODate } from "@/lib/dates";
import { cleanLabels } from "@/lib/labels";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  createTaskSchema,
  ideaFlagSchema,
  idSchema,
  moveTaskSchema,
  quickTaskSchema,
  taskDueDateSchema,
  taskLabelsSchema,
  taskPrioritySchema,
  taskStartDateSchema,
  updateTaskSchema,
} from "@/lib/schemas";
import { ensureBoard } from "@/server/data/work-data";

const revalidarQuadro = () => {
  revalidatePath(ROUTES.work);
  revalidatePath(ROUTES.calendar);
  revalidatePath(ROUTES.review);
};

/** Id da última coluna da conta (a de "concluído"). */
async function idDaUltimaColuna(userId: string): Promise<string | null> {
  const colunas = await getPrisma().column.findMany({
    where: { userId },
    select: { id: true, position: true },
  });
  return lastColumnId(colunas);
}

export async function createTask(input: {
  columnId: string;
  title: string;
  description?: string | null;
}): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { columnId, title, description } = parsed.data;
  const prisma = getPrisma();

  try {
    const coluna = await prisma.column.findFirst({
      where: { id: columnId, userId },
      select: { id: true },
    });
    if (!coluna) return fail("Coluna não encontrada.");

    const ultima = await prisma.task.aggregate({
      where: { columnId, userId },
      _max: { position: true },
    });
    const naUltima = (await idDaUltimaColuna(userId)) === columnId;
    const tarefa = await prisma.task.create({
      data: {
        userId,
        columnId,
        title,
        description,
        position: (ultima._max.position ?? -1) + 1,
        completedAt: naUltima ? new Date() : null,
      },
      select: { id: true },
    });

    revalidarQuadro();
    return ok(tarefa);
  } catch (error) {
    console.error("[tasks] create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function updateTask(input: {
  id: string;
  title: string;
  description?: string | null;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, ...dados } = parsed.data;

  try {
    const { count } = await getPrisma().task.updateMany({
      where: { id, userId },
      data: dados,
    });
    if (count === 0) return fail("Tarefa não encontrada.");

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] update falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function deleteTask(input: { id: string }): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().task.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Tarefa não encontrada.");

    revalidatePath(ROUTES.work);
    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[tasks] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/**
 * Drag and drop de cards. O cliente diz só "esta tarefa vai para esta coluna,
 * nesta posição"; a ordem final é recalculada aqui a partir do banco.
 */
export async function moveTask(input: {
  taskId: string;
  toColumnId: string;
  toIndex: number;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = moveTaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { taskId, toColumnId, toIndex } = parsed.data;
  const prisma = getPrisma();

  try {
    const [tarefa, coluna] = await Promise.all([
      prisma.task.findFirst({
        where: { id: taskId, userId },
        select: { id: true, completedAt: true },
      }),
      prisma.column.findFirst({
        where: { id: toColumnId, userId },
        select: { id: true },
      }),
    ]);
    if (!tarefa) return fail("Tarefa não encontrada.");
    if (!coluna) return fail("Coluna não encontrada.");

    // Chegou à última coluna: concluída agora (mantém a data se já estava lá).
    // Saiu dela: volta a ficar em aberto.
    const naUltima = (await idDaUltimaColuna(userId)) === toColumnId;
    const completedAt = naUltima ? (tarefa.completedAt ?? new Date()) : null;

    await prisma.$transaction(async (tx) => {
      const irmas = await tx.task.findMany({
        where: { columnId: toColumnId, userId, id: { not: taskId } },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true },
      });
      const ordem = irmas.map((t) => t.id);
      ordem.splice(Math.min(toIndex, ordem.length), 0, taskId);

      for (const [position, id] of ordem.entries()) {
        await tx.task.updateMany({
          where: { id, userId },
          data:
            id === taskId
              ? { position, columnId: toColumnId, completedAt }
              : { position },
        });
      }
    });

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] move falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Marca ou desmarca a tarefa como prioritária. */
export async function setTaskPriority(input: {
  id: string;
  priority: boolean;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = taskPrioritySchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, priority } = parsed.data;

  const prisma = getPrisma();

  try {
    const tarefa = await prisma.task.findFirst({
      where: { id, userId },
      select: { columnId: true },
    });
    if (!tarefa) return fail("Tarefa não encontrada.");

    // Virou prioritária: sobe para o topo da coluna.
    let position: number | undefined;
    if (priority) {
      const primeira = await prisma.task.aggregate({
        where: { columnId: tarefa.columnId, userId, archivedAt: null },
        _min: { position: true },
      });
      position = (primeira._min.position ?? 0) - 1;
    }

    await prisma.task.updateMany({
      where: { id, userId },
      data: position === undefined ? { priority } : { priority, position },
    });

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] priority falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/**
 * O `updateMany` não achou a tarefa: ela é de outra conta/não existe, ou o
 * início ficaria depois do prazo?
 */
async function erroDeDatas(userId: string, id: string): Promise<string> {
  const existe = await getPrisma().task.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  return existe ? DATE_RANGE_ERROR : "Tarefa não encontrada.";
}

/** Define (ou remove, com null) o prazo da tarefa. Nunca antes do início. */
export async function setTaskDueDate(input: {
  id: string;
  dueDate: string | null;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = taskDueDateSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, dueDate } = parsed.data;
  const dia = dueDate ? parseISODate(dueDate) : null;

  try {
    const { count } = await getPrisma().task.updateMany({
      // A regra vai na própria consulta: sem corrida entre ler e gravar.
      where: {
        id,
        userId,
        ...(dia
          ? { OR: [{ startDate: null }, { startDate: { lte: dia } }] }
          : {}),
      },
      data: { dueDate: dia },
    });
    if (count === 0) return fail(await erroDeDatas(userId, id));

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] due date falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Define (ou remove, com null) o início da tarefa. Nunca depois do prazo. */
export async function setTaskStartDate(input: {
  id: string;
  startDate: string | null;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = taskStartDateSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, startDate } = parsed.data;
  const dia = startDate ? parseISODate(startDate) : null;

  try {
    const { count } = await getPrisma().task.updateMany({
      where: {
        id,
        userId,
        ...(dia ? { OR: [{ dueDate: null }, { dueDate: { gte: dia } }] } : {}),
      },
      data: { startDate: dia },
    });
    if (count === 0) return fail(await erroDeDatas(userId, id));

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] start date falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function setTaskLabels(input: {
  id: string;
  labels: string[];
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = taskLabelsSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, labels } = parsed.data;

  try {
    const { count } = await getPrisma().task.updateMany({
      where: { id, userId },
      data: { labels: cleanLabels(labels) },
    });
    if (count === 0) return fail("Tarefa não encontrada.");

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] labels falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Arquiva (some do quadro, sem excluir) ou restaura a tarefa. */
export async function setTaskArchived(input: {
  id: string;
  value: boolean;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = ideaFlagSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, value } = parsed.data;

  try {
    const { count } = await getPrisma().task.updateMany({
      where: { id, userId },
      data: { archivedAt: value ? new Date() : null },
    });
    if (count === 0) return fail("Tarefa não encontrada.");

    revalidarQuadro();
    return ok();
  } catch (error) {
    console.error("[tasks] archive falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Criação rápida (busca global): no fim da primeira coluna do quadro. */
export async function quickCreateTask(input: {
  title: string;
}): Promise<ActionResult<{ id: string; columnTitle: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = quickTaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const prisma = getPrisma();

  try {
    await ensureBoard(userId);
    const coluna = await prisma.column.findFirst({
      where: { userId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    });
    if (!coluna) return fail("Crie uma coluna no quadro de Trabalho primeiro.");

    const ultima = await prisma.task.aggregate({
      where: { columnId: coluna.id, userId },
      _max: { position: true },
    });
    const tarefa = await prisma.task.create({
      data: {
        userId,
        columnId: coluna.id,
        title: parsed.data.title,
        position: (ultima._max.position ?? -1) + 1,
      },
      select: { id: true },
    });

    revalidarQuadro();
    return ok({ id: tarefa.id, columnTitle: coluna.title });
  } catch (error) {
    console.error("[tasks] quick create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
