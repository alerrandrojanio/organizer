import { describe, expect, it, vi } from "vitest";
import {
  decryptShare,
  keyFromHash,
  ShareDecryptError,
} from "@/lib/share-payload";

vi.mock("server-only", () => ({}));

const { encryptShare, newShareToken } = await import("./share-crypto");

const conteudo = {
  description: "Meu trecho",
  files: [
    { filename: "app.ts", content: "function olá() {\n\treturn '🚀';\n}\n" },
  ],
};
const emBase64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");

describe("link compartilhado: cifra no servidor, abre no navegador", () => {
  it("o navegador (WebCrypto) abre o que o servidor cifrou", async () => {
    const { key, blob } = encryptShare(conteudo);
    const aberto = await decryptShare(emBase64(blob), key);
    expect(aberto).toEqual({ v: 1, ...conteudo });
  });

  it("não deixa o texto em claro no blob", () => {
    const { blob } = encryptShare(conteudo);
    expect(Buffer.from(blob).includes(Buffer.from("olá"))).toBe(false);
  });

  it("aguenta texto grande", async () => {
    const grande = {
      description: null,
      files: [{ filename: "x", content: "linha\n".repeat(200_000) }],
    };
    const { key, blob } = encryptShare(grande);
    const aberto = await decryptShare(emBase64(blob), key);
    expect(aberto.files[0].content).toBe(grande.files[0].content);
  });

  it("chave errada ou ausente não abre", async () => {
    const { blob } = encryptShare(conteudo);
    const outra = encryptShare(conteudo).key;
    await expect(decryptShare(emBase64(blob), outra)).rejects.toMatchObject({
      reason: "bad-key",
    });
    await expect(decryptShare(emBase64(blob), null)).rejects.toMatchObject({
      reason: "missing-key",
    });
    await expect(decryptShare(emBase64(blob), "curta")).rejects.toBeInstanceOf(
      ShareDecryptError,
    );
  });

  it("blob adulterado não abre", async () => {
    const { key, blob } = encryptShare(conteudo);
    blob[blob.length - 1] ^= 1;
    await expect(decryptShare(emBase64(blob), key)).rejects.toMatchObject({
      reason: "bad-key",
    });
  });

  it("cada link tem chave e token diferentes", () => {
    expect(encryptShare(conteudo).key).not.toBe(encryptShare(conteudo).key);
    expect(newShareToken()).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newShareToken()).not.toBe(newShareToken());
  });
});

describe("keyFromHash", () => {
  it("lê a chave do fragmento", () => {
    const { key } = encryptShare(conteudo);
    expect(keyFromHash(`#k=${key}`)).toBe(key);
    expect(keyFromHash(`k=${key}`)).toBe(key);
  });

  it("recusa fragmento vazio ou malformado", () => {
    expect(keyFromHash("")).toBeNull();
    expect(keyFromHash("#k=abc")).toBeNull();
    expect(keyFromHash("#x=1")).toBeNull();
  });
});
