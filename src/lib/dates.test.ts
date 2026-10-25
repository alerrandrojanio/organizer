import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  formatLongDate,
  formatWeekRange,
  isValidISODate,
  isWeekend,
  minutesToTime,
  parseISODate,
  startOfWeekISO,
  timeToMinutes,
  todayISO,
  weekDaysISO,
  weekdayIndex,
} from "./dates";

describe("datas ISO", () => {
  it("guarda o dia ao meio-dia UTC", () => {
    expect(parseISODate("2026-10-26").toISOString()).toBe(
      "2026-10-26T12:00:00.000Z",
    );
  });

  it("valida datas que existem no calendário", () => {
    expect(isValidISODate("2026-10-26")).toBe(true);
    expect(isValidISODate("2026-02-31")).toBe(false);
    expect(isValidISODate("26/10/2026")).toBe(false);
  });

  it("soma dias atravessando mês e ano", () => {
    expect(addDaysISO("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("começa a semana no domingo", () => {
    // 25/10/2026 é domingo: a semana vai de 25/10 a 31/10.
    expect(weekdayIndex("2026-10-25")).toBe(0);
    expect(weekdayIndex("2026-10-31")).toBe(6);
    expect(startOfWeekISO("2026-10-25")).toBe("2026-10-25");
    expect(startOfWeekISO("2026-10-29")).toBe("2026-10-25");
    expect(startOfWeekISO("2026-10-31")).toBe("2026-10-25");
    expect(startOfWeekISO("2026-11-01")).toBe("2026-11-01");
  });

  it("sábado e domingo são fim de semana", () => {
    expect(isWeekend("2026-10-25")).toBe(true);
    expect(isWeekend("2026-10-31")).toBe(true);
    expect(isWeekend("2026-10-26")).toBe(false);
  });

  it("lista os 7 dias da semana", () => {
    expect(weekDaysISO("2026-10-26")).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
    ]);
  });

  it("calcula hoje no fuso de São Paulo, não em UTC", () => {
    // 02:00 UTC de 26/10 ainda é 25/10 em São Paulo (UTC−3).
    const madrugadaUTC = new Date("2026-10-26T02:00:00Z");
    expect(todayISO("America/Sao_Paulo", madrugadaUTC)).toBe("2026-10-25");
  });
});

describe("formatação", () => {
  it("formata a semana do design (atravessando meses)", () => {
    expect(formatWeekRange("2026-10-26")).toBe("26 de out – 1 de nov");
  });

  it("omite o mês repetido quando a semana cabe num mês só", () => {
    expect(formatWeekRange("2026-10-05")).toBe("5 – 11 de out");
  });

  it("mostra o ano quando a semana atravessa anos", () => {
    expect(formatWeekRange("2026-12-28")).toBe(
      "28 de dez de 2026 – 3 de jan de 2027",
    );
  });

  it("escreve a data por extenso", () => {
    expect(formatLongDate("2026-10-28")).toBe("quarta-feira, 28 de outubro");
  });

  it("converte minutos e horários nos dois sentidos", () => {
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(1440)).toBe("24:00");
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("24:00")).toBe(1440);
    expect(timeToMinutes("24:30")).toBeNull();
    expect(timeToMinutes("9h")).toBeNull();
  });
});
