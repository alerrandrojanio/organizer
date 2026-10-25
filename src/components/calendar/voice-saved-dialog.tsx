"use client";

import { Check, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { formatLongDate, formatTimeRange } from "@/lib/dates";

/** Tempo que a confirmação fica na tela antes de fechar sozinha. */
export const VOICE_SAVED_CLOSE_MS = 1500;

export type VoiceSaveState = {
  status: "saving" | "saved";
  /** Id do evento criado (para o "Desfazer"). */
  id?: string;
  title: string;
  date: string;
  startMinute: number;
  endMinute: number;
};

/**
 * Confirmação do evento criado por voz: mostra "Salvando…", depois o dia e o
 * horário em que ficou, e fecha sozinha. Com o mouse ou o foco nela, espera:
 * dá tempo de clicar em "Desfazer".
 */
export function VoiceSavedDialog({
  state,
  onClose,
  onUndo,
}: {
  state: VoiceSaveState | null;
  onClose: () => void;
  onUndo: (id: string) => void;
}) {
  const salvo = state?.status === "saved";
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (!salvo || pausado) return;
    const id = setTimeout(onClose, VOICE_SAVED_CLOSE_MS);
    return () => clearTimeout(id);
  }, [salvo, pausado, onClose]);

  return (
    <Modal
      open={state !== null}
      onClose={onClose}
      title={salvo ? "Evento salvo" : "Salvando…"}
      size="sm"
    >
      {state ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: só pausa o fechamento automático.
        <div
          onPointerEnter={() => setPausado(true)}
          onPointerLeave={() => setPausado(false)}
          onFocus={() => setPausado(true)}
          className="flex flex-col items-center gap-3 py-2 text-center"
        >
          <span
            className={
              salvo
                ? "grid size-12 place-items-center rounded-full bg-success text-white"
                : "size-12 animate-spin rounded-full border-4 border-border border-t-accent"
            }
          >
            {salvo ? <Check className="size-6" strokeWidth={3} /> : null}
          </span>
          <p
            className="max-w-full truncate text-base font-semibold"
            title={state.title}
          >
            {state.title}
          </p>
          <p className="text-sm text-muted-foreground">
            <span className="first-letter:uppercase">
              {formatLongDate(state.date)}
            </span>
            <br />
            <span className="tabular-nums">
              {formatTimeRange(state.startMinute, state.endMinute)}
            </span>
          </p>
          {salvo && state.id ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => state.id && onUndo(state.id)}
            >
              <Undo2 className="size-4" />
              Desfazer
            </Button>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
