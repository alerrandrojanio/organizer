import { describe, expect, it } from "vitest";
import {
  countLines,
  defaultFilename,
  expiresAtFor,
  expiryLabel,
  shareExpiresAt,
} from "./snippets";

describe("shareExpiresAt", () => {
  const ref = new Date("2026-11-23T12:00:00.000Z");
  const venceEm5Dias = new Date("2026-11-28T12:00:00.000Z");

  it("'snippet' herda a validade do snippet", () => {
    expect(shareExpiresAt("snippet", venceEm5Dias, ref)).toEqual(venceEm5Dias);
    expect(shareExpiresAt("snippet", null, ref)).toBeNull();
  });

  it("prazo próprio, sem passar da validade do snippet", () => {
    expect(shareExpiresAt("1d", venceEm5Dias, ref)?.toISOString()).toBe(
      "2026-11-24T12:00:00.000Z",
    );
    expect(shareExpiresAt("1m", venceEm5Dias, ref)).toEqual(venceEm5Dias);
  });

  it("snippet sem validade deixa o link escolher", () => {
    expect(shareExpiresAt("1w", null, ref)?.toISOString()).toBe(
      "2026-11-30T12:00:00.000Z",
    );
    expect(shareExpiresAt("never", null, ref)).toBeNull();
  });

  it("'never' num snippet que vence continua preso ao snippet", () => {
    expect(shareExpiresAt("never", venceEm5Dias, ref)).toEqual(venceEm5Dias);
  });
});

const agora = new Date("2026-11-23T12:00:00.000Z");

describe("expiresAtFor", () => {
  it("soma os dias de cada opção", () => {
    expect(expiresAtFor("1d", agora)?.toISOString()).toBe(
      "2026-11-24T12:00:00.000Z",
    );
    expect(expiresAtFor("3d", agora)?.toISOString()).toBe(
      "2026-11-26T12:00:00.000Z",
    );
    expect(expiresAtFor("1w", agora)?.toISOString()).toBe(
      "2026-11-30T12:00:00.000Z",
    );
    expect(expiresAtFor("1m", agora)?.toISOString()).toBe(
      "2026-12-23T12:00:00.000Z",
    );
  });

  it("indeterminado não vence", () => {
    expect(expiresAtFor("never", agora)).toBeNull();
  });
});

describe("countLines", () => {
  it("conta as quebras de linha", () => {
    expect(countLines("")).toBe(1);
    expect(countLines("a")).toBe(1);
    expect(countLines("a\nb")).toBe(2);
    expect(countLines("a\n")).toBe(2);
  });
});

describe("defaultFilename", () => {
  it("numera a partir de 1", () => {
    expect(defaultFilename(0)).toBe("arquivo-1.txt");
    expect(defaultFilename(2)).toBe("arquivo-3.txt");
  });
});

describe("expiryLabel", () => {
  it("descreve o tempo que falta", () => {
    expect(expiryLabel(null, agora)).toBe("Sem expiração");
    expect(expiryLabel("2026-11-23T11:00:00.000Z", agora)).toBe("Expirado");
    expect(expiryLabel("2026-11-23T12:30:00.000Z", agora)).toBe(
      "Expira em 1 hora",
    );
    expect(expiryLabel("2026-11-24T12:00:00.000Z", agora)).toBe(
      "Expira em 1 dia",
    );
    expect(expiryLabel("2026-11-30T12:00:00.000Z", agora)).toBe(
      "Expira em 7 dias",
    );
  });
});
