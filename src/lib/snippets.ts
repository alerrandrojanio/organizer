/** Regras puras dos snippets (sem banco): validade, limites e nomes. */

/** Por quanto tempo o snippet vive antes de ser apagado sozinho. */
export const SNIPPET_EXPIRIES = ["1d", "3d", "1w", "1m", "never"] as const;
export type SnippetExpiry = (typeof SNIPPET_EXPIRIES)[number];

export const SNIPPET_EXPIRY_LABELS: Record<SnippetExpiry, string> = {
  "1d": "1 dia",
  "3d": "3 dias",
  "1w": "1 semana",
  "1m": "1 mês",
  never: "Indeterminado",
};

const DIAS: Record<Exclude<SnippetExpiry, "never">, number> = {
  "1d": 1,
  "3d": 3,
  "1w": 7,
  "1m": 30,
};

const MS_POR_DIA = 24 * 60 * 60 * 1000;

export const MAX_SNIPPET_FILES = 10;
/** Caracteres por arquivo (≈ 1 MB de texto) e no snippet inteiro. */
export const MAX_FILE_CHARS = 1_000_000;
export const MAX_SNIPPET_CHARS = 2_000_000;
export const MAX_DESCRIPTION_CHARS = 200;
export const MAX_FILENAME_CHARS = 120;

/** Quando o snippet criado agora vence; `null` = nunca. */
export function expiresAtFor(
  expiry: SnippetExpiry,
  agora: Date = new Date(),
): Date | null {
  if (expiry === "never") return null;
  return new Date(agora.getTime() + DIAS[expiry] * MS_POR_DIA);
}

/** Nome usado quando o arquivo fica sem nome (como o "gistfile1.txt"). */
export function defaultFilename(position: number): string {
  return `arquivo-${position + 1}.txt`;
}

/** Quantidade de linhas de um texto (texto vazio tem 1 linha, como no editor). */
export function countLines(text: string): number {
  let linhas = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) linhas++;
  return linhas;
}

// --- Link compartilhável ------------------------------------------------------

/** Validade do link: junto com o snippet (padrão) ou um prazo próprio. */
export const SHARE_EXPIRIES = ["snippet", ...SNIPPET_EXPIRIES] as const;
export type ShareExpiry = (typeof SHARE_EXPIRIES)[number];

export const SHARE_EXPIRY_LABELS: Record<ShareExpiry, string> = {
  snippet: "Junto com o snippet",
  ...SNIPPET_EXPIRY_LABELS,
};

/**
 * Quando o link vence. "snippet" herda a validade do snippet; um prazo
 * próprio nunca passa da validade do snippet (apagado o snippet, o link some).
 */
export function shareExpiresAt(
  choice: ShareExpiry,
  snippetExpiresAt: Date | null,
  agora: Date = new Date(),
): Date | null {
  if (choice === "snippet") return snippetExpiresAt;
  const proprio = expiresAtFor(choice, agora);
  if (!proprio) return snippetExpiresAt;
  if (snippetExpiresAt && snippetExpiresAt < proprio) return snippetExpiresAt;
  return proprio;
}

/** Token público: 22 caracteres base64url (128 bits aleatórios). */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;
/** Chave do fragmento: 32 bytes em base64url (43 caracteres). */
export const SHARE_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** "Expira em 3 dias" / "Expira hoje" / "Sem expiração" para a tela. */
export function expiryLabel(
  expiresAt: string | null,
  agora: Date = new Date(),
): string {
  if (!expiresAt) return "Sem expiração";
  const restante = new Date(expiresAt).getTime() - agora.getTime();
  if (restante <= 0) return "Expirado";
  const horas = Math.ceil(restante / (60 * 60 * 1000));
  if (horas < 24)
    return horas === 1 ? "Expira em 1 hora" : `Expira em ${horas} horas`;
  const dias = Math.ceil(restante / MS_POR_DIA);
  return dias === 1 ? "Expira em 1 dia" : `Expira em ${dias} dias`;
}
