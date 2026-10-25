"use client";

import { Mic, Square, X } from "lucide-react";
import { toast } from "sonner";
import {
  SPEECH_UNSUPPORTED_MESSAGE,
  useSpeechRecognition,
} from "@/hooks/use-speech-recognition";
import { localNowMinutes, localTodayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  parseVoiceEvent,
  type VoiceEventSuggestion,
} from "@/lib/voice-event-parser";

/**
 * Botão de microfone da agenda. Fala → texto (Web Speech API) → NLP básico
 * (dia, horário, duração) → modal de evento já preenchido para conferir.
 */
export function VoiceCapture({
  onResult,
}: {
  onResult: (sugestao: VoiceEventSuggestion, transcricao: string) => void;
}) {
  const {
    supported,
    listening,
    interim,
    error,
    start,
    stop,
    cancel,
    dismissError,
  } = useSpeechRecognition({
    onEnd: (texto) => {
      if (!texto) {
        toast.info("Não ouvi nada. Toque no microfone e fale de novo.");
        return;
      }
      const sugestao = parseVoiceEvent(texto, {
        today: localTodayISO(),
        nowMinutes: localNowMinutes(),
      });
      onResult(sugestao, texto);
    },
  });

  const alternar = () => {
    if (listening) {
      stop();
      return;
    }
    if (!supported) {
      toast.error(SPEECH_UNSUPPORTED_MESSAGE);
      return;
    }
    start();
  };

  return (
    <div className="pointer-events-none absolute right-4 bottom-4 z-20 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {listening || error ? (
        <output
          aria-live="polite"
          className="pointer-events-auto block w-[min(calc(100vw-3rem),20rem)] rounded-2xl border border-border bg-surface p-4 shadow-2xl"
        >
          {error ? (
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sm text-danger">{error}</p>
              <button
                type="button"
                onClick={dismissError}
                aria-label="Fechar aviso"
                className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-mic opacity-75" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-mic" />
                  </span>
                  Ouvindo…
                </p>
                <button
                  type="button"
                  onClick={cancel}
                  aria-label="Cancelar ditado"
                  className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
              <p className="mt-2 min-h-10 text-sm wrap-break-word text-foreground">
                {interim || (
                  <span className="text-muted-foreground">
                    Ex.: “Reunião com a equipe quinta às 15h por 1 hora”
                  </span>
                )}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Fale o compromisso, o dia e o horário. Ao terminar, você confere
                tudo antes de salvar.
              </p>
            </>
          )}
        </output>
      ) : null}

      <button
        type="button"
        onClick={alternar}
        aria-label={listening ? "Parar e criar evento" : "Criar evento por voz"}
        title={listening ? "Parar e criar evento" : "Criar evento por voz"}
        className={cn(
          "pointer-events-auto grid size-14 place-items-center rounded-full bg-mic text-mic-foreground shadow-lg transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mic",
          listening && "ring-4 ring-mic/30",
        )}
      >
        {listening ? (
          <Square className="size-5" fill="currentColor" />
        ) : (
          <Mic className="size-6" />
        )}
      </button>
    </div>
  );
}
