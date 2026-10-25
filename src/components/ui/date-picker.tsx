"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  addDaysISO,
  formatLongDate,
  localTodayISO,
  MONTHS_LONG,
  startOfWeekISO,
  WEEKDAYS_SHORT,
} from "@/lib/dates";
import { cn } from "@/lib/utils";
import { inputClasses } from "./field";

const ALTURA_ESTIMADA = 330;

function deslocarMes(mes: string, delta: number): string {
  const [ano, m] = mes.split("-").map(Number);
  const total = ano * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/**
 * Seletor de data do app (valor "yyyy-MM-dd"). O calendário abre num popover
 * nativo, na camada superior: funciona dentro de modais sem ser cortado.
 */
export function DatePicker({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  invalid?: boolean;
}) {
  const popoverId = useId();
  const botaoRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [mes, setMes] = useState(value.slice(0, 7));

  // Posiciona o popover logo abaixo do botão (ou acima, se não couber).
  useEffect(() => {
    const popover = popoverRef.current;
    if (!popover) return;
    const aoAbrir = (e: Event) => {
      if ((e as ToggleEvent).newState !== "open" || !botaoRef.current) return;
      const r = botaoRef.current.getBoundingClientRect();
      const cabeAbaixo = r.bottom + ALTURA_ESTIMADA + 8 < window.innerHeight;
      popover.style.top = `${cabeAbaixo ? r.bottom + 6 : Math.max(8, r.top - ALTURA_ESTIMADA - 6)}px`;
      popover.style.left = `${Math.min(r.left, window.innerWidth - 296)}px`;
      setMes(value.slice(0, 7));
    };
    popover.addEventListener("beforetoggle", aoAbrir);
    return () => popover.removeEventListener("beforetoggle", aoAbrir);
  }, [value]);

  const [ano, mesNum] = mes.split("-").map(Number);
  const primeiro = `${mes}-01`;
  const inicioGrade = startOfWeekISO(primeiro);
  const dias = Array.from({ length: 42 }, (_, i) => addDaysISO(inicioGrade, i));
  const hoje = localTodayISO();

  const escolher = (iso: string) => {
    onChange(iso);
    popoverRef.current?.hidePopover();
    botaoRef.current?.focus();
  };

  return (
    <>
      <button
        ref={botaoRef}
        id={id}
        type="button"
        popoverTarget={popoverId}
        aria-invalid={invalid || undefined}
        className={cn(inputClasses, "flex items-center gap-2 text-left")}
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{formatLongDate(value)}</span>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        role="dialog"
        aria-label="Escolher data"
        className="fixed m-0 w-72 rounded-2xl border border-border bg-surface p-3 text-foreground shadow-2xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMes(deslocarMes(mes, -1))}
            aria-label="Mês anterior"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-semibold capitalize">
            {MONTHS_LONG[mesNum - 1]} de {ano}
          </span>
          <button
            type="button"
            onClick={() => setMes(deslocarMes(mes, 1))}
            aria-label="Próximo mês"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS_SHORT.map((d) => (
            <span
              key={d}
              className="py-1 text-[10px] font-medium text-muted-foreground"
            >
              {d}
            </span>
          ))}
          {dias.map((iso) => {
            const doMes = iso.startsWith(mes);
            const selecionado = iso === value;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => escolher(iso)}
                aria-label={formatLongDate(iso)}
                aria-pressed={selecionado}
                className={cn(
                  "grid h-8 place-items-center rounded-lg text-sm tabular-nums hover:bg-surface-muted",
                  !doMes && "text-muted-foreground/60",
                  iso === hoje &&
                    !selecionado &&
                    "font-semibold text-accent-text",
                  selecionado &&
                    "bg-accent text-accent-foreground hover:bg-accent",
                )}
              >
                {Number(iso.slice(8))}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => escolher(hoje)}
            className="rounded-lg px-2 py-1 text-xs font-medium text-accent-text hover:bg-accent-soft"
          >
            Hoje
          </button>
        </div>
      </div>
    </>
  );
}
