import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, readImageInfo, validateImage } from "./image-file";

// Imagens reais de 37×21 px geradas com o sharp (PNG, JPEG, WebP e GIF).
const FIXTURES = {
  png: "iVBORw0KGgoAAAANSUhEUgAAACUAAAAVCAIAAABOhrD5AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAMElEQVRIiWPYHWVJT8Qwal/UaHjuHk0vlqP5Yfdo+WI5Wn5GjdYPlqP1bdQQaU8AAIWP9ezrN6pjAAAAAElFTkSuQmCC",
  jpeg: "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAVACUDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCcAmV0AAAAAAAAAA//2Q==",
  webp: "UklGRkYAAABXRUJQVlA4IDoAAAAwAwCdASolABUAPm02l0ikIyIhJWgAgA2JZwB2AABX74bgAP7guX//sWctgXj//+Zo+832W9DgAAAA",
  webpLossless: "UklGRh4AAABXRUJQVlA4TBEAAAAvJAAFAAdQre42p/+BiOh/AAA=",
  gif: "R0lGODlhJQAVAIAAAExpcbtaOSH5BAUAAAAALAAAAAAlABUAAAIajI+py+0Po5y02ouz3rz7D4biSJbmiaYqWgAAOw==",
};
const bytes = (b64: string) => new Uint8Array(Buffer.from(b64, "base64"));

describe("readImageInfo", () => {
  it.each([
    ["png", "image/png"],
    ["jpeg", "image/jpeg"],
    ["webp", "image/webp"],
    ["webpLossless", "image/webp"],
    ["gif", "image/gif"],
  ] as const)("lê tipo e dimensões de %s", (nome, mime) => {
    expect(readImageInfo(bytes(FIXTURES[nome]))).toEqual({
      mimeType: mime,
      width: 37,
      height: 21,
    });
  });

  it("não aceita o que não é imagem, mesmo com nome de imagem", () => {
    expect(
      readImageInfo(new TextEncoder().encode("<script>alert(1)</script>")),
    ).toBeNull();
    expect(readImageInfo(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("validateImage", () => {
  it("aceita imagem válida", () => {
    expect(validateImage(bytes(FIXTURES.webp)).ok).toBe(true);
  });

  it("recusa vazia, grande demais e formato desconhecido com mensagem em pt-BR", () => {
    expect(validateImage(new Uint8Array())).toEqual({
      ok: false,
      error: "A imagem está vazia.",
    });
    expect(validateImage(new Uint8Array(MAX_IMAGE_BYTES + 1))).toMatchObject({
      ok: false,
    });
    expect(validateImage(new Uint8Array([1, 2, 3, 4]))).toEqual({
      ok: false,
      error: "Formato de imagem não suportado. Use PNG, JPEG, WebP ou GIF.",
    });
  });
});
