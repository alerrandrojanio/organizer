import "server-only";
import { getUserIdOrRedirect, getUserToday } from "@/lib/auth";
import { lastColumnId } from "@/lib/board";
import { parseISODate } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

/** Contador de tarefas atrasadas no ícone de Trabalho da barra lateral. */
export async function OverdueBadge() {
  const userId = await getUserIdOrRedirect();
  const prisma = getPrisma();
  const [hoje, colunas] = await Promise.all([
    getUserToday(userId),
    prisma.column.findMany({
      where: { userId },
      select: { id: true, position: true },
    }),
  ]);
  const ultima = lastColumnId(colunas);
  const total = await prisma.task.count({
    where: {
      userId,
      archivedAt: null,
      dueDate: { lt: parseISODate(hoje) },
      ...(ultima ? { columnId: { not: ultima } } : {}),
    },
  });
  if (total === 0) return null;

  return (
    <span
      title={`${total} ${total === 1 ? "tarefa atrasada" : "tarefas atrasadas"}`}
      className="absolute top-1 right-2 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white tabular-nums"
    >
      {total > 99 ? "99+" : total}
      <span className="sr-only">
        {total === 1 ? " tarefa atrasada" : " tarefas atrasadas"}
      </span>
    </span>
  );
}
