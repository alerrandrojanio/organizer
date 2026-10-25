import { describe, expect, it } from "vitest";
import { remindersToSchedule } from "./reminders";

const ev = (key: string, date: string, inicio: number) => ({
  key,
  title: key,
  date,
  startMinute: inicio,
  endMinute: inicio + 60,
});

describe("remindersToSchedule", () => {
  it("agenda 10 min antes, só hoje e só o que ainda não passou", () => {
    const hoje = "2026-10-26";
    const r = remindersToSchedule(
      [
        ev("cedo", hoje, 9 * 60), // aviso às 08:50: já passou
        ev("tarde", hoje, 14 * 60), // aviso às 13:50
        ev("amanha", "2026-10-27", 9 * 60),
      ],
      hoje,
      10 * 60,
    );
    expect(r).toEqual([
      {
        key: "tarde",
        inMs: (13 * 60 + 50 - 10 * 60) * 60_000,
        title: "Em 10 min: tarde",
        body: "14:00 – 15:00",
      },
    ]);
  });

  it("evento que começa daqui a 5 min não ganha aviso atrasado", () => {
    expect(
      remindersToSchedule([ev("x", "2026-10-26", 605)], "2026-10-26", 600),
    ).toEqual([]);
  });
});
