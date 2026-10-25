import { describe, expect, it } from "vitest";
import {
  parseSpokenDuration,
  parseSpokenTime,
  parseVoiceEvent,
} from "./voice-event-parser";

// Domingo, 25/10/2026, 10:00.
const ctx = { today: "2026-10-25", nowMinutes: 10 * 60 };

const resumo = (texto: string, c = ctx) => {
  const r = parseVoiceEvent(texto, c);
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return `${r.title} | ${r.date} | ${hhmm(r.startMinute)}-${hhmm(r.endMinute)}`;
};

describe("parseVoiceEvent — frases do design", () => {
  it("planejamento semanal com intervalo", () => {
    expect(resumo("planejamento semanal segunda das 9 às 10:30")).toBe(
      "Planejamento semanal | 2026-10-26 | 09:00-10:30",
    );
  });

  it("almoço ao meio-dia com duração por extenso", () => {
    expect(
      resumo("almoço com cliente quarta ao meio-dia por uma hora e meia"),
    ).toBe("Almoço com cliente | 2026-10-28 | 12:00-13:30");
  });

  it("bloco de foco com hora da tarde e duração", () => {
    expect(
      resumo("foco: redigir proposta quinta às duas da tarde por 2 horas"),
    ).toBe("Foco: redigir proposta | 2026-10-29 | 14:00-16:00");
  });
});

describe("parseVoiceEvent — datas", () => {
  it("hoje, amanhã e depois de amanhã", () => {
    expect(parseVoiceEvent("call hoje às 15h", ctx).date).toBe("2026-10-25");
    expect(parseVoiceEvent("call amanhã às 15h", ctx).date).toBe("2026-10-26");
    expect(parseVoiceEvent("call depois de amanhã às 15h", ctx).date).toBe(
      "2026-10-27",
    );
  });

  it("dia da semana: próxima ocorrência; mesmo dia + 'próximo' pula 7", () => {
    expect(parseVoiceEvent("missa domingo às 18h", ctx).date).toBe(
      "2026-10-25",
    );
    expect(parseVoiceEvent("missa no próximo domingo às 18h", ctx).date).toBe(
      "2026-11-01",
    );
    expect(parseVoiceEvent("treino sexta-feira às 7h", ctx).date).toBe(
      "2026-10-30",
    );
  });

  it("dia da semana que vem usa a semana seguinte do calendário", () => {
    // Quarta, 28/10 (domingo 25 → semana de 26/10; a seguinte começa em 02/11).
    expect(
      parseVoiceEvent("revisão quarta da semana que vem às 10h", {
        today: "2026-10-27",
      }).date,
    ).toBe("2026-11-04");
  });

  it("dia do mês sozinho vai para o próximo dia com esse número", () => {
    expect(resumo("dentista dia 30 às 9 e meia")).toBe(
      "Dentista | 2026-10-30 | 09:30-10:30",
    );
    expect(parseVoiceEvent("aluguel dia 5", ctx).date).toBe("2026-11-05");
  });

  it("data com mês por extenso, barra e ano", () => {
    expect(parseVoiceEvent("viagem 3 de dezembro", ctx).date).toBe(
      "2026-12-03",
    );
    expect(parseVoiceEvent("prova 10/11", ctx).date).toBe("2026-11-10");
    expect(parseVoiceEvent("congresso 15/03/2027", ctx).date).toBe(
      "2027-03-15",
    );
  });

  it("data já passada sem ano vai para o ano que vem", () => {
    expect(parseVoiceEvent("aniversário 2 de janeiro", ctx).date).toBe(
      "2027-01-02",
    );
  });
});

describe("parseVoiceEvent — horários", () => {
  it("formatos comuns de hora", () => {
    expect(resumo("reunião amanhã às 15:30")).toBe(
      "Reunião | 2026-10-26 | 15:30-16:30",
    );
    expect(resumo("reunião amanhã 14h30")).toBe(
      "Reunião | 2026-10-26 | 14:30-15:30",
    );
    expect(resumo("reunião amanhã às 8 horas")).toBe(
      "Reunião | 2026-10-26 | 08:00-09:00",
    );
  });

  it("intervalo com hífen e duração em minutos", () => {
    expect(resumo("aula amanhã 9h-11h")).toBe(
      "Aula | 2026-10-26 | 09:00-11:00",
    );
    expect(resumo("café amanhã às 16h durante 45 minutos")).toBe(
      "Café | 2026-10-26 | 16:00-16:45",
    );
  });

  it("período do dia sem hora sugere um horário típico", () => {
    expect(resumo("academia amanhã de manhã")).toBe(
      "Academia | 2026-10-26 | 09:00-10:00",
    );
    expect(resumo("jantar hoje à noite")).toBe(
      "Jantar | 2026-10-25 | 19:00-20:00",
    );
  });

  it("horário que já passou hoje, sem dia dito, vai para amanhã", () => {
    expect(parseVoiceEvent("ligar para o banco às 9h", ctx).date).toBe(
      "2026-10-26",
    );
    expect(parseVoiceEvent("ligar para o banco às 11h", ctx).date).toBe(
      "2026-10-25",
    );
  });

  it("sem hora dita sugere a próxima hora cheia de hoje", () => {
    const r = parseVoiceEvent("pagar boleto", {
      today: "2026-10-25",
      nowMinutes: 10 * 60 + 20,
    });
    expect(r.startMinute).toBe(11 * 60);
    expect(r.detected).toEqual({ date: false, time: false, duration: false });
  });
});

describe("parseVoiceEvent — título", () => {
  it("remove o comando e os conectivos soltos", () => {
    expect(
      parseVoiceEvent("marcar uma reunião de equipe na sexta às 14h", ctx)
        .title,
    ).toBe("Reunião de equipe");
    expect(
      parseVoiceEvent("me lembre de buscar as crianças amanhã às 17h", ctx)
        .title,
    ).toBe("Buscar as crianças");
  });

  it("usa um título padrão quando só há data e hora", () => {
    expect(parseVoiceEvent("amanhã às 10", ctx).title).toBe("Novo evento");
  });
});

describe("parseSpokenTime / parseSpokenDuration", () => {
  it("horas ambíguas de 1 a 6 viram tarde; com zero à esquerda, não", () => {
    expect(parseSpokenTime("3")).toBe(15 * 60);
    expect(parseSpokenTime("03:00")).toBe(3 * 60);
    expect(parseSpokenTime("7")).toBe(7 * 60);
  });

  it("períodos do dia", () => {
    expect(parseSpokenTime("8 da noite")).toBe(20 * 60);
    expect(parseSpokenTime("12 da noite")).toBe(0);
    expect(parseSpokenTime("10 da manha")).toBe(10 * 60);
    expect(parseSpokenTime("meia-noite")).toBe(0);
  });

  it("rejeita horas impossíveis", () => {
    expect(parseSpokenTime("25h")).toBeNull();
  });

  it("durações", () => {
    expect(parseSpokenDuration("meia hora")).toBe(30);
    expect(parseSpokenDuration("1h30")).toBe(90);
    expect(parseSpokenDuration("2 horas e 15 minutos")).toBe(135);
    expect(parseSpokenDuration("40 minutos")).toBe(40);
  });
});
