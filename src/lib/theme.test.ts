import { describe, expect, it } from "vitest";
import { isDarkTheme, isTheme, resolveTheme, THEME_INIT_SCRIPT } from "./theme";

describe("resolveTheme", () => {
  it("automático segue o sistema", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("escolha fixa ignora o sistema, inclusive o preto", () => {
    expect(resolveTheme("black", false)).toBe("black");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("isTheme / isDarkTheme", () => {
  it("reconhece só os temas válidos", () => {
    expect(isTheme("black")).toBe(true);
    expect(isTheme("system")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });

  it("preto conta como escuro", () => {
    expect(isDarkTheme("black")).toBe(true);
    expect(isDarkTheme("dark")).toBe(true);
    expect(isDarkTheme("light")).toBe(false);
  });
});

describe("THEME_INIT_SCRIPT", () => {
  it("aplica o tema salvo (inclusive preto) antes da pintura", () => {
    const attrs: Record<string, string> = {};
    const run = (salvo: string | null, escuro: boolean) => {
      new Function("localStorage", "matchMedia", "document", THEME_INIT_SCRIPT)(
        { getItem: () => salvo },
        () => ({ matches: escuro }),
        {
          documentElement: {
            setAttribute: (k: string, v: string) => (attrs[k] = v),
          },
        },
      );
      return attrs["data-theme"];
    };
    expect(run("black", false)).toBe("black");
    expect(run("light", true)).toBe("light");
    expect(run(null, true)).toBe("dark");
    expect(run("lixo", false)).toBe("light");
  });
});
