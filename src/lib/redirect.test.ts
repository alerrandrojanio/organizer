import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

const ORIGEM = "http://localhost:3000";

describe("safeRedirectPath", () => {
  it("volta para a página que pediu login, com a query", () => {
    expect(
      safeRedirectPath(
        "http://localhost:3000/calendar?week=2026-10-26",
        ORIGEM,
      ),
    ).toBe("/calendar?week=2026-10-26");
    expect(safeRedirectPath("/ideas", ORIGEM)).toBe("/ideas");
  });

  it("ignora outro domínio", () => {
    expect(safeRedirectPath("https://golpe.example/calendar", ORIGEM)).toBe(
      "/calendar",
    );
    expect(safeRedirectPath("//golpe.example/x", ORIGEM)).toBe("/calendar");
  });

  it("sem destino, ou apontando para o login, vai para o calendário", () => {
    expect(safeRedirectPath(null, ORIGEM)).toBe("/calendar");
    expect(safeRedirectPath("/sign-in", ORIGEM)).toBe("/calendar");
  });
});
