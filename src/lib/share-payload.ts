import { z } from "zod";
import { SHARE_KEY_PATTERN } from "./snippets";

/**
 * Conteúdo de um link compartilhado e a leitura dele no navegador (WebCrypto).
 *
 * Formato do blob (igual ao gerado em server/share-crypto.ts):
 * [iv 12 bytes][texto cifrado + tag de 16 bytes], AES-256-GCM, onde o texto é
 * o JSON de `SharedSnippetPayload`. A chave (32 bytes, base64url) viaja só no
 * fragmento da URL.
 */
export const SHARE_PAYLOAD_VERSION = 1;
export const SHARE_IV_BYTES = 12;

export const sharedSnippetPayloadSchema = z.object({
  v: z.literal(SHARE_PAYLOAD_VERSION),
  description: z.string().nullable(),
  files: z.array(z.object({ filename: z.string(), content: z.string() })),
});
export type SharedSnippetPayload = z.infer<typeof sharedSnippetPayloadSchema>;

export class ShareDecryptError extends Error {
  constructor(
    readonly reason: "missing-key" | "bad-key" | "corrupt",
    message: string,
  ) {
    super(message);
  }
}

export function base64UrlToBytes(valor: string): Uint8Array<ArrayBuffer> {
  const base64 = valor.replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(bruto.length);
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
  return bytes;
}

/** Extrai a chave de "#k=...". Devolve null se faltar ou estiver malformada. */
export function keyFromHash(hash: string): string | null {
  const valor = new URLSearchParams(hash.replace(/^#/, "")).get("k");
  return valor && SHARE_KEY_PATTERN.test(valor) ? valor : null;
}

export async function decryptShare(
  blobBase64: string,
  keyBase64Url: string | null,
): Promise<SharedSnippetPayload> {
  if (!keyBase64Url || !SHARE_KEY_PATTERN.test(keyBase64Url)) {
    throw new ShareDecryptError(
      "missing-key",
      "O link está incompleto: falta a chave depois do #.",
    );
  }
  let texto: string;
  try {
    const blob = base64UrlToBytes(blobBase64);
    const chave = await crypto.subtle.importKey(
      "raw",
      base64UrlToBytes(keyBase64Url),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const aberto = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: blob.slice(0, SHARE_IV_BYTES) },
      chave,
      blob.slice(SHARE_IV_BYTES),
    );
    texto = new TextDecoder().decode(aberto);
  } catch {
    throw new ShareDecryptError(
      "bad-key",
      "Não foi possível abrir: a chave do link está errada ou o link foi cortado.",
    );
  }
  try {
    return sharedSnippetPayloadSchema.parse(JSON.parse(texto));
  } catch {
    throw new ShareDecryptError(
      "corrupt",
      "O conteúdo do link está corrompido.",
    );
  }
}
