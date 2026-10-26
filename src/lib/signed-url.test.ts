import { describe, expect, it } from "vitest";
import { signedExpiry, signImage, verifyImageSignature } from "./signed-url";

const SEGREDO = "segredo-de-teste";
const AGORA = 1_793_000_000; // instante qualquer, em segundos

describe("URLs assinadas das imagens", () => {
  it("assinatura válida passa; trocar id, expiração ou segredo falha", () => {
    const exp = signedExpiry(AGORA);
    const sig = signImage("img1", exp, SEGREDO);
    expect(verifyImageSignature("img1", exp, sig, SEGREDO, AGORA)).toBe(true);
    expect(verifyImageSignature("img2", exp, sig, SEGREDO, AGORA)).toBe(false);
    expect(verifyImageSignature("img1", exp + 1, sig, SEGREDO, AGORA)).toBe(
      false,
    );
    expect(verifyImageSignature("img1", exp, sig, "outro", AGORA)).toBe(false);
    expect(verifyImageSignature("img1", exp, "curta", SEGREDO, AGORA)).toBe(
      false,
    );
  });

  it("expira depois do prazo", () => {
    const exp = signedExpiry(AGORA);
    const sig = signImage("img1", exp, SEGREDO);
    expect(verifyImageSignature("img1", exp, sig, SEGREDO, exp)).toBe(true);
    expect(verifyImageSignature("img1", exp, sig, SEGREDO, exp + 1)).toBe(
      false,
    );
  });

  it("vale pelo menos 7 dias e não muda dentro do mesmo dia (cache)", () => {
    const exp = signedExpiry(AGORA);
    expect(exp - AGORA).toBeGreaterThanOrEqual(7 * 86_400);
    const inicioDoDia = Math.floor(AGORA / 86_400) * 86_400;
    expect(signedExpiry(inicioDoDia)).toBe(exp);
    expect(signedExpiry(inicioDoDia + 86_399)).toBe(exp);
    expect(signedExpiry(inicioDoDia + 86_400)).toBe(exp + 86_400);
  });
});
