import { describe, expect, it } from "vitest";
import { cleanLabels, labelTone } from "./labels";

describe("labelTone", () => {
  it("é estável e ignora acento e caixa", () => {
    expect(labelTone("Ação")).toBe(labelTone("acao"));
    expect(labelTone("cliente x")).toBe(labelTone("cliente x"));
  });

  it("distribui nomes diferentes entre os tons", () => {
    const tons = new Set(
      ["cliente", "projeto", "pessoal", "urgente", "financeiro", "site"].map(
        labelTone,
      ),
    );
    expect(tons.size).toBeGreaterThan(2);
  });
});

describe("cleanLabels", () => {
  it("mantém espaços, tira # e repetidas", () => {
    expect(
      cleanLabels(["#Cliente  X", "cliente x", " Site ", "", "Ação", "acao"]),
    ).toEqual(["cliente x", "site", "ação"]);
  });
});
