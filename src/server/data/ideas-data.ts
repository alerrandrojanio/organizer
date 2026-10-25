import "server-only";
import { getUserIdOrRedirect, getUserToday } from "@/lib/auth";
import { parseISODate, toISODate } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import type { IdeaItem } from "@/lib/types";

/** Ideias do usuário logado, mais recentes primeiro. */
export async function getIdeas(): Promise<IdeaItem[]> {
  const userId = await getUserIdOrRedirect();
  // Só depois de ler a sessão (dado da requisição): com Cache Components,
  // `new Date()` antes disso quebraria o prerender.
  const today = await getUserToday(userId);
  const ideias = await getPrisma().idea.findMany({
    where: { userId },
    // Fixadas primeiro (a mais recente no topo), depois as mais novas.
    orderBy: [
      { pinnedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
    ],
    include: {
      _count: { select: { tasks: { where: { userId } } } },
      events: {
        where: { userId, date: { gte: parseISODate(today) } },
        orderBy: { date: "asc" },
        take: 1,
        select: { date: true },
      },
    },
  });

  return ideias.map((i) => ({
    id: i.id,
    title: i.title,
    summary: i.summary,
    tags: i.tags,
    createdAt: i.createdAt.toISOString(),
    pinned: i.pinnedAt !== null,
    archived: i.archivedAt !== null,
    taskCount: i._count.tasks,
    nextEventDate: i.events[0] ? toISODate(i.events[0].date) : null,
  }));
}
