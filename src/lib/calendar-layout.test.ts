import { describe, expect, it } from "vitest";
import {
  defaultEndMinute,
  draggedStartMinute,
  layoutDayEvents,
  minuteFromOffset,
  snapMinutes,
} from "./calendar-layout";

const ev = (id: string, ini: string, fim: string) => {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  return { id, startMinute: toMin(ini), endMinute: toMin(fim) };
};

const faixas = (itens: ReturnType<typeof layoutDayEvents>) =>
  Object.fromEntries(itens.map((i) => [i.id, `${i.lane}/${i.lanes}`]));

describe("layoutDayEvents", () => {
  it("usa a largura toda quando nada se sobrepõe", () => {
    const r = layoutDayEvents([
      ev("a", "09:00", "10:30"),
      ev("b", "12:00", "13:30"),
    ]);
    expect(faixas(r)).toEqual({ a: "0/1", b: "0/1" });
  });

  it("coloca eventos sobrepostos lado a lado", () => {
    const r = layoutDayEvents([
      ev("a", "09:00", "10:00"),
      ev("b", "09:30", "11:00"),
    ]);
    expect(faixas(r)).toEqual({ a: "0/2", b: "1/2" });
  });

  it("reaproveita a faixa liberada dentro do mesmo grupo", () => {
    // a e b se sobrepõem; c começa quando a termina, mas b ainda está rolando.
    const r = layoutDayEvents([
      ev("a", "09:00", "10:00"),
      ev("b", "09:30", "11:00"),
      ev("c", "10:00", "10:30"),
    ]);
    expect(faixas(r)).toEqual({ a: "0/2", b: "1/2", c: "0/2" });
  });

  it("considera encostados (fim = início) como não sobrepostos", () => {
    const r = layoutDayEvents([
      ev("a", "09:00", "10:00"),
      ev("b", "10:00", "11:00"),
    ]);
    expect(faixas(r)).toEqual({ a: "0/1", b: "0/1" });
  });

  it("mantém o grupo aberto enquanto um evento longo cobre os outros", () => {
    const r = layoutDayEvents([
      ev("longo", "08:00", "12:00"),
      ev("x", "09:00", "10:00"),
      ev("y", "11:00", "11:30"),
    ]);
    expect(faixas(r)).toEqual({ longo: "0/2", x: "1/2", y: "1/2" });
  });
});

describe("arrastar e clicar no grid", () => {
  const PX_HORA = 52;

  it("encaixa em blocos de 15 minutos", () => {
    expect(snapMinutes(7)).toBe(0);
    expect(snapMinutes(8)).toBe(15);
    expect(snapMinutes(-22)).toBe(-15);
  });

  it("move o início pelo deslocamento vertical", () => {
    // 1 hora e meia para baixo = 78px.
    expect(draggedStartMinute(540, 90, 78, PX_HORA)).toBe(630);
    expect(draggedStartMinute(540, 90, -26, PX_HORA)).toBe(510);
  });

  it("não deixa o evento sair do dia", () => {
    expect(draggedStartMinute(60, 60, -10 * PX_HORA, PX_HORA)).toBe(0);
    expect(draggedStartMinute(1320, 90, 5 * PX_HORA, PX_HORA)).toBe(1350);
  });

  it("converte o clique em minuto encaixado para baixo", () => {
    expect(minuteFromOffset(9 * PX_HORA + 40, PX_HORA)).toBe(9 * 60 + 45);
    expect(minuteFromOffset(-5, PX_HORA)).toBe(0);
    expect(minuteFromOffset(24 * PX_HORA, PX_HORA)).toBe(1425);
  });

  it("limita o fim padrão a 24:00", () => {
    expect(defaultEndMinute(600)).toBe(660);
    expect(defaultEndMinute(1410)).toBe(1440);
  });
});
