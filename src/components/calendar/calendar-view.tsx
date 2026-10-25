"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell/page-header";
import { buttonClasses } from "@/components/ui/button";
import { useServerState } from "@/hooks/use-server-state";
import { DEFAULT_EVENT_MINUTES, defaultEndMinute } from "@/lib/calendar-layout";
import {
  CALENDAR_VIEW_LABELS,
  CALENDAR_VIEWS,
  type CalendarViewName,
  calendarHref,
  calendarTitle,
  isTodayVisible,
  stepDate,
} from "@/lib/calendar-views";
import {
  formatLongDate,
  localNowMinutes,
  localTodayISO,
  MINUTES_PER_DAY,
} from "@/lib/dates";
import { ROUTES } from "@/lib/routes";
import type { CalendarDeadline, CalendarEvent, OpenTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { VoiceEventSuggestion } from "@/lib/voice-event-parser";
import {
  createEvent,
  deleteEvent,
  moveEvent,
  resizeEvent,
} from "@/server/actions/events";
import { EventDialog, type EventDialogState } from "./event-dialog";
import { MonthGrid } from "./month-grid";
import { ReminderToggle } from "./reminder-toggle";
import { TasksPanel } from "./tasks-panel";
import { TimeGrid } from "./time-grid";
import { VoiceCapture } from "./voice-capture";
import { VoiceSavedDialog, type VoiceSaveState } from "./voice-saved-dialog";

const botaoIcone = buttonClasses({
  variant: "outline",
  size: "icon",
  className: "size-10",
});

export function CalendarView({
  view,
  date,
  today,
  days,
  events: doServidor,
  deadlines,
  openTasks,
}: {
  view: CalendarViewName;
  date: string;
  today: string;
  days: string[];
  events: CalendarEvent[];
  deadlines: CalendarDeadline[];
  openTasks: OpenTask[];
}) {
  const router = useRouter();
  const [eventos, setEventos] = useServerState(doServidor);
  const [dialog, setDialog] = useState<EventDialogState | null>(null);
  const [vozSalva, setVozSalva] = useState<VoiceSaveState | null>(null);
  const hojeVisivel = isTodayVisible(view, date, today);
  const visivel = (dia: string) =>
    view === "month"
      ? dia.slice(0, 7) === date.slice(0, 7)
      : days.includes(dia);

  /** Falhou no servidor: avisa e volta ao que o banco tem. */
  const desfazer = (erro: string) => {
    toast.error(erro);
    setEventos(doServidor);
  };

  const criarEm = (dia: string, inicio: number) =>
    setDialog({
      mode: "create",
      defaults: {
        title: "",
        date: dia,
        startMinute: inicio,
        endMinute: defaultEndMinute(inicio),
      },
    });

  const novoEvento = () => {
    const hoje = localTodayISO();
    const dia = visivel(hoje)
      ? hoje
      : view === "month"
        ? `${date.slice(0, 7)}-01`
        : days[0];
    criarEm(
      dia,
      Math.min(
        (Math.floor(localNowMinutes() / 60) + 1) * 60,
        MINUTES_PER_DAY - 60,
      ),
    );
  };

  const mover = async (
    evento: CalendarEvent,
    dia: string,
    startMinute: number,
  ) => {
    const endMinute = startMinute + evento.endMinute - evento.startMinute;
    // Otimista: o card já aparece no novo lugar enquanto o banco é atualizado.
    // Numa série, só esta ocorrência sai do lugar.
    setEventos((atual) =>
      atual.map((e) =>
        e.key === evento.key
          ? {
              ...e,
              key: `movido:${e.key}`,
              date: dia,
              startMinute,
              endMinute,
              recurrence: null,
            }
          : e,
      ),
    );
    const r = await moveEvent({
      id: evento.id,
      date: dia,
      startMinute,
      occurrenceDate: evento.recurrence ? evento.date : undefined,
    });
    if (!r.ok) desfazer(r.error);
  };

  const redimensionar = async (evento: CalendarEvent, endMinute: number) => {
    setEventos((atual) =>
      atual.map((e) => (e.id === evento.id ? { ...e, endMinute } : e)),
    );
    const r = await resizeEvent({ id: evento.id, endMinute });
    if (!r.ok) desfazer(r.error);
    else if (evento.recurrence) toast.info("Novo término aplicado à série.");
  };

  /** Time-blocking: tarefa solta na grade vira 1 hora de foco nela. */
  const reservarFoco = async (
    tarefa: OpenTask,
    dia: string,
    startMinute: number,
  ) => {
    const r = await createEvent({
      title: tarefa.title.slice(0, 120),
      date: dia,
      startMinute,
      endMinute: Math.min(startMinute + DEFAULT_EVENT_MINUTES, MINUTES_PER_DAY),
      color: "GREEN",
      taskId: tarefa.id,
    });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(`Bloco de foco reservado: ${formatLongDate(dia)}.`);
  };

  /** Evento criado fora do que está na tela: oferece ir até ele. */
  const aoCriar = (evento: CalendarEvent) => {
    if (visivel(evento.date)) {
      toast.success("Evento criado.");
      return;
    }
    toast.success(`Evento criado para ${formatLongDate(evento.date)}.`, {
      action: {
        label: "Ver",
        onClick: () => router.push(calendarHref(view, evento.date)),
      },
    });
  };

  /**
   * Voz salva direto, sem formulário: a confirmação mostra onde o evento
   * ficou. Se o banco recusar (ex.: título longo demais), abre o formulário
   * já preenchido para corrigir.
   */
  const salvarPorVoz = async (s: VoiceEventSuggestion, transcript: string) => {
    const dados = {
      title: s.title.slice(0, 120),
      date: s.date,
      startMinute: s.startMinute,
      endMinute: s.endMinute,
    };
    setVozSalva({ status: "saving", ...dados });
    const r = await createEvent(dados);
    if (!r.ok) {
      setVozSalva(null);
      toast.error(r.error);
      setDialog({
        mode: "create",
        defaults: dados,
        voice: { transcript, detected: s.detected },
      });
      return;
    }
    setVozSalva({ status: "saved", ...r.data });
    // Caiu fora do que está na tela: leva até lá para o evento aparecer.
    if (!visivel(r.data.date)) router.push(calendarHref(view, r.data.date));
  };

  const fecharVozSalva = useCallback(() => setVozSalva(null), []);

  const desfazerVoz = async (id: string) => {
    setVozSalva(null);
    const r = await deleteEvent({ id });
    if (r.ok) toast.success("Evento desfeito.");
    else toast.error(r.error);
  };

  const abrirTarefa = (taskId: string) =>
    router.push(`${ROUTES.work}?task=${taskId}`);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        label="Agenda"
        title={calendarTitle(view, date)}
        actions={
          <>
            <button
              type="button"
              onClick={novoEvento}
              aria-label="Novo evento"
              title="Novo evento"
              className={botaoIcone}
            >
              <Plus className="size-4" />
            </button>
            <ReminderToggle />
            <Link
              href={calendarHref(view, stepDate(view, date, -1))}
              aria-label="Anterior"
              className={botaoIcone}
            >
              <ChevronLeft className="size-4" />
            </Link>
            <nav
              aria-label="Visualização"
              className="flex rounded-xl bg-accent-soft p-1"
            >
              {CALENDAR_VIEWS.map((v) => (
                <Link
                  key={v}
                  href={calendarHref(v, date)}
                  aria-current={v === view ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium transition-colors",
                    v === view
                      ? "bg-surface text-foreground shadow-sm"
                      : "text-foreground/70 hover:text-foreground",
                  )}
                >
                  {CALENDAR_VIEW_LABELS[v]}
                </Link>
              ))}
            </nav>
            <Link
              href={calendarHref(view, stepDate(view, date, 1))}
              aria-label="Próximo"
              className={botaoIcone}
            >
              <ChevronRight className="size-4" />
            </Link>
            {!hojeVisivel ? (
              <Link
                href={calendarHref(view, today)}
                className={buttonClasses({
                  variant: "outline",
                  className: "h-10",
                })}
              >
                Hoje
              </Link>
            ) : null}
          </>
        }
      />

      <div className="relative">
        {view === "month" ? (
          <MonthGrid
            days={days}
            month={date.slice(0, 7)}
            today={today}
            events={eventos}
            deadlines={deadlines}
            onOpenDay={(dia) => router.push(calendarHref("day", dia))}
            onCreateOnDay={(dia) => criarEm(dia, 9 * 60)}
            onEventClick={(event) => setDialog({ mode: "edit", event })}
            onDeadlineClick={abrirTarefa}
          />
        ) : (
          <TimeGrid
            days={days}
            today={today}
            events={eventos}
            deadlines={deadlines}
            aside={<TasksPanel tasks={openTasks} />}
            onSlotClick={criarEm}
            onEventClick={(event) => setDialog({ mode: "edit", event })}
            onEventMove={mover}
            onEventResize={redimensionar}
            onTaskDrop={reservarFoco}
            onDeadlineClick={abrirTarefa}
          />
        )}
        <VoiceCapture onResult={salvarPorVoz} />
      </div>

      <p className="text-xs text-muted-foreground">
        {view === "month"
          ? "Clique num dia para abri-lo, no espaço vazio para criar um evento, ou use o microfone para ditar."
          : "Clique num horário vazio para criar, arraste um evento para mudar dia e horário, puxe a borda de baixo para mudar o término, ou use o microfone para ditar."}
      </p>

      <EventDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onCreated={aoCriar}
      />
      <VoiceSavedDialog
        state={vozSalva}
        onClose={fecharVozSalva}
        onUndo={desfazerVoz}
      />
    </div>
  );
}
