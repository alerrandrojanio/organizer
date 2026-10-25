"use client";

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Input } from "@/components/ui/field";
import type { BoardColumn } from "@/lib/board";
import { cn } from "@/lib/utils";
import { useBoard } from "./board-context";
import { SortableTaskCard } from "./task-card";

/** Coluna do Kanban: arrastável pelo puxador do cabeçalho e área de soltar cards. */
export function KanbanColumn({ column }: { column: BoardColumn }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, data: { type: "column" } });

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={`Coluna ${column.title}`}
      className={cn(
        "flex max-h-full w-72 shrink-0 flex-col xl:w-84 2xl:w-96 rounded-3xl border border-border bg-surface-muted/50",
        isDragging && "opacity-40",
      )}
    >
      <ColumnHeader
        column={column}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Mover a coluna ${column.title}`}
            title="Arraste para reordenar a coluna"
            className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
        }
      />

      <SortableContext
        items={column.tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-2">
          {column.tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} />
          ))}
          {column.tasks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
              Arraste um card para cá ou adicione uma tarefa.
            </p>
          ) : null}
        </div>
      </SortableContext>

      <AddTask columnId={column.id} />
    </section>
  );
}

/** Aparência da coluna no "fantasma" do arraste. */
export function ColumnPreview({ column }: { column: BoardColumn }) {
  return (
    <div className="flex w-72 rotate-1 flex-col xl:w-84 2xl:w-96 gap-2 rounded-3xl border border-border bg-surface p-3 shadow-xl">
      <p className="truncate px-1 text-sm font-semibold">{column.title}</p>
      <p className="px-1 text-xs text-muted-foreground">
        {column.tasks.length} {column.tasks.length === 1 ? "tarefa" : "tarefas"}
      </p>
    </div>
  );
}

function ColumnHeader({
  column,
  handle,
}: {
  column: BoardColumn;
  handle: ReactNode;
}) {
  const board = useBoard();
  const [editando, setEditando] = useState(false);
  const [titulo, setTitulo] = useState(column.title);

  const salvar = () => {
    setEditando(false);
    const novo = titulo.trim();
    if (!novo || novo === column.title) {
      setTitulo(column.title);
      return;
    }
    board.renameColumn(column.id, novo);
  };

  return (
    <header className="flex items-center gap-1 px-2 pt-3 pb-2">
      {handle}
      {editando ? (
        <Input
          autoFocus
          value={titulo}
          maxLength={40}
          aria-label="Nome da coluna"
          onChange={(e) => setTitulo(e.target.value)}
          onBlur={salvar}
          onKeyDown={(e) => {
            if (e.key === "Enter") salvar();
            if (e.key === "Escape") {
              setTitulo(column.title);
              setEditando(false);
            }
          }}
          className="h-8"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setTitulo(column.title);
            setEditando(true);
          }}
          title={`${column.title} — clique para renomear`}
          className="min-w-0 flex-1 truncate rounded-lg px-1.5 py-1 text-left text-sm font-semibold hover:bg-surface-muted xl:text-base"
        >
          {column.title}
        </button>
      )}
      <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
        {column.tasks.length}
      </span>
      <button
        type="button"
        onClick={() => board.requestDeleteColumn(column.id)}
        aria-label={`Excluir a coluna ${column.title}`}
        title="Excluir coluna"
        className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 className="size-3.5" />
      </button>
    </header>
  );
}

function AddTask({ columnId }: { columnId: string }) {
  const board = useBoard();
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState("");

  const criar = async () => {
    const t = titulo.trim();
    if (!t) return;
    setTitulo("");
    const ok = await board.addTask(columnId, t);
    if (!ok) setTitulo(t);
  };

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="mx-3 mb-3 flex items-center gap-2 rounded-xl px-2 py-2 text-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
      >
        <Plus className="size-4" />
        Adicionar tarefa
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void criar();
      }}
      className="mx-3 mb-3"
    >
      <Input
        autoFocus
        value={titulo}
        maxLength={160}
        placeholder="Título da tarefa — Enter para salvar"
        aria-label="Título da nova tarefa"
        onChange={(e) => setTitulo(e.target.value)}
        onBlur={() => !titulo.trim() && setAberto(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTitulo("");
            setAberto(false);
          }
        }}
      />
    </form>
  );
}
