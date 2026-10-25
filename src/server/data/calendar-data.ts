import "server-only";
import type { Event } from "@/generated/prisma/client";
import { getUserIdOrRedirect } from "@/lib/auth";
import { lastColumnId } from "@/lib/board";
import { parseISODate, toISODate } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import { expandOccurrences } from "@/lib/recurrence";
import type { CalendarDeadline, CalendarEvent, OpenTask } from "@/lib/types";

/** Ocorrência de um evento num dia (para séries, qualquer dia da série). */
function ocorrencia(e: Event, dia: string): CalendarEvent {
  return {
    id: e.id,
    key: `${e.id}:${dia}`,
    title: e.title,
    description: e.description,
    date: dia,
    startMinute: e.startMinute,
    endMinute: e.endMinute,
    color: e.color,
    ideaId: e.ideaId,
    taskId: e.taskId,
    recurrence: e.recurrence,
    seriesStart: toISODate(e.date),
    recurrenceUntil: e.recurrenceUntil ? toISODate(e.recurrenceUntil) : null,
  };
}

/** Evento recém-criado/lido: a primeira ocorrência. */
export function toCalendarEvent(e: Event): CalendarEvent {
  return ocorrencia(e, toISODate(e.date));
}

/** Todas as ocorrências de um evento entre `inicio` e `fim` (inclusive). */
export function expandEvent(
  e: Event,
  inicio: string,
  fim: string,
): CalendarEvent[] {
  const dias = expandOccurrences(
    {
      date: toISODate(e.date),
      recurrence: e.recurrence,
      recurrenceUntil: e.recurrenceUntil ? toISODate(e.recurrenceUntil) : null,
      excludedDates: e.excludedDates.map(toISODate),
    },
    inicio,
    fim,
  );
  return dias.map((dia) => ocorrencia(e, dia));
}

/** Busca eventos únicos do intervalo + séries que o alcançam, já expandidos. */
export async function findEventsInRange(
  userId: string,
  inicio: string,
  fim: string,
): Promise<CalendarEvent[]> {
  const de = parseISODate(inicio);
  const ate = parseISODate(fim);
  const eventos = await getPrisma().event.findMany({
    where: {
      userId,
      OR: [
        { recurrence: null, date: { gte: de, lte: ate } },
        {
          recurrence: { not: null },
          date: { lte: ate },
          OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: de } }],
        },
      ],
    },
  });
  return eventos
    .flatMap((e) => expandEvent(e, inicio, fim))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.startMinute - b.startMinute ||
        a.title.localeCompare(b.title),
    );
}

/** Eventos do usuário logado entre `inicio` e `fim`. */
export async function getRangeEvents(
  inicio: string,
  fim: string,
): Promise<CalendarEvent[]> {
  const userId = await getUserIdOrRedirect();
  return findEventsInRange(userId, inicio, fim);
}

/** Prazos de tarefas (não arquivadas) que caem no intervalo. */
export async function getDeadlines(
  inicio: string,
  fim: string,
): Promise<CalendarDeadline[]> {
  const userId = await getUserIdOrRedirect();
  const prisma = getPrisma();
  const [tarefas, colunas] = await Promise.all([
    prisma.task.findMany({
      where: {
        userId,
        archivedAt: null,
        dueDate: { gte: parseISODate(inicio), lte: parseISODate(fim) },
      },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
      select: {
        id: true,
        title: true,
        dueDate: true,
        priority: true,
        columnId: true,
      },
    }),
    prisma.column.findMany({
      where: { userId },
      select: { id: true, position: true },
    }),
  ]);
  const ultima = lastColumnId(colunas);
  return tarefas.map((t) => ({
    id: t.id,
    title: t.title,
    dueDate: toISODate(t.dueDate as Date),
    priority: t.priority,
    done: t.columnId === ultima,
  }));
}

/**
 * Tarefas em aberto (fora da última coluna, não arquivadas) para arrastar
 * para a agenda: prioritárias e com prazo mais próximo primeiro.
 */
export async function getOpenTasks(): Promise<OpenTask[]> {
  const userId = await getUserIdOrRedirect();
  const prisma = getPrisma();
  const colunas = await prisma.column.findMany({
    where: { userId },
    select: { id: true, title: true, position: true },
  });
  const ultima = lastColumnId(colunas);
  const tarefas = await prisma.task.findMany({
    where: {
      userId,
      archivedAt: null,
      ...(ultima ? { columnId: { not: ultima } } : {}),
    },
    orderBy: [
      { priority: "desc" },
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
    ],
    take: 50,
    select: {
      id: true,
      title: true,
      priority: true,
      dueDate: true,
      columnId: true,
    },
  });
  const nomes = new Map(colunas.map((c) => [c.id, c.title]));
  return tarefas.map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority,
    dueDate: t.dueDate ? toISODate(t.dueDate) : null,
    columnTitle: nomes.get(t.columnId) ?? "",
  }));
}
