import {
  addDaysISO,
  formatLongDate,
  formatWeekRange,
  MONTHS_LONG,
  parseISODate,
  startOfWeekISO,
  toISODate,
} from "./dates";
import { ROUTES } from "./routes";
import { capitalize } from "./text";

export const CALENDAR_VIEWS = ["day", "week", "month"] as const;
export type CalendarViewName = (typeof CALENDAR_VIEWS)[number];

export const CALENDAR_VIEW_LABELS: Record<CalendarViewName, string> = {
  day: "Dia",
  week: "Semana",
  month: "Mês",
};

export type CalendarRange = {
  /** Primeiro e último dia exibidos (inclusive). */
  start: string;
  end: string;
  /** Todos os dias exibidos, em ordem. */
  days: string[];
};

/** Dias exibidos em cada visão. O mês mostra 6 semanas completas (dom a sáb). */
export function calendarRange(
  view: CalendarViewName,
  data: string,
): CalendarRange {
  let start: string;
  let total: number;
  if (view === "day") {
    start = data;
    total = 1;
  } else if (view === "week") {
    start = startOfWeekISO(data);
    total = 7;
  } else {
    start = startOfWeekISO(`${data.slice(0, 7)}-01`);
    total = 42;
  }
  const days = Array.from({ length: total }, (_, i) => addDaysISO(start, i));
  return { start, end: days[days.length - 1], days };
}

/** Data da página anterior/seguinte (um dia, uma semana ou um mês). */
export function stepDate(
  view: CalendarViewName,
  data: string,
  direcao: 1 | -1,
): string {
  if (view === "day") return addDaysISO(data, direcao);
  if (view === "week") return addDaysISO(startOfWeekISO(data), 7 * direcao);
  const d = parseISODate(`${data.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + direcao);
  return toISODate(d);
}

/** Título da página: "Quarta-feira, 28 de outubro", "26 de out – 1 de nov" ou "Outubro de 2026". */
export function calendarTitle(view: CalendarViewName, data: string): string {
  if (view === "day") return capitalize(formatLongDate(data));
  if (view === "week") return formatWeekRange(startOfWeekISO(data));
  const [ano, mes] = data.split("-").map(Number);
  return `${capitalize(MONTHS_LONG[mes - 1])} de ${ano}`;
}

/** A data de hoje está dentro do que a visão mostra? */
export function isTodayVisible(
  view: CalendarViewName,
  data: string,
  hoje: string,
): boolean {
  if (view === "month") return data.slice(0, 7) === hoje.slice(0, 7);
  const { start, end } = calendarRange(view, data);
  return hoje >= start && hoje <= end;
}

/** URL da agenda numa visão e data. */
export function calendarHref(view: CalendarViewName, data: string): string {
  return `${ROUTES.calendar}?view=${view}&date=${data}`;
}
