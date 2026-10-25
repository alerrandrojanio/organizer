import "server-only";
import { getUserIdOrRedirect, getUserToday } from "@/lib/auth";
import { lastColumnId } from "@/lib/board";
import {
  addDaysISO,
  parseISODate,
  startOfWeekISO,
  toISODate,
} from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import type { CalendarEvent } from "@/lib/types";
import { findEventsInRange } from "./calendar-data";

export type WeeklyReview = {
  today: string;
  weekStart: string;
  nextWeekStart: string;
  completed: { id: string; title: string; completedAt: string }[];
  overdue: { id: string; title: string; dueDate: string; priority: boolean }[];
  ideas: { id: string; title: string; tags: string[] }[];
  thisWeekEventCount: number;
  thisWeekFocusMinutes: number;
  nextWeek: CalendarEvent[];
};

/** Começo aproximado do dia (meio-dia UTC − 12h), para filtrar por instante. */
const inicioDoDia = (iso: string) =>
  new Date(parseISODate(iso).getTime() - 12 * 3_600_000);

/** Resumo da semana atual (dom a sáb) e prévia da próxima. */
export async function getWeeklyReview(): Promise<WeeklyReview> {
  const userId = await getUserIdOrRedirect();
  const prisma = getPrisma();
  const today = await getUserToday(userId);
  const weekStart = startOfWeekISO(today);
  const nextWeekStart = addDaysISO(weekStart, 7);

  const colunas = await prisma.column.findMany({
    where: { userId },
    select: { id: true, position: true },
  });
  const ultima = lastColumnId(colunas);

  const [concluidas, atrasadas, ideias, estaSemana, proxima] =
    await Promise.all([
      prisma.task.findMany({
        where: { userId, completedAt: { gte: inicioDoDia(weekStart) } },
        orderBy: { completedAt: "desc" },
        select: { id: true, title: true, completedAt: true },
      }),
      prisma.task.findMany({
        where: {
          userId,
          archivedAt: null,
          dueDate: { lt: parseISODate(today) },
          ...(ultima ? { columnId: { not: ultima } } : {}),
        },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        select: { id: true, title: true, dueDate: true, priority: true },
      }),
      prisma.idea.findMany({
        where: { userId, createdAt: { gte: inicioDoDia(weekStart) } },
        orderBy: { createdAt: "desc" },
        select: { id: true, title: true, tags: true },
      }),
      findEventsInRange(userId, weekStart, addDaysISO(weekStart, 6)),
      findEventsInRange(userId, nextWeekStart, addDaysISO(nextWeekStart, 6)),
    ]);

  return {
    today,
    weekStart,
    nextWeekStart,
    completed: concluidas.map((t) => ({
      id: t.id,
      title: t.title,
      completedAt: (t.completedAt as Date).toISOString(),
    })),
    overdue: atrasadas.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: toISODate(t.dueDate as Date),
      priority: t.priority,
    })),
    ideas: ideias,
    thisWeekEventCount: estaSemana.length,
    // Blocos de foco: eventos ligados a uma tarefa.
    thisWeekFocusMinutes: estaSemana
      .filter((e) => e.taskId)
      .reduce((total, e) => total + e.endMinute - e.startMinute, 0),
    nextWeek: proxima,
  };
}
