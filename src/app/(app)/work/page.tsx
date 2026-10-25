import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { KanbanBoard } from "@/components/work/kanban-board";
import { getUserIdOrRedirect, getUserToday } from "@/lib/auth";
import {
  countCompletedThisWeek,
  getArchivedTasks,
  getBoard,
} from "@/server/data/work-data";

export const metadata: Metadata = { title: "Trabalho" };

export default function WorkPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader label="Trabalho" title="Quadro de tarefas" />
      <Suspense fallback={<BoardSkeleton />}>
        <Board />
      </Suspense>
    </div>
  );
}

async function Board() {
  const userId = await getUserIdOrRedirect();
  const [columns, archived, today] = await Promise.all([
    getBoard(),
    getArchivedTasks(),
    getUserToday(userId),
  ]);
  const completedThisWeek = await countCompletedThisWeek(userId, today);
  return (
    <KanbanBoard
      columns={columns}
      today={today}
      completedThisWeek={completedThisWeek}
      archived={archived}
    />
  );
}

function BoardSkeleton() {
  return (
    <div className="flex animate-pulse gap-4 overflow-hidden">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-96 w-72 shrink-0 xl:w-84 2xl:w-96 rounded-3xl border border-border bg-surface-muted/50"
        />
      ))}
    </div>
  );
}
