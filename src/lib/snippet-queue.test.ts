import { describe, expect, it } from "vitest";
import {
  enqueueSnippet,
  readSnippetQueue,
  removeSnippetFromQueue,
  SNIPPET_QUEUE_KEY,
  setSnippetQueueError,
} from "./snippet-queue";

function armazenamento(inicial?: string) {
  const dados = new Map<string, string>();
  if (inicial !== undefined) dados.set(SNIPPET_QUEUE_KEY, inicial);
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
  };
}

const rascunho = {
  userId: "user_a",
  description: "teste",
  expiry: "1w" as const,
  files: [{ filename: "a.ts", content: "const a = 1;\n  x" }],
};

describe("fila de snippets offline", () => {
  it("guarda e lê, preservando o texto exato", () => {
    const s = armazenamento();
    const item = enqueueSnippet(s, rascunho, new Date("2026-11-23T10:00:00Z"));
    expect(item.at).toBe("2026-11-23T10:00:00.000Z");
    expect(readSnippetQueue(s)).toEqual([item]);
    expect(readSnippetQueue(s)[0].files[0].content).toBe("const a = 1;\n  x");
  });

  it("remove só o item enviado", () => {
    const s = armazenamento();
    const a = enqueueSnippet(s, rascunho);
    const b = enqueueSnippet(s, { ...rascunho, description: "outro" });
    removeSnippetFromQueue(s, a.id);
    expect(readSnippetQueue(s).map((i) => i.id)).toEqual([b.id]);
  });

  it("registra o motivo da recusa", () => {
    const s = armazenamento();
    const a = enqueueSnippet(s, rascunho);
    setSnippetQueueError(s, a.id, "Texto grande demais.");
    expect(readSnippetQueue(s)[0].error).toBe("Texto grande demais.");
  });

  it("ignora JSON quebrado e itens inválidos", () => {
    expect(readSnippetQueue(armazenamento("{nao-e-json"))).toEqual([]);
    expect(readSnippetQueue(armazenamento('{"a":1}'))).toEqual([]);
    const valido = { ...rascunho, id: "1", at: "x" };
    const lixo = { id: "2", files: [] };
    expect(
      readSnippetQueue(armazenamento(JSON.stringify([valido, lixo, 7]))),
    ).toEqual([valido]);
  });
});
