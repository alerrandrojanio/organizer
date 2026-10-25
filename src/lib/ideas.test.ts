import { describe, expect, it } from "vitest";
import {
  cleanTags,
  filterIdeas,
  normalizeTag,
  parseIdeaInput,
  suggestKeywords,
} from "./ideas";

describe("parseIdeaInput", () => {
  it("separa título, resumo e hashtags", () => {
    expect(
      parseIdeaInput(
        "App de receitas com IA. Sugere pratos com o que tem na geladeira #produto #IA",
      ),
    ).toEqual({
      title: "App de receitas com IA",
      summary: "Sugere pratos com o que tem na geladeira",
      tags: ["produto", "ia"],
    });
  });

  it("usa a primeira linha como título", () => {
    const r = parseIdeaInput("Newsletter mensal\nresumo dos projetos do mês");
    expect(r.title).toBe("Newsletter mensal");
    expect(r.summary).toBe("Resumo dos projetos do mês");
  });

  it("ditado longo sem pontuação: título cortado e texto inteiro no resumo", () => {
    const ditado =
      "criar um programa de mentoria para os estagiários novos com encontros semanais e um mentor de outra área para trocar experiências";
    const r = parseIdeaInput(ditado);
    expect(r.title).toBe(
      "Criar um programa de mentoria para os estagiários novos…",
    );
    expect(r.title.length).toBeLessThanOrEqual(60);
    expect(r.summary).toBe(
      "Criar um programa de mentoria para os estagiários novos com encontros semanais e um mentor de outra área para trocar experiências",
    );
  });

  it("sem hashtags, sugere palavras-chave", () => {
    const r = parseIdeaInput(
      "Podcast sobre finanças pessoais: episódios curtos sobre finanças e investimentos",
    );
    expect(r.tags).toEqual(["finanças", "podcast", "pessoais"]);
  });

  it("texto só com hashtags vira título a partir da tag", () => {
    expect(parseIdeaInput("#viagem")).toEqual({
      title: "Viagem",
      summary: null,
      tags: ["viagem"],
    });
  });
});

describe("tags", () => {
  it("normaliza", () => {
    expect(normalizeTag("#Marketing,")).toBe("marketing");
    expect(normalizeTag("  ##Ação ")).toBe("ação");
  });

  it("remove repetidas ignorando acento e limita a quantidade", () => {
    expect(cleanTags(["Ação", "acao", "#ação", "", "x"])).toEqual([
      "ação",
      "x",
    ]);
    expect(
      cleanTags(Array.from({ length: 12 }, (_, i) => `t${i}`)),
    ).toHaveLength(8);
  });

  it("ignora palavras vazias e curtas nas sugestões", () => {
    expect(
      suggestKeywords("uma ideia para o blog: blog de café e café especial"),
    ).toEqual(["blog", "café", "especial"]);
  });
});

describe("filterIdeas", () => {
  const ideias = [
    { id: "1", title: "App de Receitas", tags: ["produto", "culinária"] },
    { id: "2", title: "Newsletter mensal", tags: ["marketing"] },
    { id: "3", title: "Curso de marketing digital", tags: ["educação"] },
  ];
  const busca = (q: string) => filterIdeas(ideias, q).map((i) => i.id);

  it("busca vazia devolve tudo", () => {
    expect(busca("  ")).toEqual(["1", "2", "3"]);
  });

  it("procura no título e nas tags, sem acento nem caixa", () => {
    expect(busca("marketing")).toEqual(["2", "3"]);
    expect(busca("CULINARIA")).toEqual(["1"]);
    expect(busca("receit")).toEqual(["1"]);
  });

  it("todos os termos precisam casar", () => {
    expect(busca("curso marketing")).toEqual(["3"]);
    expect(busca("curso produto")).toEqual([]);
  });

  it("termo com # olha só as tags", () => {
    expect(busca("#marketing")).toEqual(["2"]);
  });
});
