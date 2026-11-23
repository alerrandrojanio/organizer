import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia dos snippets: AES-256-GCM com a chave SNIPPET_ENCRYPTION_KEY
 * (32 bytes em base64), que só existe no servidor. Quem lê o banco vê bytes
 * ilegíveis.
 *
 * Formato gravado: [versão 1 byte][iv 12][tag 16][texto cifrado]. A versão
 * deixa trocar o algoritmo ou a chave no futuro sem perder o que já existe.
 *
 * O `userId` entra como dado autenticado (AAD): copiar o valor de uma linha
 * para outra conta faz a leitura falhar em vez de revelar o texto.
 *
 * ATENÇÃO: perder ou trocar a chave torna os snippets existentes ilegíveis.
 */

const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export const SNIPPET_KEY_ENV = "SNIPPET_ENCRYPTION_KEY";

function chave(): Buffer {
  const base64 = process.env[SNIPPET_KEY_ENV];
  if (!base64) {
    throw new Error(
      `${SNIPPET_KEY_ENV} não configurada. Gere uma com: node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`,
    );
  }
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) {
    throw new Error(`${SNIPPET_KEY_ENV} precisa ter 32 bytes (base64).`);
  }
  return key;
}

/** Cópia com buffer próprio: o tipo que o Prisma espera para `Bytes`. */
const comoBytes = (b: Buffer): Uint8Array<ArrayBuffer> => new Uint8Array(b);

export function encryptText(
  texto: string,
  userId: string,
): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", chave(), iv);
  cipher.setAAD(Buffer.from(userId));
  const cifrado = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  return comoBytes(
    Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), cifrado]),
  );
}

export function decryptText(dados: Uint8Array, userId: string): string {
  const buf = Buffer.from(dados);
  if (buf.length < 1 + IV_BYTES + TAG_BYTES || buf[0] !== VERSION) {
    throw new Error("Snippet com formato de criptografia desconhecido.");
  }
  const iv = buf.subarray(1, 1 + IV_BYTES);
  const tag = buf.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
  const cifrado = buf.subarray(1 + IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", chave(), iv);
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(cifrado), decipher.final()]).toString(
    "utf8",
  );
}
