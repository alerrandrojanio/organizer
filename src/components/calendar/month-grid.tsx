"use client";

import { Flag } from "lucide-react";
import {
  formatLongDate,
  isWeekend,
  minutesToTime,
  WEEKDAYS_SHORT,
} from "@/lib/dates";
import { EVENT_COLOR_STYLES } from "@/lib/event-colors";
import type { CalendarDeadline, CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_ITENS_POR_DIA = 3;

/**
 * Visão de mês: 6 semanas, com até 3 itens por dia (eventos e prazos). O
 * número do dia abre a visão de dia; o espaço vazio cria um evento.
 */
export function MonthGrid({
  days,
  month,
  today,
  events,
  deadlines,
  onOpenDay,
  onCreateOnDay,
  onEventClick,
  onDeadlineClick,
}: {
  days: string[];
  /** "yyyy-MM" do mês exibido (os outros dias ficam esmaecidos). */
  month: string;
  today: string;
  events: CalendarEvent[];
  deadlines: CalendarDeadline[];
  onOpenDay: (dia: string) => void;
  onCreateOnDay: (dia: string) => void;
  onEventClick: (evento: CalendarEvent) => void;
  onDeadlineClick: (taskId: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border-strong/70 bg-surface">
      <div className="overflow-x-auto">
        <div className="min-w-190">
          <div className="grid grid-cols-7 border-b border-border-strong/70">
            {WEEKDAYS_SHORT.map((d) => (
              <span
                key={d}
                className="py-3 text-center text-[11px] font-medium tracking-wide text-muted-foreground"
              >
                {d}
              </span>
            ))}
          </div>
          <div className="grid auto-rows-fr grid-cols-7">
            {days.map((dia, i) => {
              const doMes = dia.startsWith(month);
              const prazos = deadlines.filter((d) => d.dueDate === dia);
              const doDia = events.filter((e) => e.date === dia);
              const itens = prazos.length + doDia.length;
              const visiveisPrazos = prazos.slice(0, MAX_ITENS_POR_DIA);
              const visiveisEventos = doDia.slice(
                0,
                Math.max(MAX_ITENS_POR_DIA - visiveisPrazos.length, 0),
              );
              const resto =
                itens - visiveisPrazos.length - visiveisEventos.length;
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: atalho de mouse; o número do dia é um botão.
                // biome-ignore lint/a11y/noStaticElementInteractions: idem.
                <div
                  key={dia}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) onCreateOnDay(dia);
                  }}
                  title="Clique no espaço vazio para criar um evento"
                  className={cn(
                    "flex min-h-28 min-w-0 cursor-cell flex-col gap-1 border-border-strong/40 p-1.5",
                    i % 7 !== 0 && "border-l",
                    i >= 7 && "border-t",
                    isWeekend(dia) && "bg-weekend",
                    !doMes && "opacity-55",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDay(dia)}
                    aria-label={`Abrir ${formatLongDate(dia)}`}
                    className={cn(
                      "grid size-7 place-items-center self-start rounded-full text-sm font-semibold tabular-nums hover:bg-surface-muted",
                      dia === today &&
                        "bg-accent text-accent-foreground hover:bg-accent",
                    )}
                  >
                    {Number(dia.slice(8))}
                  </button>
                  {visiveisPrazos.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onDeadlineClick(d.id)}
                      title={`Prazo: ${d.title}`}
                      className={cn(
                        "flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium",
                        d.done
                          ? "bg-surface-muted text-muted-foreground line-through"
                          : d.dueDate < today
                            ? "bg-danger-soft text-danger"
                            : "bg-accent-soft text-accent-text",
                      )}
                    >
                      <Flag
                        className={cn(
                          "size-3 shrink-0",
                          d.priority && "fill-current",
                        )}
                      />
                      <span className="truncate">{d.title}</span>
                    </button>
                  ))}
                  {visiveisEventos.map((e) => (
                    <button
                      key={e.key}
                      type="button"
                      onClick={() => onEventClick(e)}
                      title={`${minutesToTime(e.startMinute)} ${e.title}`}
                      className={cn(
                        "flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-left text-[11px]",
                        EVENT_COLOR_STYLES[e.color].card,
                      )}
                    >
                      <span className="shrink-0 tabular-nums opacity-75">
                        {minutesToTime(e.startMinute)}
                      </span>
                      <span className="truncate font-medium">{e.title}</span>
                    </button>
                  ))}
                  {resto > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpenDay(dia)}
                      className="self-start rounded-md px-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      +{resto} mais
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
