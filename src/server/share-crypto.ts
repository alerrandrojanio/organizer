import "server-only";
import { createCipheriv, randomBytes } from "node:crypto";
import {
  SHARE_IV_BYTES,
  SHARE_PAYLOAD_VERSION,
  type SharedSnippetPayload,
} from "@/lib/share-payload";

/**
 * Cifra a cópia do snippet para o link compartilhado. A chave é nova a cada
 * link e só sai daqui para o dono (que monta a URL com ela no fragmento "#").
 * A leitura é feita no navegador (lib/share-payload.ts → decryptShare).
 */

export function newShareToken(): string {
  return randomBytes(16).toString("base64url");
}

export function encryptShare(payload: Omit<SharedSnippetPayload, "v">): {
  key: string;
  blob: Uint8Array<ArrayBuffer>;
} {
  const chave = randomBytes(32);
  const iv = randomBytes(SHARE_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", chave, iv);
  const texto = JSON.stringify({ v: SHARE_PAYLOAD_VERSION, ...payload });
  // WebCrypto espera o texto cifrado seguido da tag.
  const cifrado = Buffer.concat([
    cipher.update(texto, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return {
    key: chave.toString("base64url"),
    blob: new Uint8Array(Buffer.concat([iv, cifrado])),
  };
}
