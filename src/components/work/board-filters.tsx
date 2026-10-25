"use client";

import { Flag } from "lucide-react";
import type { BoardColumn, BoardFilter } from "@/lib/board";
import { labelTone } from "@/lib/labels";
import { cn } from "@/lib/utils";

const FIXOS: { filtro: BoardFilter; rotulo: string }[] = [
  { filtro: { kind: "all" }, rotulo: "Todas" },
  { filtro: { kind: "priority" }, rotulo: "Prioritárias" },
  { filtro: { kind: "overdue" }, rotulo: "Atrasadas" },
  { filtro: { kind: "week" }, rotulo: "Vencem em 7 dias" },
];

const mesmoFiltro = (a: BoardFilter, b: BoardFilter) =>
  a.kind === b.kind &&
  (a.kind !== "label" || (b.kind === "label" && a.label === b.label));

/**
 * Filtros do quadro. Os cards de fora ficam esmaecidos em vez de sumir: assim
 * arrastar continua respeitando a ordem real de cada coluna.
 */
export function BoardFilters({
  columns,
  filter,
  onChange,
}: {
  columns: BoardColumn[];
  filter: BoardFilter;
  onChange: (filtro: BoardFilter) => void;
}) {
  const etiquetas = [
    ...new Set(columns.flatMap((c) => c.tasks.flatMap((t) => t.labels))),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const chip = (ativo: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors",
      ativo
        ? "border-accent bg-accent text-accent-foreground"
        : "border-border bg-surface text-muted-foreground hover:text-foreground",
    );

  return (
    <div
      role="toolbar"
      aria-label="Filtrar tarefas"
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      {FIXOS.map(({ filtro, rotulo }) => (
        <button
          key={rotulo}
          type="button"
          aria-pressed={mesmoFiltro(filtro, filter)}
          onClick={() => onChange(filtro)}
          className={chip(mesmoFiltro(filtro, filter))}
        >
          {filtro.kind === "priority" ? <Flag className="size-3" /> : null}
          {rotulo}
        </button>
      ))}
      {etiquetas.map((label) => {
        const ativo = filter.kind === "label" && filter.label === label;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={ativo}
            onClick={() =>
              onChange(ativo ? { kind: "all" } : { kind: "label", label })
            }
            className={cn(
              "inline-flex h-8 max-w-48 shrink-0 items-center rounded-full px-3 text-xs font-medium",
              labelTone(label),
              ativo &&
                "ring-2 ring-accent ring-offset-2 ring-offset-background",
            )}
            title={`Etiqueta: ${label}`}
          >
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
