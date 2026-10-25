"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { ensureUser, getUserIdOrThrow, getUserToday } from "@/lib/auth";
import { addDaysISO, MINUTES_PER_DAY, parseISODate } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  deleteEventSchema,
  type EventInput,
  eventSchema,
  idSchema,
  moveEventSchema,
  resizeEventSchema,
} from "@/lib/schemas";
import type { CalendarEvent } from "@/lib/types";
import {
  findEventsInRange,
  toCalendarEvent,
} from "@/server/data/calendar-data";

const revalidarAgenda = () => {
  revalidatePath(ROUTES.calendar);
  revalidatePath(ROUTES.review);
};

export async function createEvent(
  input: EventInput,
): Promise<ActionResult<CalendarEvent>> {
  const userId = await getUserIdOrThrow();
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { date, ideaId, taskId, recurrenceUntil, ...dados } = parsed.data;
  const prisma = getPrisma();

  try {
    if (ideaId) {
      const ideia = await prisma.idea.findFirst({
        where: { id: ideaId, userId },
        select: { id: true },
      });
      if (!ideia) return fail("Ideia não encontrada.");
    }
    if (taskId) {
      const tarefa = await prisma.task.findFirst({
        where: { id: taskId, userId },
        select: { id: true },
      });
      if (!tarefa) return fail("Tarefa não encontrada.");
    }

    await ensureUser(userId);
    const evento = await prisma.event.create({
      data: {
        ...dados,
        userId,
        date: parseISODate(date),
        recurrenceUntil: recurrenceUntil ? parseISODate(recurrenceUntil) : null,
        ideaId: ideaId ?? null,
        taskId: taskId ?? null,
      },
    });

    revalidarAgenda();
    if (ideaId) revalidatePath(ROUTES.ideas);
    return ok(toCalendarEvent(evento));
  } catch (error) {
    console.error("[events] create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Edita o evento; numa série, vale para todas as ocorrências. */
export async function updateEvent(
  id: string,
  input: EventInput,
): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsedId = idSchema.safeParse({ id });
  if (!parsedId.success) return fail(firstIssue(parsedId.error));
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  // A ideia e a tarefa de origem não mudam numa edição.
  const {
    date,
    ideaId: _ideaId,
    taskId: _taskId,
    recurrenceUntil,
    ...dados
  } = parsed.data;

  try {
    const { count } = await getPrisma().event.updateMany({
      where: { id: parsedId.data.id, userId },
      data: {
        ...dados,
        date: parseISODate(date),
        recurrenceUntil: recurrenceUntil ? parseISODate(recurrenceUntil) : null,
      },
    });
    if (count === 0) return fail("Evento não encontrado.");

    revalidarAgenda();
    return ok();
  } catch (error) {
    console.error("[events] update falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/**
 * Drag and drop: o cliente manda só o novo dia e o novo início. A duração é
 * relida do banco e o término recalculado aqui. Numa série, só a ocorrência
 * arrastada se move: ela sai da série e vira um evento avulso.
 */
export async function moveEvent(input: {
  id: string;
  date: string;
  startMinute: number;
  occurrenceDate?: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = moveEventSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, date, startMinute, occurrenceDate } = parsed.data;
  const prisma = getPrisma();

  try {
    const atual = await prisma.event.findFirst({ where: { id, userId } });
    if (!atual) return fail("Evento não encontrado.");

    const endMinute = startMinute + (atual.endMinute - atual.startMinute);
    if (endMinute > MINUTES_PER_DAY) {
      return fail(
        "O evento não cabe nesse horário: terminaria depois da meia-noite.",
      );
    }

    if (atual.recurrence && occurrenceDate) {
      await prisma.$transaction([
        prisma.event.updateMany({
          where: { id, userId },
          data: { excludedDates: { push: parseISODate(occurrenceDate) } },
        }),
        prisma.event.create({
          data: {
            userId,
            title: atual.title,
            description: atual.description,
            color: atual.color,
            ideaId: atual.ideaId,
            taskId: atual.taskId,
            date: parseISODate(date),
            startMinute,
            endMinute,
          },
        }),
      ]);
    } else {
      await prisma.event.updateMany({
        where: { id, userId },
        data: { date: parseISODate(date), startMinute, endMinute },
      });
    }

    revalidarAgenda();
    return ok();
  } catch (error) {
    console.error("[events] move falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Puxar a borda de baixo do evento: muda o término (na série, de todas). */
export async function resizeEvent(input: {
  id: string;
  endMinute: number;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = resizeEventSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, endMinute } = parsed.data;
  const prisma = getPrisma();

  try {
    const atual = await prisma.event.findFirst({
      where: { id, userId },
      select: { startMinute: true },
    });
    if (!atual) return fail("Evento não encontrado.");
    if (endMinute <= atual.startMinute) {
      return fail("O término deve ser depois do início.");
    }

    await prisma.event.updateMany({
      where: { id, userId },
      data: { endMinute },
    });

    revalidarAgenda();
    return ok();
  } catch (error) {
    console.error("[events] resize falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Exclui o evento, a série inteira ou só uma ocorrência dela. */
export async function deleteEvent(input: {
  id: string;
  scope?: "occurrence" | "series";
  occurrenceDate?: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = deleteEventSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, scope, occurrenceDate } = parsed.data;
  const prisma = getPrisma();

  try {
    const { count } =
      scope === "occurrence" && occurrenceDate
        ? await prisma.event.updateMany({
            where: { id, userId, recurrence: { not: null } },
            data: { excludedDates: { push: parseISODate(occurrenceDate) } },
          })
        : await prisma.event.deleteMany({ where: { id, userId } });
    if (count === 0) return fail("Evento não encontrado.");

    revalidarAgenda();
    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[events] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Eventos de hoje e amanhã no fuso da conta, para os lembretes do navegador. */
export async function getUpcomingEvents(): Promise<
  ActionResult<{ today: string; events: CalendarEvent[] }>
> {
  const userId = await getUserIdOrThrow();
  try {
    const today = await getUserToday(userId);
    const events = await findEventsInRange(userId, today, addDaysISO(today, 1));
    return ok({ today, events });
  } catch (error) {
    console.error("[events] upcoming falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
