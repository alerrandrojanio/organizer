import { ROUTES } from "./routes";

/**
 * Destino depois do login, vindo do `?redirect_url=` que o Clerk põe na URL.
 * Só aceita endereços do próprio site (evita redirecionar para outro domínio)
 * e nunca volta para a tela de login.
 */
export function safeRedirectPath(
  bruto: string | null | undefined,
  origem: string,
): string {
  if (!bruto) return ROUTES.calendar;
  try {
    const url = new URL(bruto, origem);
    if (url.origin !== origem || url.pathname.startsWith(ROUTES.signIn)) {
      return ROUTES.calendar;
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return ROUTES.calendar;
  }
}
