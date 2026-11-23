import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { decryptText, encryptText } = await import("./snippet-crypto");

beforeEach(() => {
  process.env.SNIPPET_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
});

describe("snippet-crypto", () => {
  it("devolve o texto original, com acentos, emoji e quebras de linha", () => {
    const texto = "function olá() {\n\treturn '🚀';\r\n}\n";
    const cifrado = encryptText(texto, "user_a");
    expect(decryptText(cifrado, "user_a")).toBe(texto);
  });

  it("não guarda o texto em claro e muda a cada cifragem (iv aleatório)", () => {
    const a = encryptText("segredo", "user_a");
    const b = encryptText("segredo", "user_a");
    expect(Buffer.from(a).includes(Buffer.from("segredo"))).toBe(false);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it("aceita texto grande", () => {
    const texto = "linha de código\n".repeat(60_000);
    expect(decryptText(encryptText(texto, "u"), "u")).toBe(texto);
  });

  it("recusa ler o valor copiado para outra conta", () => {
    const cifrado = encryptText("segredo", "user_a");
    expect(() => decryptText(cifrado, "user_b")).toThrow();
  });

  it("detecta dado adulterado", () => {
    const cifrado = encryptText("segredo", "user_a");
    cifrado[cifrado.length - 1] ^= 1;
    expect(() => decryptText(cifrado, "user_a")).toThrow();
  });

  it("recusa chave ausente ou do tamanho errado", () => {
    process.env.SNIPPET_ENCRYPTION_KEY = "";
    expect(() => encryptText("x", "u")).toThrow(/não configurada/);
    process.env.SNIPPET_ENCRYPTION_KEY = Buffer.alloc(8).toString("base64");
    expect(() => encryptText("x", "u")).toThrow(/32 bytes/);
  });
});
