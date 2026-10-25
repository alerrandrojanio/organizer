import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarView } from "@/components/calendar/calendar-view";
import { getUserIdOrRedirect, getUserToday } from "@/lib/auth";
import { calendarRange } from "@/lib/calendar-views";
import { calendarParamsSchema } from "@/lib/schemas";
import {
  getDeadlines,
  getOpenTasks,
  getRangeEvents,
} from "@/server/data/calendar-data";

export const metadata: Metadata = { title: "Agenda" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

async function Calendar({
  searchParams,
}: {
  searchParams: PageProps<"/calendar">["searchParams"];
}) {
  const params = await searchParams;
  // ?view=week&date=2026-10-26 (aceita também o antigo ?week=).
  const { view, date } = calendarParamsSchema.parse({
    view: params.view,
    date: params.date ?? params.week,
  });
  const userId = await getUserIdOrRedirect();
  const today = await getUserToday(userId);
  const dia = date ?? today;
  const { start, end, days } = calendarRange(view, dia);

  const [events, deadlines, openTasks] = await Promise.all([
    getRangeEvents(start, end),
    getDeadlines(start, end),
    view === "month" ? Promise.resolve([]) : getOpenTasks(),
  ]);

  return (
    <CalendarView
      view={view}
      date={dia}
      today={today}
      days={days}
      events={events}
      deadlines={deadlines}
      openTasks={openTasks}
    />
  );
}

function CalendarSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-8">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-16 rounded bg-surface-muted" />
          <div className="h-9 w-64 rounded-lg bg-surface-muted" />
        </div>
        <div className="h-10 w-72 rounded-xl bg-surface-muted" />
      </div>
      <div className="h-[min(36rem,calc(100dvh-12rem))] rounded-3xl border border-border bg-surface" />
    </div>
  );
}
