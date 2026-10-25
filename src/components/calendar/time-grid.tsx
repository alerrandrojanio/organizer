"use client";

import {
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Flag, GripVertical, ListTodo, Repeat } from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_EVENT_MINUTES,
  draggedStartMinute,
  layoutDayEvents,
  minuteFromOffset,
  SNAP_MINUTES,
  snapMinutes,
} from "@/lib/calendar-layout";
import {
  formatLongDate,
  formatTimeRange,
  isWeekend,
  localNowMinutes,
  localTodayISO,
  MINUTES_PER_DAY,
  minutesToTime,
  WEEKDAYS_SHORT,
  weekdayIndex,
} from "@/lib/dates";
import { EVENT_COLOR_STYLES } from "@/lib/event-colors";
import type { CalendarDeadline, CalendarEvent, OpenTask } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Altura de uma hora no grid (o design usa ~52px). */
export const PX_PER_HOUR = 52;
const HORAS = Array.from({ length: 24 }, (_, h) => h);
/** O grid abre rolado para as 08:00, como no design. */
const HORA_INICIAL = 8;
const MAX_PRAZOS_POR_DIA = 2;

// Linhas horizontais de cada hora, desenhadas no fundo de cada coluna.
const LINHAS_DAS_HORAS: CSSProperties = {
  backgroundImage: `repeating-linear-gradient(to bottom, var(--grid) 0, var(--grid) 1px, transparent 1px, transparent ${PX_PER_HOUR}px)`,
};

/** O que está sendo arrastado: um evento do grid ou uma tarefa do painel. */
type Arrastando =
  | { type: "event"; event: CalendarEvent }
  | { type: "task"; task: OpenTask };

type Preview = {
  /** Evento arrastado (para esmaecer o original), ou null se for tarefa. */
  key: string | null;
  date: string;
  startMinute: number;
  endMinute: number;
};

const colunaId = (dia: string) => `day-col-${dia}`;

/**
 * Grade de horários para 1 dia (visão Dia) ou 7 (visão Semana): arrastar
 * eventos, puxar a borda para mudar o término, clicar para criar e soltar
 * tarefas do painel para virar bloco de foco.
 */
export function TimeGrid({
  days,
  today,
  events,
  deadlines,
  aside,
  onSlotClick,
  onEventClick,
  onEventMove,
  onEventResize,
  onTaskDrop,
  onDeadlineClick,
}: {
  days: string[];
  today: string;
  events: CalendarEvent[];
  deadlines: CalendarDeadline[];
  /** Painel ao lado (tarefas arrastáveis), dentro do mesmo contexto de arraste. */
  aside?: ReactNode;
  onSlotClick: (date: string, startMinute: number) => void;
  onEventClick: (evento: CalendarEvent) => void;
  onEventMove: (
    evento: CalendarEvent,
    date: string,
    startMinute: number,
  ) => void;
  onEventResize: (evento: CalendarEvent, endMinute: number) => void;
  onTaskDrop: (tarefa: OpenTask, date: string, startMinute: number) => void;
  onDeadlineClick: (taskId: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [arrastando, setArrastando] = useState<Arrastando | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Depois de soltar, o navegador ainda dispara um "click" na coluna: ignoramos.
  const acabouDeArrastar = useRef(false);
  const colunas = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const temPrazos = deadlines.length > 0;

  // Id estável: o dnd-kit numera as descrições de acessibilidade com um
  // contador global, que diverge entre servidor e navegador (hidratação).
  const dndId = useId();
  const sensors = useSensors(
    // Só vira arraste depois de 5px: um clique simples abre o evento.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: HORA_INICIAL * PX_PER_HOUR - 8 });
  }, []);

  const calcularPreview = (e: DragMoveEvent | DragEndEvent): Preview | null => {
    const item = e.active.data.current as Arrastando | undefined;
    const date = e.over?.data.current?.date as string | undefined;
    if (!item || !date) return null;

    if (item.type === "event") {
      const duracao = item.event.endMinute - item.event.startMinute;
      const startMinute = draggedStartMinute(
        item.event.startMinute,
        duracao,
        e.delta.y,
        PX_PER_HOUR,
      );
      return {
        key: item.event.key,
        date,
        startMinute,
        endMinute: startMinute + duracao,
      };
    }

    // Tarefa vinda do painel: o topo do "fantasma" marca o início.
    const topo = e.active.rect.current.translated?.top;
    const coluna = document.getElementById(colunaId(date));
    if (topo === undefined || !coluna) return null;
    const inicio = Math.min(
      minuteFromOffset(topo - coluna.getBoundingClientRect().top, PX_PER_HOUR),
      MINUTES_PER_DAY - DEFAULT_EVENT_MINUTES,
    );
    return {
      key: null,
      date,
      startMinute: inicio,
      endMinute: inicio + DEFAULT_EVENT_MINUTES,
    };
  };

  const aoComecar = (e: DragStartEvent) => {
    setArrastando((e.active.data.current as Arrastando) ?? null);
  };

  const aoSoltar = (e: DragEndEvent) => {
    const destino = calcularPreview(e);
    const item = arrastando;
    setPreview(null);
    setArrastando(null);
    acabouDeArrastar.current = true;
    setTimeout(() => {
      acabouDeArrastar.current = false;
    }, 0);
    if (!destino || !item) return;

    if (item.type === "task") {
      onTaskDrop(item.task, destino.date, destino.startMinute);
      return;
    }
    if (
      destino.date === item.event.date &&
      destino.startMinute === item.event.startMinute
    ) {
      return;
    }
    onEventMove(item.event, destino.date, destino.startMinute);
  };

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      onDragStart={aoComecar}
      onDragMove={(e) => setPreview(calcularPreview(e))}
      onDragEnd={aoSoltar}
      onDragCancel={() => {
        setPreview(null);
        setArrastando(null);
      }}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Para mover, pressione espaço, use as setas e pressione espaço de novo para soltar. Esc cancela.",
        },
        announcements: {
          onDragStart: () => "Movendo.",
          onDragOver: ({ over }) =>
            over?.data.current?.date
              ? `Sobre ${formatLongDate(over.data.current.date)}.`
              : "Fora do grid.",
          onDragEnd: ({ over }) =>
            over?.data.current?.date
              ? `Solto em ${formatLongDate(over.data.current.date)}.`
              : "Movimento cancelado.",
          onDragCancel: () => "Movimento cancelado.",
        },
      }}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1 overflow-hidden rounded-3xl border border-border-strong/70 bg-surface">
          <div className="overflow-x-auto pb-1">
            <div className={cn(days.length > 1 && "min-w-190")}>
              {/* Cabeçalho com os dias */}
              <div
                className="grid border-b border-border-strong/70 px-3"
                style={{ gridTemplateColumns: colunas }}
              >
                <span />
                {days.map((iso) => {
                  const ehHoje = iso === today;
                  return (
                    <div
                      key={iso}
                      className="flex flex-col items-center gap-0.5 py-3"
                      title={formatLongDate(iso)}
                    >
                      <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                        {WEEKDAYS_SHORT[weekdayIndex(iso)]}
                      </span>
                      <span
                        className={cn(
                          "grid size-8 place-items-center rounded-full text-lg font-semibold tabular-nums",
                          ehHoje && "bg-accent text-accent-foreground",
                        )}
                      >
                        {Number(iso.slice(8))}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Prazos de tarefas do quadro (linha "dia inteiro") */}
              {temPrazos ? (
                <div
                  className="grid border-b border-border-strong/70 px-3 py-1.5"
                  style={{ gridTemplateColumns: colunas }}
                >
                  <span className="self-center text-[10px] font-medium text-muted-foreground">
                    Prazos
                  </span>
                  {days.map((iso) => (
                    <DeadlineCell
                      key={iso}
                      deadlines={deadlines.filter((d) => d.dueDate === iso)}
                      today={today}
                      onClick={onDeadlineClick}
                    />
                  ))}
                </div>
              ) : null}

              {/* Corpo rolável com as 24 horas */}
              <div
                ref={scrollRef}
                className={cn(
                  "overflow-y-auto px-3",
                  temPrazos
                    ? "max-h-[max(24rem,calc(100dvh-19rem))]"
                    : "max-h-[max(26rem,calc(100dvh-17rem))]",
                )}
              >
                <div
                  className="relative grid"
                  style={{
                    height: 24 * PX_PER_HOUR,
                    gridTemplateColumns: colunas,
                  }}
                >
                  <div className="relative">
                    {HORAS.map((h) => (
                      <span
                        key={h}
                        className="absolute left-0 text-[11px] text-muted-foreground tabular-nums"
                        style={{ top: h === 0 ? 2 : h * PX_PER_HOUR - 7 }}
                      >
                        {minutesToTime(h * 60)}
                      </span>
                    ))}
                  </div>

                  {days.map((iso) => (
                    <DayColumn
                      key={iso}
                      date={iso}
                      weekend={isWeekend(iso)}
                      events={events.filter((e) => e.date === iso)}
                      draggingKey={preview?.key ?? null}
                      preview={preview?.date === iso ? preview : null}
                      onSlotClick={(minuto) => {
                        if (!acabouDeArrastar.current) onSlotClick(iso, minuto);
                      }}
                      onEventClick={onEventClick}
                      onEventResize={onEventResize}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        {aside}
      </div>

      {/* Tarefa arrastada do painel: um cartão segue o ponteiro. */}
      <DragOverlay dropAnimation={null}>
        {arrastando?.type === "task" ? (
          <div className="w-48 rounded-xl border border-accent/40 bg-accent-soft px-3 py-2 text-xs font-semibold text-foreground shadow-xl">
            {arrastando.task.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function DeadlineCell({
  deadlines,
  today,
  onClick,
}: {
  deadlines: CalendarDeadline[];
  today: string;
  onClick: (taskId: string) => void;
}) {
  const visiveis = deadlines.slice(0, MAX_PRAZOS_POR_DIA);
  const resto = deadlines.length - visiveis.length;
  return (
    <div className="flex min-w-0 flex-col gap-1 px-1">
      {visiveis.map((d) => {
        const atrasada = !d.done && d.dueDate < today;
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onClick(d.id)}
            title={`Prazo: ${d.title}${d.done ? " (concluída)" : ""}`}
            className={cn(
              "flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium",
              d.done
                ? "bg-surface-muted text-muted-foreground line-through"
                : atrasada
                  ? "bg-danger-soft text-danger"
                  : "bg-accent-soft text-accent-text",
            )}
          >
            <Flag
              className={cn("size-3 shrink-0", d.priority && "fill-current")}
            />
            <span className="truncate">{d.title}</span>
          </button>
        );
      })}
      {resto > 0 ? (
        <span className="px-1.5 text-[10px] text-muted-foreground">
          +{resto} {resto === 1 ? "prazo" : "prazos"}
        </span>
      ) : null}
    </div>
  );
}

function DayColumn({
  date,
  weekend,
  events,
  draggingKey,
  preview,
  onSlotClick,
  onEventClick,
  onEventResize,
}: {
  date: string;
  weekend: boolean;
  events: CalendarEvent[];
  draggingKey: string | null;
  preview: Preview | null;
  onSlotClick: (minuto: number) => void;
  onEventClick: (evento: CalendarEvent) => void;
  onEventResize: (evento: CalendarEvent, endMinute: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${date}`,
    data: { date },
  });

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: atalho de mouse; pelo teclado há o botão "Novo evento".
    // biome-ignore lint/a11y/noStaticElementInteractions: idem.
    <div
      ref={setNodeRef}
      id={colunaId(date)}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        onSlotClick(minuteFromOffset(e.clientY - r.top, PX_PER_HOUR));
      }}
      title="Clique para criar um evento"
      className={cn(
        "relative cursor-cell border-l border-border-strong/40",
        weekend && "bg-weekend",
        isOver && "bg-accent-soft/40",
      )}
      style={LINHAS_DAS_HORAS}
    >
      <NowLine date={date} />

      {layoutDayEvents(
        events.map((e) => ({ ...e, id: e.key, seriesId: e.id })),
      ).map((evento) => {
        const original = events.find((e) => e.key === evento.id);
        if (!original) return null;
        return (
          <EventCard
            key={evento.id}
            event={original}
            lane={evento.lane}
            lanes={evento.lanes}
            dragging={evento.id === draggingKey}
            onClick={() => onEventClick(original)}
            onResize={(fim) => onEventResize(original, fim)}
          />
        );
      })}

      {preview ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-1 z-20 rounded-xl border-2 border-dashed border-accent bg-accent-soft/70 px-2 py-1 text-xs font-medium text-accent-text"
          style={{
            top: (preview.startMinute / 60) * PX_PER_HOUR + 1,
            height: Math.max(
              ((preview.endMinute - preview.startMinute) / 60) * PX_PER_HOUR -
                2,
              20,
            ),
          }}
        >
          {formatTimeRange(preview.startMinute, preview.endMinute)}
        </div>
      ) : null}
    </div>
  );
}

function EventCard({
  event,
  lane,
  lanes,
  dragging,
  onClick,
  onResize,
}: {
  event: CalendarEvent;
  lane: number;
  lanes: number;
  dragging: boolean;
  onClick: () => void;
  onResize: (endMinute: number) => void;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: `event:${event.key}`,
    data: { type: "event", event } satisfies Arrastando,
  });
  // Término enquanto a borda de baixo está sendo puxada.
  const [fimPuxado, setFimPuxado] = useState<number | null>(null);
  const puxando = useRef<{ y: number } | null>(null);
  // O clique que encerra o puxão não pode abrir o modal.
  const acabouDePuxar = useRef(false);

  const fim = fimPuxado ?? event.endMinute;
  const duracao = fim - event.startMinute;
  const altura = Math.max((duracao / 60) * PX_PER_HOUR - 3, 22);
  const compacto = altura < 44;
  const largura = 100 / lanes;
  const horario = formatTimeRange(event.startMinute, fim);

  const calcularFim = (clientY: number) => {
    if (!puxando.current) return event.endMinute;
    const delta = snapMinutes(
      ((clientY - puxando.current.y) / PX_PER_HOUR) * 60,
    );
    return Math.min(
      Math.max(event.endMinute + delta, event.startMinute + SNAP_MINUTES),
      MINUTES_PER_DAY,
    );
  };

  const iniciarPuxao = (e: ReactPointerEvent<HTMLSpanElement>) => {
    // Não deixa o dnd-kit tratar como arraste do evento inteiro.
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    puxando.current = { y: e.clientY };
    setFimPuxado(event.endMinute);
  };

  const terminarPuxao = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (!puxando.current) return;
    const novoFim = calcularFim(e.clientY);
    puxando.current = null;
    setFimPuxado(null);
    acabouDePuxar.current = true;
    setTimeout(() => {
      acabouDePuxar.current = false;
    }, 0);
    if (novoFim !== event.endMinute) onResize(novoFim);
  };

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={() => {
        if (!acabouDePuxar.current) onClick();
      }}
      {...attributes}
      {...listeners}
      aria-label={`${event.title}, ${horario}${event.recurrence ? ", repete" : ""}. Clique para editar ou arraste para mover.`}
      title={`${event.title}\n${horario}`}
      className={cn(
        "group absolute z-10 flex min-w-0 cursor-grab touch-none flex-col overflow-hidden rounded-xl border px-2.5 text-left shadow-sm transition-[opacity,box-shadow] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent active:cursor-grabbing",
        compacto ? "justify-center py-0.5" : "py-2",
        EVENT_COLOR_STYLES[event.color].card,
        dragging && "opacity-40",
        fimPuxado !== null && "z-30 shadow-lg",
      )}
      style={{
        top: (event.startMinute / 60) * PX_PER_HOUR + 1.5,
        height: altura,
        left: `calc(${lane * largura}% + 4px)`,
        width: `calc(${largura}% - 8px)`,
      }}
    >
      <span className="flex min-w-0 items-start gap-1">
        <span
          className={cn(
            "min-w-0 flex-1 text-[13px] leading-tight font-semibold",
            compacto ? "truncate" : "line-clamp-2",
          )}
        >
          {event.title}
        </span>
        {event.taskId ? (
          <ListTodo
            aria-hidden
            className="mt-px size-3.5 shrink-0 opacity-70"
          />
        ) : null}
        {event.recurrence ? (
          <Repeat aria-hidden className="mt-px size-3.5 shrink-0 opacity-70" />
        ) : null}
        <GripVertical
          aria-hidden
          className="mt-px size-3.5 shrink-0 opacity-50 transition-opacity group-hover:opacity-90"
        />
      </span>
      {!compacto ? (
        <span className="mt-1 truncate text-xs tabular-nums opacity-80">
          {horario}
        </span>
      ) : null}

      {/* Borda de baixo: puxe para mudar o término. */}
      <span
        aria-hidden
        onPointerDown={iniciarPuxao}
        onPointerMove={(e) => {
          if (puxando.current) setFimPuxado(calcularFim(e.clientY));
        }}
        onPointerUp={terminarPuxao}
        onPointerCancel={() => {
          puxando.current = null;
          setFimPuxado(null);
        }}
        title="Arraste para mudar o término"
        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 transition-opacity group-hover:opacity-100"
      >
        <span className="mx-auto mt-0.5 block h-1 w-6 rounded-full bg-current opacity-40" />
      </span>
    </button>
  );
}

/**
 * Linha do horário atual, só na coluna que é hoje no relógio do navegador.
 * Calculada depois de montar (o servidor não sabe o fuso do usuário).
 */
function NowLine({ date }: { date: string }) {
  const [minuto, setMinuto] = useState<number | null>(null);

  useEffect(() => {
    const atualizar = () =>
      setMinuto(localTodayISO() === date ? localNowMinutes() : null);
    atualizar();
    const id = setInterval(atualizar, 60_000);
    return () => clearInterval(id);
  }, [date]);

  if (minuto === null) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
      style={{ top: (minuto / 60) * PX_PER_HOUR }}
    >
      <span className="-ml-1 size-2 rounded-full bg-mic" />
      <span className="h-px flex-1 bg-mic" />
    </div>
  );
}

/** Tarefa do painel lateral, arrastável para a grade. */
export function DraggableTask({ task }: { task: OpenTask }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `task:${task.id}`,
    data: { type: "task", task } satisfies Arrastando,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      aria-label={`Tarefa ${task.title}. Arraste para um horário para reservar um bloco de foco.`}
      className={cn(
        "flex w-full min-w-0 cursor-grab touch-none flex-col gap-0.5 rounded-xl border px-3 py-2 text-left shadow-sm transition hover:shadow-md active:cursor-grabbing",
        task.priority
          ? "border-accent/35 border-l-4 border-l-accent bg-accent-soft"
          : "border-border bg-surface",
        isDragging && "opacity-40",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {task.priority ? (
          <Flag className="size-3 shrink-0 fill-accent text-accent" />
        ) : null}
        <span className="truncate text-xs font-semibold" title={task.title}>
          {task.title}
        </span>
      </span>
      <span className="truncate text-[11px] text-muted-foreground">
        {task.columnTitle}
        {task.dueDate
          ? ` · prazo ${task.dueDate.slice(8)}/${task.dueDate.slice(5, 7)}`
          : ""}
      </span>
    </button>
  );
}
