"use client";

import {
  Archive,
  ArchiveRestore,
  CalendarCheck,
  CalendarPlus,
  ListTodo,
  Pencil,
  Pin,
  PinOff,
  SquareCheckBig,
  Trash2,
} from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import type { IdeaItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

export type IdeaCardActions = {
  onConvert: (idea: IdeaItem) => void;
  onSchedule: (idea: IdeaItem) => void;
  onEdit: (idea: IdeaItem) => void;
  onDelete: (idea: IdeaItem) => void;
  onPin: (idea: IdeaItem) => void;
  onArchive: (idea: IdeaItem) => void;
};

/** Card de ideia: título, resumo, palavras-chave e ações rápidas. */
export function IdeaCard({
  idea,
  layout,
  busy,
  onConvert,
  onSchedule,
  onEdit,
  onDelete,
  onPin,
  onArchive,
}: {
  idea: IdeaItem;
  layout: "grid" | "list";
  busy: boolean;
} & IdeaCardActions) {
  const provisoria = idea.id.startsWith("tmp-");
  const desabilitado = busy || provisoria;

  return (
    <article
      className={cn(
        "group flex min-w-0 flex-col gap-3 rounded-2xl border bg-surface p-4 shadow-sm transition-shadow hover:shadow-md",
        idea.pinned
          ? "border-accent/40 ring-1 ring-accent/20"
          : "border-border",
        layout === "grid" && "mb-4 break-inside-avoid",
        provisoria && "opacity-60",
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        {idea.pinned ? (
          <Pin
            className="mt-1 size-3.5 shrink-0 fill-accent text-accent"
            aria-label="Fixada"
          />
        ) : null}
        <h3
          className="min-w-0 flex-1 text-[15px] leading-snug font-semibold wrap-break-word"
          title={idea.title}
        >
          {idea.title}
        </h3>
        <time
          dateTime={idea.createdAt}
          className="shrink-0 pt-0.5 text-[11px] whitespace-nowrap text-muted-foreground"
        >
          {/* Data local do navegador; no servidor sai em UTC e é corrigida na hidratação. */}
          <span suppressHydrationWarning>
            {dataCurta.format(new Date(idea.createdAt))}
          </span>
        </time>
      </div>

      {idea.summary ? (
        <p
          className={cn(
            "text-sm whitespace-pre-line text-muted-foreground wrap-break-word",
            layout === "grid" ? "line-clamp-6" : "line-clamp-2",
          )}
        >
          {idea.summary}
        </p>
      ) : null}

      {idea.tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Palavras-chave">
          {idea.tags.map((tag) => (
            <li
              key={tag}
              className="max-w-full truncate rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text"
              title={`#${tag}`}
            >
              #{tag}
            </li>
          ))}
        </ul>
      ) : null}

      {idea.taskCount > 0 || idea.nextEventDate ? (
        <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
          {idea.taskCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <SquareCheckBig className="size-3.5 text-success" />
              {idea.taskCount === 1
                ? "Virou tarefa"
                : `Virou ${idea.taskCount} tarefas`}
            </span>
          ) : null}
          {idea.nextEventDate ? (
            <span className="inline-flex items-center gap-1">
              <CalendarCheck className="size-3.5 text-success" />
              Agendada para {formatShortDate(idea.nextEventDate).slice(0, 5)}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => onConvert(idea)}
          disabled={desabilitado}
          title="Cria um card na primeira coluna do quadro de Trabalho"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
        >
          <ListTodo className="size-3.5 text-accent-text" />
          Converter em tarefa
        </button>
        <button
          type="button"
          onClick={() => onSchedule(idea)}
          disabled={desabilitado}
          title="Cria um evento na agenda com esta ideia"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
        >
          <CalendarPlus className="size-3.5 text-mic" />
          Agendar
        </button>
        <div className="ml-auto flex gap-0.5">
          {!idea.archived ? (
            <button
              type="button"
              onClick={() => onPin(idea)}
              disabled={desabilitado}
              aria-pressed={idea.pinned}
              aria-label={
                idea.pinned
                  ? `Soltar “${idea.title}” do topo`
                  : `Fixar “${idea.title}” no topo`
              }
              title={idea.pinned ? "Soltar do topo" : "Fixar no topo"}
              className={cn(
                "grid size-8 place-items-center rounded-lg hover:bg-surface-muted disabled:opacity-50",
                idea.pinned
                  ? "text-accent-text"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {idea.pinned ? (
                <PinOff className="size-3.5" />
              ) : (
                <Pin className="size-3.5" />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onArchive(idea)}
            disabled={desabilitado}
            aria-label={
              idea.archived
                ? `Restaurar “${idea.title}”`
                : `Arquivar “${idea.title}”`
            }
            title={idea.archived ? "Restaurar" : "Arquivar (sem excluir)"}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
          >
            {idea.archived ? (
              <ArchiveRestore className="size-3.5" />
            ) : (
              <Archive className="size-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onEdit(idea)}
            disabled={desabilitado}
            aria-label={`Editar “${idea.title}”`}
            title="Editar"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(idea)}
            disabled={desabilitado}
            aria-label={`Excluir “${idea.title}”`}
            title="Excluir"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
