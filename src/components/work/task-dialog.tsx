"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Archive,
  CalendarClock,
  CalendarPlus,
  Check,
  Flag,
  GripVertical,
  Lightbulb,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { EventDialog } from "@/components/calendar/event-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, inputClasses, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import {
  type BoardTask,
  checklistProgress,
  DATE_RANGE_ERROR,
  isDateRangeValid,
} from "@/lib/board";
import { defaultEndMinute } from "@/lib/calendar-layout";
import {
  formatLongDate,
  formatTimeRange,
  localNowMinutes,
  MINUTES_PER_DAY,
} from "@/lib/dates";
import { cleanLabels, MAX_LABELS } from "@/lib/labels";
import { updateTaskSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { deleteTask, updateTask } from "@/server/actions/tasks";
import { isTempId, useBoard } from "./board-context";

type TaskForm = z.input<typeof updateTaskSchema>;
type TaskData = z.infer<typeof updateTaskSchema>;

/** Detalhes da tarefa: título, descrição, coluna e checklist. */
export function TaskDialog({
  taskId,
  onClose,
}: {
  taskId: string | null;
  onClose: () => void;
}) {
  const { columns } = useBoard();
  const task = taskId
    ? columns.flatMap((c) => c.tasks).find((t) => t.id === taskId)
    : undefined;

  return (
    <Modal
      open={!!task}
      onClose={onClose}
      title={task ? "Detalhes da tarefa" : ""}
      size="lg"
    >
      {task ? (
        <TaskDetails key={task.id} task={task} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function TaskDetails({
  task,
  onClose,
}: {
  task: BoardTask;
  onClose: () => void;
}) {
  const board = useBoard();
  const [pendente, startTransition] = useTransition();
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [reservando, setReservando] = useState(false);
  const proximaHora = Math.min(
    (Math.floor(localNowMinutes() / 60) + 1) * 60,
    MINUTES_PER_DAY - 60,
  );
  const [novaSubtarefa, setNovaSubtarefa] = useState("");
  const progresso = checklistProgress(task.subtasks);

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
    reset,
  } = useForm<TaskForm, unknown, TaskData>({
    resolver: zodResolver(updateTaskSchema),
    defaultValues: {
      id: task.id,
      title: task.title,
      description: task.description ?? "",
    },
  });

  const gravar = (fecharDepois: boolean) =>
    handleSubmit((dados) => {
      startTransition(async () => {
        const r = await updateTask(dados);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        reset({ ...dados, description: dados.description ?? "" });
        toast.success("Tarefa atualizada.");
        if (fecharDepois) onClose();
      });
    });
  const salvar = gravar(false);

  /** OK: fecha; se o título ou a descrição mudaram, salva antes. */
  const concluir = () => (isDirty ? gravar(true)() : onClose());

  const adicionar = async () => {
    const titulo = novaSubtarefa.trim();
    if (!titulo) return;
    setNovaSubtarefa("");
    const ok = await board.addSubtask(task.id, titulo);
    if (!ok) setNovaSubtarefa(titulo);
  };

  const excluir = () => {
    startTransition(async () => {
      const r = await deleteTask({ id: task.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setConfirmarExclusao(false);
      toast.success("Tarefa excluída.");
      onClose();
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
        <Field
          label="Título"
          htmlFor="task-title"
          error={errors.title?.message}
        >
          <Input
            id="task-title"
            aria-invalid={errors.title ? true : undefined}
            {...register("title")}
          />
        </Field>
        <Field
          label="Descrição"
          htmlFor="task-description"
          error={errors.description?.message}
        >
          <Textarea
            id="task-description"
            rows={3}
            placeholder="Contexto, links, critérios de pronto…"
            {...register("description")}
          />
        </Field>
        {isDirty ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => reset()}
              disabled={pendente}
            >
              Descartar
            </Button>
            <Button type="submit" size="sm" disabled={pendente}>
              {pendente ? "Salvando…" : "Salvar alterações"}
            </Button>
          </div>
        ) : null}
      </form>

      <Field label="Coluna" htmlFor="task-column">
        <select
          id="task-column"
          value={task.columnId}
          onChange={(e) => board.moveTaskTo(task.id, e.target.value)}
          className={cn(inputClasses, "appearance-none")}
        >
          {board.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <OptionalDateField
          label="Início"
          id="task-start-date"
          hint="Dia em que a tarefa começa. Opcional."
          addLabel="Definir início"
          removeLabel="Remover início"
          value={task.startDate}
          onChange={(iso) => {
            if (!isDateRangeValid(iso, task.dueDate)) {
              toast.error(DATE_RANGE_ERROR);
              return;
            }
            board.setStartDate(task.id, iso);
          }}
          fallback={
            task.dueDate && board.today > task.dueDate
              ? task.dueDate
              : board.today
          }
        />
        <OptionalDateField
          label="Fim (prazo)"
          id="task-due-date"
          hint="Dia em que deve estar pronta. É o que aparece na agenda."
          addLabel="Definir fim"
          removeLabel="Remover prazo"
          value={task.dueDate}
          onChange={(iso) => {
            if (!isDateRangeValid(task.startDate, iso)) {
              toast.error(DATE_RANGE_ERROR);
              return;
            }
            board.setDueDate(task.id, iso);
          }}
          fallback={
            task.startDate && board.today < task.startDate
              ? task.startDate
              : board.today
          }
        />
      </div>

      <LabelsField
        key={task.labels.join(",")}
        labels={task.labels}
        onChange={(labels) => board.setLabels(task.id, labels)}
      />

      <Button
        variant="outline"
        className="w-full justify-start"
        onClick={() => setReservando(true)}
      >
        <CalendarClock className="size-4" />
        Reservar horário na agenda para esta tarefa
      </Button>

      <button
        type="button"
        role="switch"
        aria-checked={task.priority}
        onClick={() => board.setPriority(task.id, !task.priority)}
        className={cn(
          "flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors",
          task.priority
            ? "border-accent/40 bg-accent-soft"
            : "border-border hover:bg-surface-muted",
        )}
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl",
            task.priority
              ? "bg-accent text-accent-foreground"
              : "bg-surface-muted text-muted-foreground",
          )}
        >
          <Flag className={cn("size-4", task.priority && "fill-current")} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Prioritária</span>
          <span className="block text-xs text-muted-foreground">
            Destaca o card no quadro para não passar despercebido.
          </span>
        </span>
        <span
          aria-hidden
          className={cn(
            "relative h-6 w-10 shrink-0 rounded-full transition-colors",
            task.priority ? "bg-accent" : "bg-border-strong",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]",
              task.priority ? "left-4.5" : "left-0.5",
            )}
          />
        </span>
      </button>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">
            Checklist
            {progresso.total > 0 ? (
              <span className="ml-2 tabular-nums">
                {progresso.done}/{progresso.total} · {progresso.percent}%
              </span>
            ) : null}
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Quando todos os itens forem marcados, o card avança sozinho para a
          próxima coluna à direita.
        </p>

        {task.subtasks.length > 0 ? (
          <SortableChecklist taskId={task.id} subtasks={task.subtasks} />
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void adicionar();
          }}
          className="flex gap-2"
        >
          <Input
            value={novaSubtarefa}
            onChange={(e) => setNovaSubtarefa(e.target.value)}
            placeholder="Adicionar item à checklist"
            aria-label="Novo item da checklist"
            maxLength={200}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={!novaSubtarefa.trim()}
          >
            <Plus className="size-4" />
            Adicionar
          </Button>
        </form>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {task.ideaId ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lightbulb className="size-3.5 text-accent-text" />
            Criada a partir de uma ideia
          </span>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button
            variant="ghost"
            onClick={() => board.archiveTask(task.id)}
            disabled={pendente}
            title="Tira do quadro sem excluir; dá para restaurar depois"
          >
            <Archive className="size-4" />
            Arquivar
          </Button>
          <Button
            variant="danger-ghost"
            onClick={() => setConfirmarExclusao(true)}
            disabled={pendente}
          >
            <Trash2 className="size-4" />
            Excluir tarefa
          </Button>
          <Button onClick={concluir} disabled={pendente} className="min-w-20">
            {pendente && isDirty ? "Salvando…" : "OK"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmarExclusao}
        title="Excluir tarefa?"
        description={`“${task.title}” e a checklist dela serão excluídas. Não dá para desfazer.`}
        pending={pendente}
        onConfirm={excluir}
        onClose={() => setConfirmarExclusao(false)}
      />

      <EventDialog
        state={
          reservando
            ? {
                mode: "create",
                fromTask: task.title,
                defaults: {
                  title: task.title.slice(0, 120),
                  date: board.today,
                  startMinute: proximaHora,
                  endMinute: defaultEndMinute(proximaHora),
                  color: "GREEN",
                  taskId: task.id,
                },
              }
            : null
        }
        onClose={() => setReservando(false)}
        onCreated={(evento) =>
          toast.success(
            `Horário reservado: ${formatLongDate(evento.date)}, ${formatTimeRange(evento.startMinute, evento.endMinute)}.`,
          )
        }
      />
    </div>
  );
}

/** Checklist com arrastar para reordenar (alça à esquerda, ou espaço + setas no teclado). */
function SortableChecklist({
  taskId,
  subtasks,
}: {
  taskId: string;
  subtasks: BoardTask["subtasks"];
}) {
  const board = useBoard();
  // Id estável entre servidor e navegador (evita erro de hidratação do dnd-kit).
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  // Item ainda sendo criado não tem id de verdade: espera para poder reordenar.
  const aguardando = subtasks.some((s) => isTempId(s.id));

  const aoSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = subtasks.map((s) => s.id);
    const de = ids.indexOf(String(active.id));
    const para = ids.indexOf(String(over.id));
    if (de < 0 || para < 0) return;
    board.reorderSubtasks(taskId, arrayMove(ids, de, para));
  };

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={aoSoltar}
    >
      <SortableContext
        items={subtasks.map((s) => s.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="flex flex-col gap-1">
          {subtasks.map((s) => (
            <ChecklistItem
              key={s.id}
              taskId={taskId}
              subtask={s}
              sortable={subtasks.length > 1 && !aguardando}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function ChecklistItem({
  taskId,
  subtask: s,
  sortable,
}: {
  taskId: string;
  subtask: BoardTask["subtasks"][number];
  sortable: boolean;
}) {
  const board = useBoard();
  const provisoria = isTempId(s.id);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: s.id, disabled: !sortable });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "group flex min-w-0 items-start gap-1 rounded-lg px-1 py-1 hover:bg-surface-muted",
        isDragging && "relative z-10 bg-surface-muted shadow-lg",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={!sortable}
        aria-label={`Arrastar “${s.title}” para reordenar`}
        title="Arrastar para reordenar"
        className="grid size-6 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-30 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 py-0.5 text-sm">
        <input
          type="checkbox"
          checked={s.done}
          disabled={provisoria}
          onChange={(e) => board.toggleSubtask(taskId, s.id, e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={cn(
            "mt-px grid size-5 shrink-0 place-items-center rounded-md border border-border-strong peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
            s.done && "border-success bg-success text-white",
          )}
        >
          {s.done ? <Check className="size-3.5" strokeWidth={3} /> : null}
        </span>
        <span
          className={cn(
            "min-w-0 wrap-break-word",
            s.done && "text-muted-foreground line-through",
            provisoria && "opacity-60",
          )}
        >
          {s.title}
        </span>
      </label>
      <button
        type="button"
        onClick={() => board.removeSubtask(taskId, s.id)}
        disabled={provisoria}
        aria-label={`Remover “${s.title}”`}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100 max-md:opacity-100"
      >
        <X className="size-4" />
      </button>
    </li>
  );
}

/** Data opcional: botão "Definir" quando vazia; seletor + remover quando preenchida. */
function OptionalDateField({
  label,
  id,
  hint,
  addLabel,
  removeLabel,
  value,
  fallback,
  onChange,
}: {
  label: string;
  id: string;
  hint: string;
  addLabel: string;
  removeLabel: string;
  value: string | null;
  /** Dia sugerido ao clicar em "Definir" (já respeita a outra data). */
  fallback: string;
  onChange: (iso: string | null) => void;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      {value ? (
        <div className="flex min-w-0 gap-2">
          <div className="min-w-0 flex-1">
            <DatePicker id={id} value={value} onChange={onChange} />
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-10"
            onClick={() => onChange(null)}
            aria-label={removeLabel}
            title={removeLabel}
          >
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <Button
          id={id}
          variant="outline"
          className="w-full justify-start"
          onClick={() => onChange(fallback)}
        >
          <CalendarPlus className="size-4" />
          {addLabel}
        </Button>
      )}
    </Field>
  );
}

/** Etiquetas separadas por vírgula; grava ao sair do campo ou com Enter. */
function LabelsField({
  labels,
  onChange,
}: {
  labels: string[];
  onChange: (labels: string[]) => void;
}) {
  const [texto, setTexto] = useState(labels.join(", "));

  const gravar = () => {
    const novas = cleanLabels(texto.split(","));
    setTexto(novas.join(", "));
    if (novas.join(",") !== labels.join(",")) onChange(novas);
  };

  return (
    <Field
      label="Etiquetas"
      htmlFor="task-labels"
      hint={`Separe por vírgula (cliente, projeto…). Até ${MAX_LABELS}; cada uma ganha uma cor.`}
    >
      <Input
        id="task-labels"
        value={texto}
        placeholder="cliente x, site"
        onChange={(e) => setTexto(e.target.value)}
        onBlur={gravar}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            gravar();
          }
        }}
      />
    </Field>
  );
}
