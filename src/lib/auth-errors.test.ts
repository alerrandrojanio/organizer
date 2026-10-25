import { describe, expect, it } from "vitest";
import {
  clerkErrorCode,
  SIGN_IN_GENERIC_ERROR,
  signInErrorFromParam,
  signInErrorMessage,
} from "./auth-errors";

describe("signInErrorMessage", () => {
  it("usa o código da API, mais específico que o do erro", () => {
    const erro = {
      code: "api_response_error",
      errors: [{ code: "oauth_access_denied" }],
    };
    expect(clerkErrorCode(erro)).toBe("oauth_access_denied");
    expect(signInErrorMessage(erro)).toBe("Login com o Google cancelado.");
  });

  it("cai no código do próprio erro quando não há lista", () => {
    expect(signInErrorMessage({ code: "network_error" })).toBe(
      "Sem conexão. Verifique a internet e tente de novo.",
    );
  });

  it("nunca mostra a mensagem em inglês: código desconhecido vira mensagem genérica", () => {
    expect(signInErrorMessage({ code: "algo_novo" })).toBe(
      SIGN_IN_GENERIC_ERROR,
    );
    expect(signInErrorMessage(null)).toBe(SIGN_IN_GENERIC_ERROR);
  });
});

describe("signInErrorFromParam", () => {
  it("traduz os motivos conhecidos e ignora o resto", () => {
    expect(signInErrorFromParam("no-access")).toBe(
      "Essa conta Google não tem acesso ao Organizer.",
    );
    expect(signInErrorFromParam("<script>")).toBeNull();
    expect(signInErrorFromParam("toString")).toBeNull();
    expect(signInErrorFromParam(null)).toBeNull();
  });
});
