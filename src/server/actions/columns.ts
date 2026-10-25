"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { ensureUser, getUserIdOrThrow } from "@/lib/auth";
import { isSameIdSet } from "@/lib/board";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  createColumnSchema,
  idSchema,
  renameColumnSchema,
  reorderColumnsSchema,
} from "@/lib/schemas";

export async function createColumn(input: {
  title: string;
}): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = createColumnSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const prisma = getPrisma();

  try {
    await ensureUser(userId);
    const ultima = await prisma.column.aggregate({
      where: { userId },
      _max: { position: true },
    });
    const coluna = await prisma.column.create({
      data: {
        userId,
        title: parsed.data.title,
        position: (ultima._max.position ?? -1) + 1,
      },
      select: { id: true },
    });

    revalidatePath(ROUTES.work);
    return ok(coluna);
  } catch (error) {
    console.error("[columns] create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function renameColumn(input: {
  id: string;
  title: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = renameColumnSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().column.updateMany({
      where: { id: parsed.data.id, userId },
      data: { title: parsed.data.title },
    });
    if (count === 0) return fail("Coluna não encontrada.");

    revalidatePath(ROUTES.work);
    return ok();
  } catch (error) {
    console.error("[columns] rename falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Exclui a coluna e, em cascata, as tarefas dela (a tela pede confirmação). */
export async function deleteColumn(input: {
  id: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().column.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Coluna não encontrada.");

    revalidatePath(ROUTES.work);
    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[columns] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Recebe a nova ordem completa; só aceita exatamente as colunas do usuário. */
export async function reorderColumns(input: {
  orderedIds: string[];
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = reorderColumnsSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { orderedIds } = parsed.data;
  const prisma = getPrisma();

  try {
    const atuais = await prisma.column.findMany({
      where: { userId },
      select: { id: true },
    });
    if (
      !isSameIdSet(
        atuais.map((c) => c.id),
        orderedIds,
      )
    ) {
      return fail(
        "O quadro mudou em outra aba. Recarregue a página e tente de novo.",
      );
    }

    await prisma.$transaction(
      orderedIds.map((id, position) =>
        prisma.column.updateMany({ where: { id, userId }, data: { position } }),
      ),
    );

    revalidatePath(ROUTES.work);
    return ok();
  } catch (error) {
    console.error("[columns] reorder falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
