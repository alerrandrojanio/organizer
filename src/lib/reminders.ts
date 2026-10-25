import { formatTimeRange } from "./dates";

/** Avisa quantos minutos antes do início. */
export const REMINDER_LEAD_MINUTES = 10;
/** Preferência salva no navegador ("on" = lembretes ligados). */
export const REMINDERS_STORAGE_KEY = "event-reminders";
/** Evento disparado quando a preferência muda (para o agendador reagir). */
export const REMINDERS_CHANGED_EVENT = "event-reminders-changed";

type Agendavel = {
  key: string;
  title: string;
  date: string;
  startMinute: number;
  endMinute: number;
};

export type ScheduledReminder = {
  key: string;
  /** Daqui a quantos milissegundos avisar. */
  inMs: number;
  title: string;
  body: string;
};

/**
 * Lembretes a agendar a partir de agora: eventos de hoje que começam daqui a
 * pelo menos alguns segundos (os que já passaram do horário do aviso ficam de
 * fora). `agoraMinutos` pode ter fração (segundos).
 */
export function remindersToSchedule(
  eventos: Agendavel[],
  hoje: string,
  agoraMinutos: number,
  antecedencia = REMINDER_LEAD_MINUTES,
): ScheduledReminder[] {
  return eventos
    .filter((e) => e.date === hoje)
    .map((e) => ({
      evento: e,
      falta: e.startMinute - antecedencia - agoraMinutos,
    }))
    .filter(({ falta }) => falta > 0)
    .map(({ evento, falta }) => ({
      key: evento.key,
      inMs: Math.round(falta * 60_000),
      title: `Em ${antecedencia} min: ${evento.title}`,
      body: formatTimeRange(evento.startMinute, evento.endMinute),
    }));
}
