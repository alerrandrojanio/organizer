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
import {
  getNextColumnId,
  isSameIdSet,
  lastColumnId,
  shouldAutoAdvance,
} from "@/lib/board";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  createSubtaskSchema,
  idSchema,
  reorderSubtasksSchema,
  toggleSubtaskSchema,
} from "@/lib/schemas";

export async function createSubtask(input: {
  taskId: string;
  title: string;
}): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = createSubtaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { taskId, title } = parsed.data;
  const prisma = getPrisma();

  try {
    const tarefa = await prisma.task.findFirst({
      where: { id: taskId, userId },
      select: { id: true },
    });
    if (!tarefa) return fail("Tarefa não encontrada.");

    const ultima = await prisma.subtask.aggregate({
      where: { taskId, userId },
      _max: { position: true },
    });
    const subtarefa = await prisma.subtask.create({
      data: {
        userId,
        taskId,
        title,
        position: (ultima._max.position ?? -1) + 1,
      },
      select: { id: true },
    });

    revalidatePath(ROUTES.work);
    return ok(subtarefa);
  } catch (error) {
    console.error("[subtasks] create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export type ToggleSubtaskData = {
  /** Coluna para onde o card avançou sozinho (checklist chegou a 100%). */
  advancedTo: { id: string; title: string } | null;
};

/**
 * Marca/desmarca uma subtarefa. Regra de negócio: quando a checklist do card
 * chega a 100%, ele vai para o fim da próxima coluna à direita. A regra é
 * reaplicada aqui com os dados do banco, não com o que a tela calculou.
 */
export async function toggleSubtask(input: {
  id: string;
  done: boolean;
}): Promise<ActionResult<ToggleSubtaskData>> {
  const userId = await getUserIdOrThrow();
  const parsed = toggleSubtaskSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, done } = parsed.data;
  const prisma = getPrisma();

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const subtarefa = await tx.subtask.findFirst({
        where: { id, userId },
        select: { taskId: true },
      });
      if (!subtarefa) return null;

      const tarefa = await tx.task.findFirst({
        where: { id: subtarefa.taskId, userId },
        select: {
          id: true,
          columnId: true,
          subtasks: { where: { userId }, select: { id: true, done: true } },
        },
      });
      if (!tarefa) return null;

      await tx.subtask.updateMany({ where: { id, userId }, data: { done } });

      const depois = tarefa.subtasks.map((s) =>
        s.id === id ? { ...s, done } : s,
      );
      if (!shouldAutoAdvance(tarefa.subtasks, depois)) {
        return { advancedTo: null };
      }

      const colunas = await tx.column.findMany({
        where: { userId },
        select: { id: true, title: true, position: true },
      });
      const proximaId = getNextColumnId(colunas, tarefa.columnId);
      const proxima = colunas.find((c) => c.id === proximaId);
      if (!proxima) return { advancedTo: null };

      const ultima = await tx.task.aggregate({
        where: { columnId: proxima.id, userId },
        _max: { position: true },
      });
      await tx.task.updateMany({
        where: { id: tarefa.id, userId },
        data: {
          columnId: proxima.id,
          position: (ultima._max.position ?? -1) + 1,
          // Avançou para a última coluna: tarefa concluída.
          ...(lastColumnId(colunas) === proxima.id
            ? { completedAt: new Date() }
            : {}),
        },
      });
      return { advancedTo: { id: proxima.id, title: proxima.title } };
    });

    if (!resultado) return fail("Subtarefa não encontrada.");

    revalidatePath(ROUTES.work);
    return ok(resultado);
  } catch (error) {
    console.error("[subtasks] toggle falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function deleteSubtask(input: {
  id: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().subtask.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Subtarefa não encontrada.");

    revalidatePath(ROUTES.work);
    return ok();
  } catch (error) {
    console.error("[subtasks] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Recebe a nova ordem completa da checklist; só aceita exatamente os itens da tarefa. */
export async function reorderSubtasks(input: {
  taskId: string;
  orderedIds: string[];
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = reorderSubtasksSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { taskId, orderedIds } = parsed.data;
  const prisma = getPrisma();

  try {
    const atuais = await prisma.subtask.findMany({
      where: { taskId, userId },
      select: { id: true },
    });
    if (
      atuais.length === 0 ||
      !isSameIdSet(
        atuais.map((s) => s.id),
        orderedIds,
      )
    ) {
      return fail(
        "A checklist mudou em outra aba. Recarregue a página e tente de novo.",
      );
    }

    await prisma.$transaction(
      orderedIds.map((id, position) =>
        prisma.subtask.updateMany({
          where: { id, taskId, userId },
          data: { position },
        }),
      ),
    );

    revalidatePath(ROUTES.work);
    return ok();
  } catch (error) {
    console.error("[subtasks] reorder falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
