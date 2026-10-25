import { addDaysISO, diffDaysISO, isWeekend, weekdayIndex } from "./dates";

/**
 * Eventos recorrentes: uma única linha no banco (a série) é expandida em
 * ocorrências na hora de ler. Espelha o enum Recurrence do Prisma.
 */
export const RECURRENCES = ["DAILY", "WEEKDAYS", "WEEKLY", "MONTHLY"] as const;
export type RecurrenceName = (typeof RECURRENCES)[number];

export const RECURRENCE_LABELS: Record<RecurrenceName, string> = {
  DAILY: "Todo dia",
  WEEKDAYS: "Dias úteis (seg a sex)",
  WEEKLY: "Toda semana",
  MONTHLY: "Todo mês",
};

export type Series = {
  /** Primeira ocorrência, "yyyy-MM-dd". */
  date: string;
  recurrence: RecurrenceName | null;
  /** Último dia (inclusive), ou null para sem fim. */
  recurrenceUntil: string | null;
  /** Ocorrências tiradas da série. */
  excludedDates: string[];
};

/** A série tem uma ocorrência nesse dia? */
export function occursOn(serie: Series, dia: string): boolean {
  if (dia < serie.date) return false;
  if (serie.recurrenceUntil && dia > serie.recurrenceUntil) return false;
  if (serie.excludedDates.includes(dia)) return false;

  switch (serie.recurrence) {
    case null:
      return dia === serie.date;
    case "DAILY":
      return true;
    case "WEEKDAYS":
      return !isWeekend(dia);
    case "WEEKLY":
      return weekdayIndex(dia) === weekdayIndex(serie.date);
    case "MONTHLY":
      // Dia 31 não existe em todo mês: nesses meses a série pula (como no Google Agenda).
      return dia.slice(8) === serie.date.slice(8);
  }
}

/** Dias (inclusive) entre `inicio` e `fim` em que a série acontece. */
export function expandOccurrences(
  serie: Series,
  inicio: string,
  fim: string,
): string[] {
  const de = serie.date > inicio ? serie.date : inicio;
  const ate =
    serie.recurrenceUntil && serie.recurrenceUntil < fim
      ? serie.recurrenceUntil
      : fim;
  const total = diffDaysISO(de, ate);
  const dias: string[] = [];
  for (let i = 0; i <= total; i++) {
    const dia = addDaysISO(de, i);
    if (occursOn(serie, dia)) dias.push(dia);
  }
  return dias;
}
