import { describe, expect, it } from "vitest";
import { expandOccurrences, occursOn, type Series } from "./recurrence";

const serie = (s: Partial<Series>): Series => ({
  date: "2026-10-26",
  recurrence: null,
  recurrenceUntil: null,
  excludedDates: [],
  ...s,
});

describe("expandOccurrences", () => {
  it("evento único só aparece no próprio dia", () => {
    expect(expandOccurrences(serie({}), "2026-10-26", "2026-11-01")).toEqual([
      "2026-10-26",
    ]);
    expect(expandOccurrences(serie({}), "2026-11-02", "2026-11-08")).toEqual(
      [],
    );
  });

  it("semanal repete no mesmo dia da semana, a partir do início", () => {
    // Série começa na segunda 26/10; a semana anterior não tem ocorrência.
    const s = serie({ recurrence: "WEEKLY" });
    expect(expandOccurrences(s, "2026-10-19", "2026-11-15")).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
    ]);
  });

  it("dias úteis pula sábado e domingo", () => {
    const s = serie({ recurrence: "WEEKDAYS", date: "2026-10-29" });
    expect(expandOccurrences(s, "2026-10-26", "2026-11-03")).toEqual([
      "2026-10-29",
      "2026-10-30",
      "2026-11-02",
      "2026-11-03",
    ]);
  });

  it("respeita o fim da série e as exclusões", () => {
    const s = serie({
      recurrence: "DAILY",
      recurrenceUntil: "2026-10-29",
      excludedDates: ["2026-10-27"],
    });
    expect(expandOccurrences(s, "2026-10-25", "2026-11-01")).toEqual([
      "2026-10-26",
      "2026-10-28",
      "2026-10-29",
    ]);
  });

  it("mensal no dia 31 pula os meses que não têm 31", () => {
    const s = serie({ recurrence: "MONTHLY", date: "2026-10-31" });
    expect(expandOccurrences(s, "2026-10-01", "2027-01-31")).toEqual([
      "2026-10-31",
      "2026-12-31",
      "2027-01-31",
    ]);
  });

  it("occursOn confere um dia isolado", () => {
    const s = serie({ recurrence: "WEEKLY" });
    expect(occursOn(s, "2026-11-02")).toBe(true);
    expect(occursOn(s, "2026-11-03")).toBe(false);
  });
});
