/**
 * O Clerk devolve mensagens em inglês; a tela mostra a tradução pelo `code`
 * (estável), nunca o texto original.
 */

type ClerkLikeError = {
  code?: string;
  errors?: { code?: string }[];
} | null;

const MENSAGENS: Record<string, string> = {
  oauth_access_denied: "Login com o Google cancelado.",
  external_account_not_found: "Essa conta Google não tem acesso ao Organizer.",
  sign_up_restricted_waitlist: "Essa conta Google não tem acesso ao Organizer.",
  not_allowed_access: "Essa conta Google não tem acesso ao Organizer.",
  form_password_incorrect: "E-mail ou senha incorretos.",
  form_identifier_not_found: "E-mail ou senha incorretos.",
  form_password_pwned:
    "Essa senha apareceu em vazamentos. Troque-a pelo Clerk antes de entrar.",
  strategy_for_user_invalid: "Essa conta não tem senha. Entre com o Google.",
  too_many_requests:
    "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  user_locked: "Conta bloqueada temporariamente por excesso de tentativas.",
  network_error: "Sem conexão. Verifique a internet e tente de novo.",
};

export const SIGN_IN_GENERIC_ERROR =
  "Não foi possível entrar agora. Tente de novo.";

/** Motivos que a volta do Google pode trazer em `/sign-in?error=`. */
export const SIGN_IN_ERROR_PARAMS = {
  "no-access": "Essa conta Google não tem acesso ao Organizer.",
  failed: "Não foi possível concluir o login com o Google. Tente de novo.",
} as const;

/** Código do erro: o da API (mais específico) ou o do próprio erro. */
export function clerkErrorCode(erro: ClerkLikeError): string | null {
  return erro?.errors?.[0]?.code ?? erro?.code ?? null;
}

export function signInErrorMessage(erro: ClerkLikeError): string {
  const code = clerkErrorCode(erro);
  return (code && MENSAGENS[code]) || SIGN_IN_GENERIC_ERROR;
}

/** Mensagem para o `?error=` da URL; valores desconhecidos são ignorados. */
export function signInErrorFromParam(valor: string | null): string | null {
  if (!valor || !Object.hasOwn(SIGN_IN_ERROR_PARAMS, valor)) return null;
  return SIGN_IN_ERROR_PARAMS[valor as keyof typeof SIGN_IN_ERROR_PARAMS];
}
