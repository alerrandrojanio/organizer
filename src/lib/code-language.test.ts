import { describe, expect, it } from "vitest";
import { languageForFilename } from "./code-language";

describe("languageForFilename", () => {
  it("reconhece pela extensão, sem diferenciar maiúsculas", () => {
    expect(languageForFilename("app.ts")).toBe("typescript");
    expect(languageForFilename("Page.TSX")).toBe("typescript");
    expect(languageForFilename("BoSinalizacaoD0.cs")).toBe("csharp");
    expect(languageForFilename("consulta.sql")).toBe("sql");
    expect(languageForFilename("dados.json")).toBe("json");
    expect(languageForFilename("index.html")).toBe("xml");
  });

  it("usa a última extensão e entende Dockerfile", () => {
    expect(languageForFilename("a.test.js")).toBe("javascript");
    expect(languageForFilename("Dockerfile")).toBe("dockerfile");
    expect(languageForFilename("dockerfile.dev")).toBe("dockerfile");
  });

  it("sem extensão conhecida, sem realce", () => {
    expect(languageForFilename("arquivo-1.txt")).toBeNull();
    expect(languageForFilename("LICENSE")).toBeNull();
    expect(languageForFilename("")).toBeNull();
  });
});
