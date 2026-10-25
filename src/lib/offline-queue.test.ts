import { describe, expect, it } from "vitest";
import {
  enqueue,
  OFFLINE_QUEUE_KEY,
  readQueue,
  removeFromQueue,
} from "./offline-queue";

function memoria() {
  const dados = new Map<string, string>();
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => {
      dados.set(k, v);
    },
  };
}

describe("fila offline de ideias", () => {
  it("guarda em ordem e remove só a enviada", () => {
    const s = memoria();
    const a = enqueue(s, "primeira");
    enqueue(s, "segunda");
    expect(readQueue(s).map((i) => i.text)).toEqual(["primeira", "segunda"]);
    removeFromQueue(s, a.id);
    expect(readQueue(s).map((i) => i.text)).toEqual(["segunda"]);
  });

  it("ignora conteúdo corrompido", () => {
    const s = memoria();
    s.setItem(OFFLINE_QUEUE_KEY, "{não é json");
    expect(readQueue(s)).toEqual([]);
    s.setItem(
      OFFLINE_QUEUE_KEY,
      JSON.stringify([{ id: 1 }, { id: "x", text: "ok" }]),
    );
    expect(readQueue(s).map((i) => i.text)).toEqual(["ok"]);
  });
});
