import { describe, expect, it } from "vitest";
import {
  calendarRange,
  calendarTitle,
  isTodayVisible,
  stepDate,
} from "./calendar-views";

describe("calendarRange", () => {
  it("dia, semana (dom a sáb) e mês (6 semanas)", () => {
    expect(calendarRange("day", "2026-10-28").days).toEqual(["2026-10-28"]);

    const semana = calendarRange("week", "2026-10-28");
    expect([semana.start, semana.end]).toEqual(["2026-10-25", "2026-10-31"]);

    const mes = calendarRange("month", "2026-10-15");
    expect(mes.days).toHaveLength(42);
    // 01/10/2026 é quinta: a grade começa no domingo 27/09.
    expect(mes.start).toBe("2026-09-27");
    expect(mes.end).toBe("2026-11-07");
  });
});

describe("stepDate", () => {
  it("avança e volta conforme a visão", () => {
    expect(stepDate("day", "2026-10-31", 1)).toBe("2026-11-01");
    expect(stepDate("week", "2026-10-28", -1)).toBe("2026-10-18");
    expect(stepDate("month", "2026-01-31", -1)).toBe("2025-12-01");
    expect(stepDate("month", "2026-12-10", 1)).toBe("2027-01-01");
  });
});

describe("calendarTitle", () => {
  it("formata o título de cada visão", () => {
    expect(calendarTitle("day", "2026-10-28")).toBe(
      "Quarta-feira, 28 de outubro",
    );
    expect(calendarTitle("week", "2026-10-28")).toBe("25 – 31 de out");
    expect(calendarTitle("month", "2026-10-28")).toBe("Outubro de 2026");
  });
});

describe("isTodayVisible", () => {
  it("diz se o botão 'Hoje' tem para onde ir", () => {
    expect(isTodayVisible("week", "2026-10-26", "2026-10-31")).toBe(true);
    expect(isTodayVisible("week", "2026-10-26", "2026-11-01")).toBe(false);
    expect(isTodayVisible("month", "2026-10-01", "2026-10-31")).toBe(true);
    expect(isTodayVisible("day", "2026-10-30", "2026-10-31")).toBe(false);
  });
});
