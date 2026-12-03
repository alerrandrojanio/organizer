"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  Flag,
  Lightbulb,
} from "lucide-react";
import {
  type BoardTask,
  checklistProgress,
  type DueDateStatus,
  dueDateStatus,
  lastColumnId,
  matchesBoardFilter,
} from "@/lib/board";
import { diffDaysISO, MONTHS_SHORT } from "@/lib/dates";
import { labelTone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { isTempId, useBoard } from "./board-context";

const MAX_ITENS_NO_CARD = 4;

/** Card arrastável do Kanban. */
export function SortableTaskCard({ task }: { task: BoardTask }) {
  const { openTask, filter, today, columns } = useBoard();
  const foraDoFiltro = !matchesBoardFilter(
    task,
    filter,
    today,
    task.columnId === lastColumnId(columns),
  );
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", columnId: task.columnId },
    disabled: isTempId(task.id),
  });

  return (
    // biome-ignore lint/a11y/useSemanticElements: o card contém checkboxes; um <button> não pode conter controles.
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={`Tarefa: ${task.title}. Enter abre os detalhes; espaço pega para arrastar.`}
      onClick={() => !isTempId(task.id) && openTask(task.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && !isTempId(task.id)) openTask(task.id);
      }}
      className={cn(
        "touch-none rounded-2xl outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-accent",
        isDragging && "opacity-40",
        foraDoFiltro && !isDragging && "opacity-30 hover:opacity-70",
      )}
    >
      <TaskCardView task={task} />
    </div>
  );
}

/** Aparência do card (também usada no "fantasma" durante o arraste). */
export function TaskCardView({
  task,
  overlay = false,
}: {
  task: BoardTask;
  overlay?: boolean;
}) {
  const progresso = checklistProgress(task.subtasks);
  const visiveis = task.subtasks.slice(0, MAX_ITENS_NO_CARD);
  const restantes = task.subtasks.length - visiveis.length;
  const provisoria = isTempId(task.id);
  const { today, columns } = useBoard();
  // Na última coluna a tarefa está pronta: o prazo deixa de ser alerta.
  const concluida = task.columnId === lastColumnId(columns);

  return (
    <article
      className={cn(
        "flex cursor-grab flex-col gap-2 rounded-2xl border p-3 shadow-sm transition-shadow xl:gap-2.5 xl:p-4 hover:shadow-md active:cursor-grabbing",
        task.priority
          ? "border-accent/35 border-l-4 border-l-accent bg-accent-soft"
          : "border-border bg-surface",
        overlay && "rotate-2 shadow-xl",
        provisoria && "opacity-60",
      )}
    >
      <div className="flex min-w-0 items-start gap-1.5">
        {task.priority ? (
          <Flag
            className="mt-0.5 size-3.5 shrink-0 fill-accent text-accent"
            aria-label="Prioritária"
          />
        ) : null}
        <h3
          className="line-clamp-3 min-w-0 flex-1 text-sm leading-snug font-semibold xl:text-[15px] wrap-break-word"
          title={task.title}
        >
          {task.title}
        </h3>
      </div>

      {task.description ? (
        <p className="line-clamp-2 text-xs text-muted-foreground wrap-break-word xl:line-clamp-3 xl:text-[13px]">
          {task.description}
        </p>
      ) : null}

      {task.labels.length > 0 ? (
        <ul className="flex flex-wrap gap-1" aria-label="Etiquetas">
          {task.labels.map((l) => (
            <li
              key={l}
              title={`Etiqueta: ${l}`}
              className={cn(
                "max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium",
                labelTone(l),
              )}
            >
              {l}
            </li>
          ))}
        </ul>
      ) : null}

      {progresso.total > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted"
              role="progressbar"
              aria-valuenow={progresso.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso da checklist"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width]",
                  progresso.percent === 100 ? "bg-success" : "bg-accent",
                )}
                style={{ width: `${progresso.percent}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
              {progresso.done}/{progresso.total}
            </span>
          </div>
          <ul className="flex flex-col gap-1">
            {visiveis.map((s) => (
              <SubtaskCheck
                key={s.id}
                taskId={task.id}
                subtask={s}
                readOnly={overlay}
              />
            ))}
            {restantes > 0 ? (
              <li className="pl-6 text-[11px] text-muted-foreground">
                +{restantes} {restantes === 1 ? "item" : "itens"}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {task.startDate || task.dueDate || task.ideaId ? (
        <div className="flex flex-wrap gap-1.5">
          {task.startDate && !concluida && task.startDate > today ? (
            <span
              className="inline-flex w-fit items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-muted-foreground"
              title={`Começa em ${task.startDate.split("-").reverse().join("/")}`}
            >
              <CalendarPlus className="size-3" />
              Começa {Number(task.startDate.slice(8))}{" "}
              {MONTHS_SHORT[Number(task.startDate.slice(5, 7)) - 1]}
            </span>
          ) : null}
          {task.dueDate ? (
            <DueDateChip
              dueDate={task.dueDate}
              status={dueDateStatus(task.dueDate, today, concluida)}
              today={today}
            />
          ) : null}
          {task.ideaId ? (
            <span
              className={cn(
                "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-accent-text",
                task.priority ? "bg-surface/70" : "bg-accent-soft",
              )}
            >
              <Lightbulb className="size-3" />
              Veio de uma ideia
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function SubtaskCheck({
  taskId,
  subtask,
  readOnly,
}: {
  taskId: string;
  subtask: BoardTask["subtasks"][number];
  readOnly: boolean;
}) {
  const board = useBoard();
  const desabilitado = readOnly || isTempId(subtask.id);

  return (
    <li className="min-w-0">
      <label
        // Marcar a checkbox não pode abrir o card nem iniciar um arraste.
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className={cn(
          "flex min-w-0 cursor-pointer items-center gap-2 rounded-md text-xs xl:text-[13px]",
          desabilitado && "cursor-default",
        )}
      >
        <input
          type="checkbox"
          checked={subtask.done}
          disabled={desabilitado}
          onChange={(e) =>
            board.toggleSubtask(taskId, subtask.id, e.target.checked)
          }
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded border border-border-strong transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
            subtask.done && "border-success bg-success text-white",
          )}
        >
          {subtask.done ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
        <span
          className={cn(
            "min-w-0 truncate",
            subtask.done && "text-muted-foreground line-through",
          )}
          title={subtask.title}
        >
          {subtask.title}
        </span>
      </label>
    </li>
  );
}

const ESTILO_DO_PRAZO: Record<DueDateStatus, string> = {
  overdue: "bg-danger-soft text-danger",
  today: "bg-accent text-accent-foreground",
  soon: "bg-surface text-accent-text ring-1 ring-accent/40",
  later: "bg-surface-muted text-muted-foreground",
};

/** Selo do prazo: "Atrasada · 23 out", "Vence hoje", "Vence amanhã", "Prazo 30 out". */
function DueDateChip({
  dueDate,
  status,
  today,
}: {
  dueDate: string;
  status: DueDateStatus;
  today: string;
}) {
  const dia = `${Number(dueDate.slice(8))} ${MONTHS_SHORT[Number(dueDate.slice(5, 7)) - 1]}`;
  const faltam = diffDaysISO(today, dueDate);
  const texto =
    status === "overdue"
      ? `Atrasada · ${dia}`
      : status === "today"
        ? "Vence hoje"
        : status === "soon" && faltam === 1
          ? "Vence amanhã"
          : `Prazo ${dia}`;

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        ESTILO_DO_PRAZO[status],
      )}
      title={`Prazo: ${dueDate.split("-").reverse().join("/")}`}
    >
      <CalendarClock className="size-3" />
      {texto}
    </span>
  );
}
