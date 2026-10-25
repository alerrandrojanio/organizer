"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Lightbulb, ListTodo, Mic, Repeat, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, inputClasses, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { TimeSelect } from "@/components/ui/time-select";
import { SNAP_MINUTES } from "@/lib/calendar-layout";
import { addDaysISO, formatLongDate, MINUTES_PER_DAY } from "@/lib/dates";
import { EVENT_COLOR_STYLES, EVENT_COLORS } from "@/lib/event-colors";
import { RECURRENCE_LABELS, RECURRENCES } from "@/lib/recurrence";
import { ROUTES } from "@/lib/routes";
import { type EventData, type EventInput, eventSchema } from "@/lib/schemas";
import type { CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createEvent, deleteEvent, updateEvent } from "@/server/actions/events";

export type EventDialogState =
  | {
      mode: "create";
      defaults: EventInput;
      /** Quando veio da entrada de voz: o que foi dito e o que foi reconhecido. */
      voice?: {
        transcript: string;
        detected: { date: boolean; time: boolean; duration: boolean };
      };
      /** Título da ideia, quando o evento vem de "Agendar" na tela de Ideias. */
      fromIdea?: string;
      /** Título da tarefa, quando é um bloco de foco para ela. */
      fromTask?: string;
    }
  | { mode: "edit"; event: CalendarEvent };

/** Modal tradicional de criar/editar evento (também usado por voz e por Ideias). */
export function EventDialog({
  state,
  onClose,
  onCreated,
}: {
  state: EventDialogState | null;
  onClose: () => void;
  onCreated?: (evento: CalendarEvent) => void;
}) {
  const titulo =
    state?.mode === "edit"
      ? "Editar evento"
      : state?.voice
        ? "Novo evento por voz"
        : "Novo evento";

  return (
    <Modal open={state !== null} onClose={onClose} title={titulo} size="md">
      {state ? (
        <EventForm
          // Um formulário novo a cada abertura, com os valores daquela abertura.
          key={
            state.mode === "edit"
              ? state.event.key
              : JSON.stringify(state.defaults)
          }
          state={state}
          onClose={onClose}
          onCreated={onCreated}
        />
      ) : null}
    </Modal>
  );
}

function EventForm({
  state,
  onClose,
  onCreated,
}: {
  state: EventDialogState;
  onClose: () => void;
  onCreated?: (evento: CalendarEvent) => void;
}) {
  const [pendente, startTransition] = useTransition();
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const serie = state.mode === "edit" && state.event.recurrence !== null;

  // Numa série, o formulário edita a série inteira: começa no primeiro dia dela.
  const defaults: EventInput =
    state.mode === "edit"
      ? {
          title: state.event.title,
          description: state.event.description ?? "",
          date: serie ? state.event.seriesStart : state.event.date,
          startMinute: state.event.startMinute,
          endMinute: state.event.endMinute,
          color: state.event.color,
          recurrence: state.event.recurrence,
          recurrenceUntil: state.event.recurrenceUntil,
        }
      : {
          color: "NEUTRAL",
          description: "",
          recurrence: null,
          recurrenceUntil: null,
          ...state.defaults,
        };

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EventInput, unknown, EventData>({
    resolver: zodResolver(eventSchema),
    defaultValues: defaults,
  });
  const repeticao = watch("recurrence");

  const salvar = handleSubmit((dados) => {
    startTransition(async () => {
      if (state.mode === "edit") {
        const r = await updateEvent(state.event.id, dados);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        toast.success("Evento atualizado.");
        onClose();
        return;
      }
      const r = await createEvent(dados);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      onClose();
      if (onCreated) onCreated(r.data);
      else toast.success("Evento criado.");
    });
  });

  const excluir = (escopo: "occurrence" | "series") => {
    if (state.mode !== "edit") return;
    startTransition(async () => {
      const r = await deleteEvent({
        id: state.event.id,
        scope: escopo,
        occurrenceDate: state.event.date,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setConfirmarExclusao(false);
      toast.success(
        escopo === "occurrence"
          ? "Evento removido deste dia."
          : serie
            ? "Série excluída."
            : "Evento excluído.",
      );
      onClose();
    });
  };

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
      {state.mode === "create" && state.voice ? (
        <div className="flex gap-3 rounded-xl border border-border bg-surface-muted p-3 text-sm">
          <Mic className="mt-0.5 size-4 shrink-0 text-mic" />
          <div className="min-w-0">
            <p className="wrap-break-word">“{state.voice.transcript}”</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {resumoDaVoz(state.voice.detected)} Confira antes de salvar.
            </p>
          </div>
        </div>
      ) : null}

      {state.mode === "create" && state.fromIdea ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Lightbulb className="size-3.5 shrink-0 text-accent-text" />
          <span className="min-w-0 truncate" title={state.fromIdea}>
            Agendando a ideia “{state.fromIdea}”
          </span>
        </p>
      ) : null}

      {state.mode === "create" && state.fromTask ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ListTodo className="size-3.5 shrink-0 text-accent-text" />
          <span className="min-w-0 truncate" title={state.fromTask}>
            Bloco de foco para a tarefa “{state.fromTask}”
          </span>
        </p>
      ) : null}

      {serie ? (
        <p className="flex items-start gap-2 rounded-xl bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
          <Repeat className="mt-0.5 size-3.5 shrink-0" />
          As alterações valem para toda a série. Para mudar só este dia, arraste
          o evento na agenda.
        </p>
      ) : null}

      <Field label="Título" htmlFor="event-title" error={errors.title?.message}>
        <Input
          id="event-title"
          autoFocus
          placeholder="Ex.: Planejamento semanal"
          aria-invalid={errors.title ? true : undefined}
          {...register("title")}
        />
      </Field>

      <Field
        label={serie ? "Primeiro dia da série" : "Dia"}
        htmlFor="event-date"
        error={errors.date?.message}
      >
        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <DatePicker
              id="event-date"
              value={field.value}
              onChange={field.onChange}
              invalid={!!errors.date}
            />
          )}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Início"
          htmlFor="event-start"
          error={errors.startMinute?.message}
        >
          <Controller
            control={control}
            name="startMinute"
            render={({ field }) => (
              <TimeSelect
                id="event-start"
                value={field.value}
                onChange={(inicio) => {
                  // Mudar o início arrasta o término junto (mantém a duração).
                  const duracao = getValues("endMinute") - field.value;
                  field.onChange(inicio);
                  setValue(
                    "endMinute",
                    Math.min(
                      inicio + Math.max(duracao, SNAP_MINUTES),
                      MINUTES_PER_DAY,
                    ),
                    { shouldValidate: true },
                  );
                }}
              />
            )}
          />
        </Field>
        <Field
          label="Término"
          htmlFor="event-end"
          error={errors.endMinute?.message}
        >
          <Controller
            control={control}
            name="endMinute"
            render={({ field }) => (
              <TimeSelect
                id="event-end"
                value={field.value}
                onChange={field.onChange}
                min={SNAP_MINUTES}
                max={MINUTES_PER_DAY}
                invalid={!!errors.endMinute}
              />
            )}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Repetir"
          htmlFor="event-recurrence"
          error={errors.recurrence?.message}
        >
          <Controller
            control={control}
            name="recurrence"
            render={({ field }) => (
              <select
                id="event-recurrence"
                value={field.value ?? ""}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === ""
                      ? null
                      : (e.target.value as (typeof RECURRENCES)[number]),
                  )
                }
                className={cn(inputClasses, "appearance-none")}
              >
                <option value="">Não se repete</option>
                {RECURRENCES.map((r) => (
                  <option key={r} value={r}>
                    {RECURRENCE_LABELS[r]}
                  </option>
                ))}
              </select>
            )}
          />
        </Field>
        {repeticao ? (
          <Field
            label="Até (opcional)"
            htmlFor="event-until"
            error={errors.recurrenceUntil?.message}
          >
            <Controller
              control={control}
              name="recurrenceUntil"
              render={({ field }) =>
                field.value ? (
                  <div className="flex min-w-0 gap-2">
                    <div className="min-w-0 flex-1">
                      <DatePicker
                        id="event-until"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={!!errors.recurrenceUntil}
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      onClick={() => field.onChange(null)}
                      aria-label="Repetir sem data de fim"
                      title="Sem data de fim"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    id="event-until"
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() =>
                      field.onChange(addDaysISO(getValues("date"), 28))
                    }
                  >
                    Sem fim · definir data
                  </Button>
                )
              }
            />
          </Field>
        ) : null}
      </div>

      <Controller
        control={control}
        name="color"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
              Cor
            </legend>
            <div className="flex flex-wrap gap-2">
              {EVENT_COLORS.map((cor) => (
                <button
                  key={cor}
                  type="button"
                  onClick={() => field.onChange(cor)}
                  aria-label={EVENT_COLOR_STYLES[cor].label}
                  aria-pressed={field.value === cor}
                  title={EVENT_COLOR_STYLES[cor].label}
                  className={cn(
                    "size-8 rounded-full border-2 transition",
                    EVENT_COLOR_STYLES[cor].swatch,
                    field.value === cor &&
                      "ring-2 ring-accent ring-offset-2 ring-offset-surface",
                  )}
                />
              ))}
            </div>
          </fieldset>
        )}
      />

      <Field
        label="Descrição (opcional)"
        htmlFor="event-description"
        error={errors.description?.message}
      >
        <Textarea
          id="event-description"
          rows={3}
          placeholder="Pauta, local, link da chamada…"
          {...register("description")}
        />
      </Field>

      {state.mode === "edit" && state.event.taskId ? (
        <Link
          href={`${ROUTES.work}?task=${state.event.taskId}`}
          className="flex items-center gap-2 text-sm font-medium text-accent-text hover:underline"
        >
          <ListTodo className="size-4" />
          Abrir a tarefa deste bloco de foco
        </Link>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {state.mode === "edit" ? (
          <Button
            variant="danger-ghost"
            onClick={() => setConfirmarExclusao(true)}
            disabled={pendente}
          >
            <Trash2 className="size-4" />
            Excluir
          </Button>
        ) : null}
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pendente}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pendente}>
            {pendente ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </div>

      {state.mode === "edit" && !serie ? (
        <ConfirmDialog
          open={confirmarExclusao}
          title="Excluir evento?"
          description={`“${state.event.title}” será removido da agenda. Não dá para desfazer.`}
          pending={pendente}
          onConfirm={() => excluir("series")}
          onClose={() => setConfirmarExclusao(false)}
        />
      ) : null}
      {state.mode === "edit" && serie ? (
        <Modal
          open={confirmarExclusao}
          onClose={() => setConfirmarExclusao(false)}
          title="Excluir evento que se repete"
          size="sm"
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmarExclusao(false)}
                disabled={pendente}
              >
                Cancelar
              </Button>
              <Button
                variant="outline"
                onClick={() => excluir("occurrence")}
                disabled={pendente}
              >
                Só este dia
              </Button>
              <Button
                variant="danger"
                onClick={() => excluir("series")}
                disabled={pendente}
              >
                Toda a série
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted-foreground">
            “{state.event.title}” se repete. Remover só{" "}
            {formatLongDate(state.event.date)} ou excluir a série inteira? Não
            dá para desfazer.
          </p>
        </Modal>
      ) : null}
    </form>
  );
}

function resumoDaVoz(d: { date: boolean; time: boolean }): string {
  if (d.date && d.time) return "Entendi o dia e o horário.";
  if (d.date) return "Entendi o dia; o horário é uma sugestão.";
  if (d.time) return "Entendi o horário; o dia é uma sugestão.";
  return "Não reconheci dia nem horário: sugeri a próxima hora cheia de hoje.";
}
