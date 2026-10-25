"use server";

import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { getUserIdOrThrow } from "@/lib/auth";
import { toISODate } from "@/lib/dates";
import { normalizeTag } from "@/lib/ideas";
import { getPrisma } from "@/lib/prisma";
import { searchSchema } from "@/lib/schemas";
import type { SearchResults } from "@/lib/types";

const LIMITE = 6;

/** Busca global (Ctrl+K): eventos, tarefas e ideias da conta pelo título. */
export async function searchEverything(input: {
  query: string;
}): Promise<ActionResult<SearchResults>> {
  const userId = await getUserIdOrThrow();
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const termo = parsed.data.query;
  const contem = { contains: termo, mode: "insensitive" as const };
  const prisma = getPrisma();

  try {
    const [eventos, tarefas, ideias] = await Promise.all([
      prisma.event.findMany({
        where: { userId, title: contem },
        orderBy: { date: "desc" },
        take: LIMITE,
        select: { id: true, title: true, date: true, startMinute: true },
      }),
      prisma.task.findMany({
        where: { userId, archivedAt: null, title: contem },
        orderBy: { updatedAt: "desc" },
        take: LIMITE,
        select: { id: true, title: true, column: { select: { title: true } } },
      }),
      prisma.idea.findMany({
        where: {
          userId,
          archivedAt: null,
          OR: [{ title: contem }, { tags: { has: normalizeTag(termo) } }],
        },
        orderBy: { createdAt: "desc" },
        take: LIMITE,
        select: { id: true, title: true, tags: true },
      }),
    ]);

    return ok({
      events: eventos.map((e) => ({
        id: e.id,
        title: e.title,
        date: toISODate(e.date),
        startMinute: e.startMinute,
      })),
      tasks: tarefas.map((t) => ({
        id: t.id,
        title: t.title,
        columnTitle: t.column.title,
      })),
      ideas: ideias,
    });
  } catch (error) {
    console.error("[search] falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
