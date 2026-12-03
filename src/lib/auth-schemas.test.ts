import { describe, expect, it } from "vitest";
import { passwordSignInSchema } from "./auth-schemas";

describe("passwordSignInSchema", () => {
  it("aceita e-mail e senha e apara espaços do e-mail", () => {
    const r = passwordSignInSchema.safeParse({
      identifier: "  a@b.com ",
      password: "segredo",
    });
    expect(r.success && r.data.identifier).toBe("a@b.com");
  });

  it("rejeita campos vazios com mensagem em português", () => {
    const r = passwordSignInSchema.safeParse({ identifier: " ", password: "" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const msgs = r.error.issues.map((i) => i.message);
      expect(msgs).toContain("Informe seu e-mail ou usuário.");
      expect(msgs).toContain("Informe sua senha.");
    }
  });
});
