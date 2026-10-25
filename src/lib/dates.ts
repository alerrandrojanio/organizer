/**
 * Datas sem horário trafegam como "yyyy-MM-dd" e, quando viram `Date`, ficam
 * ao meio-dia UTC: assim nenhum fuso horário empurra o dia para trás ou para
 * frente. Horários de evento são minutos desde a meia-noite (09:30 → 570).
 */

/** Fuso usado para decidir "hoje" no servidor (o app é pensado para o Brasil). */
export const APP_TIME_ZONE = "America/Sao_Paulo";

export const MINUTES_PER_DAY = 24 * 60;

/** A semana começa no domingo (como no calendário brasileiro). */
export const WEEKDAYS_SHORT = [
  "DOM",
  "SEG",
  "TER",
  "QUA",
  "QUI",
  "SEX",
  "SÁB",
] as const;

export const WEEKDAYS_LONG = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
] as const;

export const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

export const MONTHS_LONG = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-10-26" é uma data de calendário que existe? (rejeita 31/02). */
export function isValidISODate(iso: string): boolean {
  const m = ISO_DATE.exec(iso);
  if (!m) return false;
  const d = parseISODate(iso);
  return toISODate(d) === iso;
}

/** "2026-10-26" → Date em 26/10/2026 12:00 UTC. */
export function parseISODate(iso: string): Date {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia, 12));
}

/** Date (lida em UTC) → "yyyy-MM-dd". */
export function toISODate(date: Date): string {
  const ano = date.getUTCFullYear();
  const mes = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(date.getUTCDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function addDaysISO(iso: string, dias: number): string {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return toISODate(d);
}

/** Diferença em dias inteiros (b − a). */
export function diffDaysISO(a: string, b: string): number {
  return Math.round(
    (parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000,
  );
}

/** Dia da semana com domingo = 0 … sábado = 6. */
export function weekdayIndex(iso: string): number {
  return parseISODate(iso).getUTCDay();
}

/** Sábado ou domingo. */
export function isWeekend(iso: string): boolean {
  const dia = weekdayIndex(iso);
  return dia === 0 || dia === 6;
}

/** Domingo da semana que contém a data. */
export function startOfWeekISO(iso: string): string {
  return addDaysISO(iso, -weekdayIndex(iso));
}

/** Os 7 dias (domingo a sábado) a partir do domingo informado. */
export function weekDaysISO(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));
}

/** "Hoje" no fuso informado, como "yyyy-MM-dd". */
export function todayISO(timeZone: string = APP_TIME_ZONE, now = new Date()) {
  // en-CA formata como yyyy-MM-dd.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** "Hoje" no fuso do navegador (para componentes de cliente). */
export function localTodayISO(now = new Date()): string {
  const mes = String(now.getMonth() + 1).padStart(2, "0");
  const dia = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mes}-${dia}`;
}

/** Minutos desde a meia-noite no relógio local do navegador. */
export function localNowMinutes(now = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

function dayMonth(iso: string) {
  const d = parseISODate(iso);
  return { dia: d.getUTCDate(), mes: d.getUTCMonth(), ano: d.getUTCFullYear() };
}

/**
 * Título da semana: "26 de out – 1 de nov" ou "5 – 11 de out" quando os dois
 * extremos caem no mesmo mês. O ano só aparece se a semana atravessar anos.
 */
export function formatWeekRange(weekStart: string): string {
  const ini = dayMonth(weekStart);
  const fim = dayMonth(addDaysISO(weekStart, 6));
  if (ini.ano !== fim.ano) {
    return `${ini.dia} de ${MONTHS_SHORT[ini.mes]} de ${ini.ano} – ${fim.dia} de ${MONTHS_SHORT[fim.mes]} de ${fim.ano}`;
  }
  if (ini.mes === fim.mes) {
    return `${ini.dia} – ${fim.dia} de ${MONTHS_SHORT[fim.mes]}`;
  }
  return `${ini.dia} de ${MONTHS_SHORT[ini.mes]} – ${fim.dia} de ${MONTHS_SHORT[fim.mes]}`;
}

/** "2026-10-28" → "quarta-feira, 28 de outubro". */
export function formatLongDate(iso: string): string {
  const { dia, mes } = dayMonth(iso);
  return `${WEEKDAYS_LONG[weekdayIndex(iso)]}, ${dia} de ${MONTHS_LONG[mes]}`;
}

/** "2026-10-28" → "28/10/2026". */
export function formatShortDate(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** 570 → "09:30"; 1440 → "24:00". */
export function minutesToTime(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "09:30" → 570. Retorna null para formatos inválidos. */
export function timeToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

/** "09:00 – 10:30". */
export function formatTimeRange(inicio: number, fim: number): string {
  return `${minutesToTime(inicio)} – ${minutesToTime(fim)}`;
}
